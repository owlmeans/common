import { makeTestKit } from '../kit.js'
import { TEST_KIT_SLOT } from './consts.local.js'
import type { TestKit, TestKitRegistry } from './types.js'

export const createTestKitRegistry = (): TestKitRegistry => {
  const holder = globalThis as { [TEST_KIT_SLOT]?: TestKit }

  const seat: TestKitRegistry['seat'] = kit => {
    holder[TEST_KIT_SLOT] = kit

    return kit
  }

  return {
    current: () => holder[TEST_KIT_SLOT] ?? seat(makeTestKit()),
    seat,
    seated: () => holder[TEST_KIT_SLOT] != null,
  }
}

export const testKitRegistry = createTestKitRegistry()
