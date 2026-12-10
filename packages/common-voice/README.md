# @owlmeans/common-voice

The browser-safe contract of voice input in OwlMeans apps: the protocol tree a server binds and a
client calls to turn one recording into text, the wire shapes, the limits, the accepted audio types
and the error family. It has no Node imports, does no I/O and names no transcription service: the
server is `@owlmeans/server-voice` (a provider package such as `@owlmeans/server-voice-openai` plugs
into it), the client `@owlmeans/client-voice`, the React UI `@owlmeans/web-voice`.

- **Protocols** — `makeVoiceProtocols`: `options` (is dictation on, its ceilings) and a streamed
  `transcribe` route taking the recording as the raw body, mountable under any parent.
- **Shapes** — `VoiceOptions`, `VoiceTranscribeQuery` (`seconds` measured by the client, a
  `language` hint, an opaque `scope` for attribution), `VoiceTranscript`, `VoiceUsage` (duration or
  tokens, as a provider reports it), with AJV schemas.
- **Limits and types** — `VOICE_LIMITS` (10 MiB, 300 seconds, at least 256 bytes),
  `VOICE_AUDIO_TYPES` and the extension each travels under.
- **Type helper** — `voiceTypeHelper`: the base of a recorder's type, its extension and file name,
  whether it is accepted.
- **Errors** — `VoiceError` and its family with their HTTP statuses, registered with
  `@owlmeans/error` so they survive marshalling.

## Installation

```bash
bun add @owlmeans/common-voice@^0.2.8-rc.0 ajv
```

`ajv` is a peer dependency (the schemas are typed with its `JSONSchemaType`). Add
`@owlmeans/server-voice`, `@owlmeans/client-voice` or `@owlmeans/web-voice` (same version) on the
side that serves, sends or renders dictation.

## Quick start

Declare the tree once, in a module both the server and the client import:

```typescript
import { makeVoiceProtocols } from '@owlmeans/common-voice'

export const voiceProtocols = makeVoiceProtocols({
  alias: 'app-voice',          // route aliases app-voice:options, app-voice:transcribe
  parent: apiBase,             // its guards and gate are inherited
  path: '/voice',
})
```

| Member | Route |
|---|---|
| `options` | `GET <path>` — answers `VoiceOptions` `{ enabled, maxSeconds, maxBytes, types }` |
| `transcribe` | `POST <path>/transcribe?seconds=…&language=…&scope=…` — the recording as the raw body, answers `VoiceTranscript` `{ text, seconds, language? }` |

## Usage

### A tree without a parent

```typescript
import { DEFAULT_GUARD } from '@owlmeans/auth-common'

export const voiceProtocols = makeVoiceProtocols({
  path: '/voice',
  guards: DEFAULT_GUARD,          // a tree without a parent carries its own guards (or a gate)
  maxBytes: 4 * 1024 * 1024,      // the transcribe route answers 413 past it
  types: ['audio/webm', 'audio/mp4'], // and 415 for any other content type
})
```

Two trees in one context need two `alias` values; `service` puts the routes on a remote service.

### Recorder types

```typescript
import { voiceTypeHelper } from '@owlmeans/common-voice'

voiceTypeHelper.baseOf('audio/webm;codecs=opus')   // 'audio/webm'
voiceTypeHelper.filenameOf('audio/mp4')            // 'voice.mp4'
voiceTypeHelper.isAccepted('video/webm')           // false
```

### Errors

| Error | Status | Means |
|---|---|---|
| `VoiceEmptyError` | 400 | Nothing to transcribe (fewer than `VOICE_LIMITS.minBytes`) |
| `VoiceTooLongError` | 413 | Longer or larger than the service takes |
| `VoiceUnsupportedTypeError` | 415 | Not an accepted audio type, or the bytes are not what the type says |
| `VoiceProviderError` | 502 | The transcription service failed |
| `VoiceUnavailableError` | 503 | Dictation is off, or no provider is configured |

Each is a `ResilientError`: `ResilientError.ensure(ResilientError.marshal(error))` gives the same
class back. An application's own refusals (a balance, a consent) travel beside them with their own
statuses.

## API

| Export | Kind | Description |
|---|---|---|
| `makeVoiceProtocols(options)` | function | The `VoiceProtocols` tree: `base`, `options`, `transcribe` |
| `VoiceProtocolOptions` | type | `alias?`, `parent?`, `path`, `service?`, `guards?`, `gate?`, `maxBytes?`, `types?` |
| `VoiceOptions`, `VoiceTranscribeQuery`, `VoiceTranscript`, `VoiceUsage`, `VoiceLimits` | types | The wire shapes |
| `VoiceOptionsSchema`, `VoiceTranscribeQuerySchema`, `VoiceTranscriptSchema`, `VoiceUsageSchema` | schemas | AJV schemas of the shapes |
| `voiceTypeHelper` / `createVoiceTypeHelper()` | helper | `baseOf`, `extensionOf`, `filenameOf`, `isAccepted` |
| `DEFAULT_VOICE_ALIAS`, `VOICE_LIMITS`, `VOICE_AUDIO_TYPES`, `VOICE_TYPE_EXTENSIONS`, `VOICE_FILE_BASENAME` | consts | Defaults |
| `VOICE_MAX_BITRATE`, `VOICE_SECONDS_TOLERANCE`, `VOICE_LANGUAGE_MAX_LENGTH`, `VOICE_SCOPE_MAX_LENGTH` | consts | The checks a server applies |
| `VoiceError`, `VoiceEmptyError`, `VoiceTooLongError`, `VoiceUnsupportedTypeError`, `VoiceProviderError`, `VoiceUnavailableError` | errors | The error family |

## Security and limits

- **Duration is checked twice.** The client's measured `seconds` must stay within `maxSeconds`
  (plus `VOICE_SECONDS_TOLERANCE`), and the bytes give a floor (`bytes × 8 / VOICE_MAX_BITRATE`) a
  client cannot measure below.
- **Query values are bounded.** `language` is a BCP 47 shape of at most 35 characters, `scope` at
  most 128; no other query field is accepted.
- **No provider names.** Model, keywords and provider live on the server; nothing in the contract
  tells a client which service transcribes.

## Related packages

- `@owlmeans/server-voice` — the voice host, the provider seam and the handlers of this tree.
- `@owlmeans/server-voice-openai` — the OpenAI provider (from the connect repository).
- `@owlmeans/client-voice` — the client calls, the recorder contract and the dictation state machine.
- `@owlmeans/web-voice` — the browser recorder and the dictation button and field.
- `@owlmeans/route` (`streamBody`), `@owlmeans/entrypoint`, `@owlmeans/error`.

<!-- owlmeans:agent-guidance:start -->
## Agent guidance

This package ships embedded agent skills under `agent-meta/`. After installing your
`@owlmeans/*` packages, run the OwlMeans agent-skills installer to place them into
your project's skill store (`.agents/skills/`):

```sh
npx @owlmeans/agent-skills@^0.2.8-rc.0
```

The embedded files are version-matched to this package release. Do not edit them
directly — they are regenerated on each publish. To contribute guidance edits,
open a PR against the source monorepo.
<!-- owlmeans:agent-guidance:end -->
