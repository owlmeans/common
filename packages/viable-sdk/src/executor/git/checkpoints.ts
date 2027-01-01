import fsp from 'node:fs/promises'
import p from 'node:path'

import type { SlotGitCheckpointResult, SlotGitCheckpoints, SlotGitDropBranchResult, SlotGitRejoinResult } from '@owlmeans/viable-common'

import {
  BRANCH_RE, CHECKPOINT_INDEX, COMMIT_HASH_RE, KEPT_KEY, LOG_FORMAT, LOG_LIMIT, NO_ENTRY, REJOIN_CONFIG,
} from '../consts.local.js'
import { GitDirtyTree, LocalGitError } from '../errors.js'
import type { LocalCheckpoints, LocalGitRunner } from './types.local.js'

/**
 * Snapshots of the working tree on a branch beside the one it is on — the semantics of `@owlmeans/git`'s `checkpoint`
 * family, over the `git` CLI. A developer's own branch of that name is theirs: without this family's mark it is never
 * written, brought back or removed.
 */
export const makeLocalCheckpoints = ({ dir, git, parse }: LocalGitRunner): LocalCheckpoints => {
  const must = async (args: string[], env?: Record<string, string>, input?: string): Promise<string> => {
    const result = await git(args, input, env)
    if (!result.ok) {
      const command = args.find((arg, at) => !arg.startsWith('-') && args[at - 1] !== '-c')
      throw new LocalGitError(`git ${command} failed: ${(result.err || result.out).trim()}`)
    }

    return result.out
  }
  const nameOf = (branch: unknown): string => {
    if (typeof branch !== 'string' || !BRANCH_RE.test(branch)) throw new LocalGitError(`invalid-branch:${String(branch).slice(0, 64)}`)

    return branch
  }
  const commitOf = async (rev: string): Promise<string | null> => {
    const result = await git(['rev-parse', '--verify', '--quiet', `${rev}^{commit}`])

    return result.ok && result.out.trim() !== '' ? result.out.trim() : null
  }
  const infosOf = async (args: string[]) => parse(await must(['log', LOG_FORMAT, ...args, '--']))
  const contains = async (commit: string, ancestor: string): Promise<boolean> => (await git(['merge-base', '--is-ancestor', ancestor, commit])).ok
  const markOf = (branch: string): string => `branch.${branch}.${KEPT_KEY}`

  const tipOf = async (branch: string): Promise<string | null> =>
    (await git(['config', '--local', '--get', markOf(branch)])).ok ? await commitOf(`refs/heads/${branch}`) : null

  /** The branch, refused when the tree is on it. */
  const besideOf = async (branch: unknown): Promise<string> => {
    const name = nameOf(branch)
    if ((await git(['symbolic-ref', '--quiet', 'HEAD'])).out.trim() === `refs/heads/${name}`) throw new LocalGitError(`branch-checked-out:${name}`)

    return name
  }

  const headOf = async (): Promise<string> => {
    const head = await commitOf('HEAD')
    if (head == null) throw new LocalGitError('no-head')

    return head
  }

  /** `work` over an index file of its own, removed after it — and before it, where an interrupted one left it. */
  const withIndex = async <T>(work: (env: Record<string, string>, file: string) => Promise<T>): Promise<T> => {
    const file = p.join((await must(['rev-parse', '--absolute-git-dir'])).trim(), CHECKPOINT_INDEX)
    const clear = async (): Promise<void> => {
      await Promise.all([file, `${file}.lock`].map(async name => await fsp.rm(name, { force: true })))
    }
    await clear()
    try {
      return await work({ GIT_INDEX_FILE: file }, file)
    } finally {
      await clear()
    }
  }

  const checkoutTree = async (tree: string): Promise<void> => {
    // Files nobody tracks are staged first: only what the index holds is removed by the read.
    await must(['add', '-A'])
    await must(['read-tree', '-u', '--reset', tree])
    await must(['reset', '--quiet'])
  }

  const checkpoint: LocalCheckpoints['checkpoint'] = async args => {
    const branch = await besideOf(args.branch)
    const message = typeof args.message === 'string' && args.message !== '' ? args.message : 'checkpoint'
    const head = await headOf()
    const tip = await tipOf(branch)
    if (tip == null && await commitOf(`refs/heads/${branch}`) != null) throw new LocalGitError(`branch-taken:${branch}`)
    const tree = await withIndex(async (env, file) => {
      await fsp.copyFile(p.join(p.dirname(file), 'index'), file).catch(() => undefined)
      await must(['add', '-A'], env)

      return (await must(['write-tree'], env)).trim()
    })
    const last = tip ?? head
    const joined = tip == null || await contains(tip, head)
    if (joined && (await must(['rev-parse', '--verify', `${last}^{tree}`])).trim() === tree) {
      return { commit: (await infosOf(['-1', last]))[0], created: false } satisfies SlotGitCheckpointResult
    }
    const parents = [last, ...(joined ? [] : [head])].flatMap(parent => ['-p', parent])
    const commit = (await must(['commit-tree', tree, ...parents, '-m', message])).trim()
    if (tip == null) await must(['config', '--local', markOf(branch), 'true'])
    await must(['update-ref', `refs/heads/${branch}`, commit])

    return { commit: (await infosOf(['-1', commit]))[0], created: true } satisfies SlotGitCheckpointResult
  }

  const checkpoints: LocalCheckpoints['checkpoints'] = async args => {
    const tip = await tipOf(nameOf(args.branch))
    if (tip == null) return { tip: null, commits: [] }
    const head = await commitOf('HEAD')

    return {
      tip: (await infosOf(['-1', tip]))[0],
      commits: await infosOf([`--max-count=${LOG_LIMIT}`, tip, ...(head != null ? [`^${head}`] : [])]),
    } satisfies SlotGitCheckpoints
  }

  const restoreTo: LocalCheckpoints['restoreTo'] = async args => {
    const hash = typeof args.hash === 'string' ? args.hash : ''
    const commit = COMMIT_HASH_RE.test(hash) ? await commitOf(hash) : null
    if (commit == null) throw new LocalGitError(`invalid-hash:${hash.slice(0, 64)}`)
    await checkoutTree(`${commit}^{tree}`)
  }

  /** The merged tree with every conflicted path as HEAD holds it — or gone, where HEAD holds none. */
  const settled = async (tree: string, conflicts: readonly string[]): Promise<string> => conflicts.length === 0 ? tree : await withIndex(async env => {
    await must(['read-tree', tree], env)
    const listed = (await must(['--literal-pathspecs', 'ls-tree', '-r', '-z', 'HEAD', '--', ...conflicts])).split('\0').filter(line => line !== '')
    const own = new Map(listed.map(line => {
      const [mode, , oid] = line.slice(0, line.indexOf('\t')).split(' ')

      return [line.slice(line.indexOf('\t') + 1), `${mode} ${oid}`]
    }))
    // Removals first: a path HEAD holds as a file may stand under a name the other side made a folder.
    const entries = conflicts.map(file => `${own.get(file) ?? NO_ENTRY}\t${file}\0`)
      .sort((left, right) => Number(right.startsWith(NO_ENTRY)) - Number(left.startsWith(NO_ENTRY)))
    await must(['update-index', '-z', '--index-info'], env, entries.join(''))

    return (await must(['write-tree'], env)).trim()
  })

  /** A commit of a kept branch — its latest where none is named; `null` — the branch does not hold it. */
  const workOf = async (branch: string, hash: unknown): Promise<string | null> => {
    const tip = await tipOf(branch)
    if (tip == null || hash == null) return tip
    const commit = typeof hash === 'string' && COMMIT_HASH_RE.test(hash) ? await commitOf(hash) : null

    return commit != null && await contains(tip, commit) ? commit : null
  }

  const rejoin: LocalCheckpoints['rejoin'] = async args => {
    const branch = await besideOf(args.branch)
    const head = await headOf()
    const work = await workOf(branch, args.hash)
    if (work == null || await contains(head, work)) return { joined: false, conflicts: [] }
    if ((await must(['status', '--porcelain'])).trim() !== '') throw new GitDirtyTree(dir)
    const merged = await git([...REJOIN_CONFIG, 'merge-tree', '--write-tree', '--name-only', '--no-messages', '-z', head, work])
    const [tree, ...files] = merged.out.split('\0').filter(part => part !== '')
    // A conflict ends git with 1 and a tree all the same; an older git, or a history with nothing in common, with none.
    if (tree == null || !COMMIT_HASH_RE.test(tree)) throw new LocalGitError(`git merge-tree failed: ${merged.err.trim()}`)
    const conflicts = [...new Set(files)].sort()
    await checkoutTree(await settled(tree, conflicts))

    return { joined: true, conflicts } satisfies SlotGitRejoinResult
  }

  const dropBranch: LocalCheckpoints['dropBranch'] = async args => {
    const branch = await besideOf(args.branch)
    if (await tipOf(branch) == null) return { dropped: false }
    await must(['update-ref', '-d', `refs/heads/${branch}`])
    await must(['config', '--local', '--unset-all', markOf(branch)])

    return { dropped: true } satisfies SlotGitDropBranchResult
  }

  return { checkpoint, checkpoints, restoreTo, rejoin, dropBranch }
}
