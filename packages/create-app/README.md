# @owlmeans/create-app

Scaffold a minimal fullstack OwlMeans Common app in one command.

```sh
npx @owlmeans/create-app@^0.2.6-alpha.0 my-app
# or
npm create @owlmeans/app@^0.2.6-alpha.0 my-app
# or
bun create @owlmeans/app@^0.2.6-alpha.0 my-app
```

With `npm create`, put `--` before the scaffolder's flags:
`npm create @owlmeans/app@^0.2.6-alpha.0 my-app -- --bare`.

## What it generates

A Bun-workspace monorepo with three packages and no authentication:

```
my-app/
├── AGENTS.md                       # agent context, read by every coding agent (Claude Code included)
├── .agents/skills/<name>/SKILL.md  # seeded harness skills + deployed package skills
├── .agents/memory/MEMORY.md        # shared agent memory index
├── sources/
│   ├── common/   # shared protocol declarations (routes), schemas and types
│   ├── api/      # @owlmeans/server-app backend; session data in an in-memory static resource
│   └── web/      # @owlmeans/web-panel + shadcn UI: navigation, layout and screens
```

The web app ships a basic shadcn UI navigation and layout, plus a Session screen. The screen
creates, lists and removes items held in a session-scoped in-memory resource
(`@owlmeans/static-resource`) on the backend — no database required.

Logging goes through [`@owlmeans/log`](https://www.npmjs.com/package/@owlmeans/log), with the level
set per environment and never in code. The api's `config.ts` reads `LOG_LEVEL` (default `info`) and
`LOG_DEBUG` from the Bun runtime. The web's `config.ts` reads `VITE_LOG_LEVEL` (default `debug` under
`vite`, `info` in a build) and `VITE_LOG_DEBUG` at build time. The shared `sources/common` config runs
in both runtimes, so it sets no level and no `cfg.debug` flag. Local values go in the git-ignored
`sources/api/.env` and `sources/web/.env`.

By default the scaffolder also runs `git init`, installs dependencies with the chosen package
manager, and then deploys agent guidance into `.agents/skills/`. For that last step it runs
[`@owlmeans/agent-skills`](https://www.npmjs.com/package/@owlmeans/agent-skills), one of its own
dependencies, in-process rather than as a postinstall hook. With `--no-install` the step still runs,
but the project has no `node_modules` yet, so only the installer's bundled general skills land. Run
`npx @owlmeans/agent-skills@^0.2.6-alpha.0` after installing to add the package-specific ones.
`--no-skills` skips the step. A failed install or skills deploy is reported as a warning, and the
scaffold still completes.

`AGENTS.md` carries the rules a real OwlMeans monorepo uses: Git Workflow, Code structure,
Reporting, Memory, Self-Education, Reuse before you build, and Logging. It also holds a
project-purpose placeholder that your agent fills in on its first session. GitHub Copilot and Codex
read `AGENTS.md` and `.agents/skills/` natively. Claude Code reads `AGENTS.md` too and keeps
per-skill symlinks in `.claude/skills/` fresh through `sh .agents/scripts/link-skills.sh`. The ten
harness skills (`agent-memory`, `getting-started`, `git`, `logging`, `memory-promotion`,
`memory-recompact`, `owlmeans-code-structure`, `reuse-code`, `self-education` and
`skill-authoring`) ship with the template, so they are present even with `--no-install` or
`--no-skills`.

## Options

| Flag | Description |
|------|-------------|
| `--name <name>` | Human-readable app name (default: derived from the target dir) |
| `--slug <slug>` | Package slug, `^[a-z0-9](?:[a-z0-9-]{0,30}[a-z0-9])?$` (default: derived from the target dir) |
| `--lang <code>` | The generated `<html lang>` (default: `en`) |
| `--description <text>` | One-line description used in `README.md`, `AGENTS.md`, the `index.html` description meta tag and, with `--bare`, the Home screen |
| `--bare` | Scaffold the working shell with no example/demo code |
| `--pm <bun\|npm\|yarn>` | Package manager (default: `bun`) |
| `--no-install` | Skip dependency installation |
| `--no-skills` | Skip the `@owlmeans/agent-skills` deploy |
| `--no-git` | Skip `git init` |
| `--yes`, `-y` | Scaffold into a non-empty directory; template files overwrite same-named existing files |
| `--help`, `-h` | Show help |

The scaffolder asks no questions of its own: the target directory is the one positional argument,
and every other value comes from a flag or its default. In a non-empty directory the skills deploy
can still ask, on a terminal, before it replaces a hand-edited skill.

## `--bare`

`--bare` keeps the three workspaces, the config/context/entrypoint wiring, the layout, the nav
skeleton and one Home screen. It drops every piece of example code: the `SessionItem` types and
schemas, the api's `app/session/**` handlers and its static resource, and the About and Session
screens. `sources/common/src/entrypoints.ts` exports an `appProtocols` tree with an empty `api`
branch and the web routes. The api and web workspaces bind those branches locally, so the first
feature adds a declaration to the tree, then a handler and a screen binding.

What `--bare` removes and what it swaps in are declared in `template/_bare.json` rather than in the
scaffolder's code. The file sits next to the `.bare.`-infixed variants it points at.

## Programmatic use

`scaffold` performs only the filesystem copy. It does not run `git init`, install dependencies or
deploy agent skills, and it writes no logs. The destination directory may already exist.

```ts
import { scaffold } from '@owlmeans/create-app'

scaffold({
  dir: '/tmp/my-app',
  slug: 'my-app',
  name: 'My App',        // default: the titleized slug
  lang: 'en',
  description: 'What the app is for.',
  bare: true,
})
```

`templateHelper.templateDir()`, `templateHelper.copyTemplate(src, dest, replacements, { bare })` and
`templateHelper.isEmptyDir(dir)` are exported for callers that want the pieces, as are
`namingHelper` and `argsHelper`. `run(args)` is the full CLI flow.

## Running the generated app

```sh
cd my-app
bun install      # if you passed --no-install
bun run dev      # api on :3000, web on :3001
```

## Doing it manually instead

Follow [docs/getting-started.md](https://github.com/owlmeans/common/blob/main/docs/getting-started.md),
which documents both the scaffolded and the manual path step by step.
