import { i18nHelper } from '@owlmeans/i18n'
import { WEB_VOICE_RESOURCE } from './consts.js'

import en from './i18n/en.json' with { type: 'json' }
import pl from './i18n/pl.json' with { type: 'json' }
import ru from './i18n/ru.json' with { type: 'json' }
import be from './i18n/be.json' with { type: 'json' }
import uk from './i18n/uk.json' with { type: 'json' }
import es from './i18n/es.json' with { type: 'json' }
import de from './i18n/de.json' with { type: 'json' }
import fr from './i18n/fr.json' with { type: 'json' }

i18nHelper.addI18nLib('en', WEB_VOICE_RESOURCE, en)
i18nHelper.addI18nLib('pl', WEB_VOICE_RESOURCE, pl)
i18nHelper.addI18nLib('ru', WEB_VOICE_RESOURCE, ru)
i18nHelper.addI18nLib('be', WEB_VOICE_RESOURCE, be)
i18nHelper.addI18nLib('uk', WEB_VOICE_RESOURCE, uk)
i18nHelper.addI18nLib('es', WEB_VOICE_RESOURCE, es)
i18nHelper.addI18nLib('de', WEB_VOICE_RESOURCE, de)
i18nHelper.addI18nLib('fr', WEB_VOICE_RESOURCE, fr)
