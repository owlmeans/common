import type { Stack } from '../../stack/types.js'
import type { ProjectArea } from '../consts.js'
import type { AreaDescriptor, ProjectTenancy } from '../types.js'

/** Which of a product's audiences act inside a tenant organization. */
export interface TenancyHelper {
  /**
   * The tenancy of a resolved blueprint.
   *
   * Total, like `landingGatePreferenceOf`: an absent layer, an absent key and a value this deploy
   * cannot read all answer {@link NO_TENANCY}. Only a literal `true` turns a flag on, because a flag
   * read as on by mistake splits a product's people into organizations nobody asked for, while one
   * read as off leaves the application exactly as it was before tenancy existed.
   */
  tenancyOf: (stack?: Pick<Stack, 'experience'> | null) => ProjectTenancy
  /** The tenancy flag of an area KIND ({@link TENANCY_AREA_KINDS}); `null` for guest and admin, which have none. */
  flagOf: (kind: ProjectArea) => keyof ProjectTenancy | null
  /**
   * Whether an area KIND's people act inside a tenant organization — the kind's flag alone.
   *
   * Guest has no organization to act in, and admin is the project owner, who stands above every
   * tenant rather than inside one — so both are never tenanted, whatever the flags say. A reader that
   * holds the area itself asks {@link tenantedAreaOf}, which also reads the area's own switch.
   */
  tenantedArea: (area: ProjectArea, tenancy: ProjectTenancy) => boolean
  /**
   * Whether ONE area's people act inside a tenant organization: its kind's flag is on AND the area
   * does not switch it off (`tenanted !== false`). An area's own flag only ever switches tenancy off
   * inside an on kind — `true` on a kind whose flag is off stays off; guest and admin are never
   * tenanted. With no area flags this is exactly {@link tenantedArea} of the area's kind.
   */
  tenantedAreaOf: (area: Pick<AreaDescriptor, 'kind' | 'tenanted'>, tenancy: ProjectTenancy) => boolean
  /**
   * The project's tenancy as ONE area sees it — the flags a run acting in that area applies: the
   * area's own kind flag switched off where the area switches it off, every other flag as it is. The
   * same object (`tenancy`) when nothing changes, so a project without area flags passes its tenancy
   * on untouched. `null`/absent area: the tenancy itself.
   */
  forArea: (tenancy: ProjectTenancy, area?: Pick<AreaDescriptor, 'kind' | 'tenanted'> | null) => ProjectTenancy
  /**
   * The project's tenancy as a SET of areas sees it — what an app serving those areas, or a structure listing
   * them, applies: a kind's flag holds while ANY of its areas in the set is tenanted ({@link tenantedAreaOf}),
   * and goes off only when every area of its kind there switches it off; a flag whose kind has no area in the
   * set, and every flag already off, stays as it is. The same object (`tenancy`) when nothing changes;
   * `null`/absent or empty areas: the tenancy itself. One area is exactly {@link forArea}.
   */
  forAreas: (tenancy: ProjectTenancy, areas?: readonly Pick<AreaDescriptor, 'kind' | 'tenanted'>[] | null) => ProjectTenancy
}
