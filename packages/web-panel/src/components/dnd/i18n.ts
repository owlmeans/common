import { i18nHelper } from '@owlmeans/i18n'
import { DND_I18N_RESOURCE } from './consts.local.js'

import en from './i18n/en.json' with { type: 'json' }
import pl from './i18n/pl.json' with { type: 'json' }
import ru from './i18n/ru.json' with { type: 'json' }
import be from './i18n/be.json' with { type: 'json' }
import uk from './i18n/uk.json' with { type: 'json' }
import es from './i18n/es.json' with { type: 'json' }
import de from './i18n/de.json' with { type: 'json' }
import fr from './i18n/fr.json' with { type: 'json' }

i18nHelper.addI18nLib('en', DND_I18N_RESOURCE, en)
i18nHelper.addI18nLib('pl', DND_I18N_RESOURCE, pl)
i18nHelper.addI18nLib('ru', DND_I18N_RESOURCE, ru)
i18nHelper.addI18nLib('be', DND_I18N_RESOURCE, be)
i18nHelper.addI18nLib('uk', DND_I18N_RESOURCE, uk)
i18nHelper.addI18nLib('es', DND_I18N_RESOURCE, es)
i18nHelper.addI18nLib('de', DND_I18N_RESOURCE, de)
i18nHelper.addI18nLib('fr', DND_I18N_RESOURCE, fr)
