import type { TestKit } from './types.js'
import { testKitRegistry } from './registry.js'

/** The kit of this test process — what the level's preload seated (`tests/kit/index.ts`: `export const kit = testKit()`). */
export const testKit = (): TestKit => testKitRegistry.current()
