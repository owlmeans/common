// The unit preload: `bun test --preload @owlmeans/viable-test-kit/preload/unit tests/unit`.
import { TestLevel } from '@owlmeans/viable-common'
import { preloadHelper } from './install.js'

await preloadHelper.install(TestLevel.Unit)
