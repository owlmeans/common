/** The most secondary blueprints one app carries. */
export const APP_BLUEPRINTS_EXTRA_MAX = 2

/** The longest reason an entry keeps. */
export const APP_BLUEPRINTS_WHY_MAX = 500

/** Who may have decided an entry: the person, or the agent's model. */
export const APP_BLUEPRINTS_SOURCES = Object.freeze(['person', 'model'] as const)
