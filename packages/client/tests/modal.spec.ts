import { describe, expect, test } from 'bun:test'
import type { FC } from 'react'
// Through the package entry: `components/modal.ts` alone closes an import cycle with `context.ts`.
import { createModalService } from '../src/index.js'
import type { ModalBodyProps, ModalService, Toggleable } from '../src/index.js'

const Lower: FC<ModalBodyProps> = () => null
const Upper: FC<ModalBodyProps> = () => null

interface Surface extends Toggleable {
  /** Every signal the service sent, in order. */
  calls: Array<'open' | 'close'>
}

/** A surface as a host links it: it records each signal the service sends. */
const surface = (): Surface => {
  const handle: Surface = {
    opened: false,
    calls: [],
    set: opened => { handle.opened = opened },
    open: () => { handle.calls.push('open'); handle.set(true) },
    close: () => { handle.calls.push('close'); handle.set(false) },
    toggle: () => { handle.set(!handle.opened) },
  }

  return handle
}

const linked = (): { modal: ModalService, toggle: Surface } => {
  const modal = createModalService()
  const toggle = surface()
  modal.link(toggle)

  return { modal, toggle }
}

/** Lets every continuation queued by a settled request run. */
const flush = async () => { await new Promise(resolve => setTimeout(resolve, 0)) }

describe('@owlmeans/client — modal service, one request', () => {
  test('resolves with the body\'s response and closes the surface on an empty stack', async () => {
    const { modal, toggle } = linked()

    const answer = modal.request<string>(Lower)
    expect(modal.layer()?.Com).toBe(Lower)
    expect(toggle.opened).toBe(true)

    modal.response('A')
    expect(await answer).toBe('A')
    await flush()
    expect(modal.stack).toHaveLength(0)
    expect(toggle.opened).toBe(false)
    expect(toggle.calls).toEqual(['open', 'close'])
  })

  test('cancel resolves it with null', async () => {
    const { modal, toggle } = linked()

    const answer = modal.request<string>(Lower)
    modal.cancel()
    expect(await answer).toBeNull()
    expect(modal.stack).toHaveLength(0)
    expect(toggle.opened).toBe(false)
  })

  test('error rejects it with the error', async () => {
    const { modal, toggle } = linked()

    const answer = modal.request<string>(Lower)
    const failure = new Error('body failed')
    modal.error(failure)
    await expect(answer).rejects.toBe(failure)
    expect(modal.stack).toHaveLength(0)
    expect(toggle.opened).toBe(false)
  })

  test('an answer with nothing on the stack does nothing', () => {
    const { modal, toggle } = linked()

    modal.response('A')
    modal.cancel()
    expect(modal.stack).toHaveLength(0)
    expect(toggle.calls).toEqual([])
  })

  test('a request issued before the surface links is shown when it links', async () => {
    const modal = createModalService()
    const answer = modal.request<string>(Lower)
    const toggle = surface()

    modal.link(toggle)
    expect(toggle.opened).toBe(true)
    expect(modal.layer()?.Com).toBe(Lower)

    modal.response('A')
    expect(await answer).toBe('A')
  })
})

describe('@owlmeans/client — modal service, stacked requests', () => {
  test('the upper resolves first and the lower is shown again, then the lower resolves', async () => {
    const { modal, toggle } = linked()

    const lower = modal.request<string>(Lower)
    const upper = modal.request<string>(Upper)
    expect(modal.stack.map(layer => layer.Com)).toEqual([Lower, Upper])
    expect(modal.layer()?.Com).toBe(Upper)

    modal.response('up')
    expect(await upper).toBe('up')
    await flush()
    // The upper's own continuation ran and took nothing more off the stack.
    expect(modal.stack.map(layer => layer.Com)).toEqual([Lower])
    expect(modal.layer()?.Com).toBe(Lower)
    expect(toggle.opened).toBe(true)
    expect(toggle.calls).toEqual(['open', 'open', 'open'])

    modal.response('down')
    expect(await lower).toBe('down')
    await flush()
    expect(modal.stack).toHaveLength(0)
    expect(toggle.opened).toBe(false)
    expect(toggle.calls).toEqual(['open', 'open', 'open', 'close'])
  })

  test('cancelling the upper keeps the lower open and its request pending', async () => {
    const { modal, toggle } = linked()

    const lower = modal.request<string>(Lower)
    let lowerSettled = false
    void lower.then(() => { lowerSettled = true })
    const upper = modal.request<string>(Upper)

    modal.cancel()
    expect(await upper).toBeNull()
    await flush()
    expect(modal.layer()?.Com).toBe(Lower)
    expect(toggle.opened).toBe(true)
    expect(lowerSettled).toBe(false)

    modal.response('down')
    expect(await lower).toBe('down')
    expect(toggle.opened).toBe(false)
  })

  test('an error in the upper rejects only the upper', async () => {
    const { modal, toggle } = linked()

    const lower = modal.request<string>(Lower)
    const upper = modal.request<string>(Upper)

    const failure = new Error('upper failed')
    modal.error(failure)
    await expect(upper).rejects.toBe(failure)
    await flush()
    expect(modal.layer()?.Com).toBe(Lower)
    expect(toggle.opened).toBe(true)

    modal.cancel()
    expect(await lower).toBeNull()
  })

  test('a layer settled directly still leaves the stack exactly once', async () => {
    const { modal, toggle } = linked()

    const lower = modal.request<string>(Lower)
    const upper = modal.request<string>(Upper)

    modal.stack[0]?.resolve?.('down')
    expect(await lower).toBe('down')
    await flush()
    expect(modal.stack.map(layer => layer.Com)).toEqual([Upper])
    expect(toggle.opened).toBe(true)

    modal.response('up')
    expect(await upper).toBe('up')
    expect(modal.stack).toHaveLength(0)
    expect(toggle.opened).toBe(false)
  })
})
