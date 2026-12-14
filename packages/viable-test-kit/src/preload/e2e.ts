// The e2e preload: `bun test --preload @owlmeans/viable-test-kit/preload/e2e tests/e2e`.
import { TestLevel } from '@owlmeans/viable-common'
import { preloadHelper } from './install.js'

await preloadHelper.install(TestLevel.E2e)
