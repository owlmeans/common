import { createService } from '@owlmeans/context'
import { DEF_MODAL_ALIAS } from '../consts.js'
import type { ModalService, ModalServiceAppend, ModalStackLayer } from './types.js'
import type { ClientConfig } from '@owlmeans/client-context'
import type { ClientContext } from '../types.js'
import { useContext } from '../context.js'
import { useNavigate } from '../navigate.js'
import { useEffect } from 'react'

export const createModalService = (alias: string = DEF_MODAL_ALIAS): ModalService => {
  // Tells the linked surface what the stack holds now: `open()` whenever a layer is on top (the
  // surface re-reads `layer()` / `stack` on each call), `close()` once the stack is empty.
  const refresh = () => {
    if (service.stack.length > 0) {
      service.toggle?.open()
    } else {
      service.toggle?.close()
    }
  }

  // Takes ONE layer out by identity, so a layer is never removed twice and never takes another down.
  const remove = (layer: ModalStackLayer) => {
    const index = service.stack.indexOf(layer)
    if (index < 0) {
      return
    }
    service.stack.splice(index, 1)
    refresh()
  }

  // Answers the top layer: it leaves the stack before its request's promise settles.
  const settle = (answer: (layer: ModalStackLayer) => void) => {
    const layer = service.layer()
    if (layer == null) {
      return
    }
    remove(layer)
    answer(layer)
  }

  const service: ModalService = createService<ModalService>(alias, {
    stack: [],

    link: toggle => {
      service.toggle = toggle
      // A request issued before the surface mounted is shown as soon as it links.
      if (service.stack.length > 0) {
        toggle.open()
      }
    },

    layer: () => service.stack.at(-1),

    request: async Com => {
      const layer: ModalStackLayer = { Com }
      const answer = new Promise<any | null>((resolve, reject) => {
        layer.resolve = resolve
        layer.reject = reject
      })
      service.stack.push(layer)
      refresh()

      try {
        return await answer
      } finally {
        // A no-op after `response`/`cancel`/`error`; it only matters for a layer settled directly.
        remove(layer)
      }
    },

    error: error => { settle(layer => layer.reject?.(error)) },

    response: result => { settle(layer => layer.resolve?.(result)) },

    cancel: () => { settle(layer => layer.resolve?.(null)) }
  }, service => async () => { service.initialized = true })

  return service
}

export const appendModalService = <C extends ClientConfig, T extends ClientContext<C>>(
  ctx: T, alias: string = DEF_MODAL_ALIAS
): T & ModalServiceAppend => {
  const service = createModalService(alias)

  const _ctx = ctx as T & ModalServiceAppend

  _ctx.registerService(service)

  _ctx.modal = () => _ctx.service(alias)

  return _ctx
}

export const useSetupModalNavigator = () => {
  const context = useContext()
  const navigator = useNavigate()
  useEffect(() => {
    const modal = context.modal()
    modal.navigator = navigator
  }, [])
}
