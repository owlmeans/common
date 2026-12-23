import { ProjectArea, STANDARD_AREAS } from '../../src/areas/consts.js'
import type { AppMap } from '../../src/topology/apps/types.js'

/** Three apps: guest + user in `main`, the admin area in `admin`, the operator area in an app of its own, `backoffice`. */
export const threeApps = (): AppMap => ({
  areas: STANDARD_AREAS.map(area => ({ ...area })),
  apps: [
    { name: 'main', mount: '', areas: [ProjectArea.Guest, ProjectArea.User], web: 'web', api: 'api', index: 0 },
    { name: 'admin', mount: 'admin', areas: [ProjectArea.Admin], web: 'admin-web', api: 'admin-api', index: 1 },
    { name: 'backoffice', mount: 'backoffice', areas: [ProjectArea.Operator], web: 'backoffice-web', api: 'backoffice-api', index: 2 },
  ],
})
