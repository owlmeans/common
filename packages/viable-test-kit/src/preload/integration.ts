// The integration preload: `bun test --preload @owlmeans/viable-test-kit/preload/integration tests/integration`.
import { TestLevel } from '@owlmeans/viable-common'
import { preloadHelper } from './install.js'

await preloadHelper.install(TestLevel.Integration)
