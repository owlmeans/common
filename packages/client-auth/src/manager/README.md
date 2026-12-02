# OwlMeans Client Auth Manager

The **OwlMeans Client Auth Manager** is a comprehensive React-based authentication management system for client-side applications within the OwlMeans Common Libraries ecosystem. This manager provides React components and utilities for handling authentication flows, credential management, and secure communication with authentication services.

## Purpose

This manager provides client-side authentication capabilities designed for:

- **React Authentication Components**: Pre-built UI components for authentication flows
- **Authentication State Management**: Centralized authentication state handling
- **Credential Security**: Secure credential management and validation
- **Authentication HOC**: `AuthenticationHOC` builds the authentication screen that hosts a registered authentication plugin
- **WebSocket Tunneling**: Real-time authentication tunnel management
- **Multi-Authentication Types**: Plugins for Ed25519 key, captcha and wallet-tunnel authentication, extensible through the plugin registry

## Key Concepts

### Authentication Components
React components that handle various authentication scenarios:
- **Authentication HOC**: Builds an authentication screen around a plugin's `Implementation` and an optional `Renderer`
- **Tunnel Consumer**: Component for handling WebSocket authentication tunnels
- **Credential Management**: Secure handling of user credentials

### Entrypoint Integration
The manager integrates with the OwlMeans entrypoint system to provide:
- **Browser bindings**: `@owlmeans/client-auth/manager/entrypoints` binds the shared `authProtocols`
  declarations of `@owlmeans/auth-common` — the authentication API calls and the login screens
- **API Integration**: The control a plugin drives calls the `init` and `authenticate` endpoints

### Error Management
Comprehensive error handling for authentication scenarios:
- **Credential Errors**: Specialized error types for credential validation
- **Resilient Error System**: Integration with OwlMeans error management

## Installation

This manager is part of the `@owlmeans/client-auth` package:

```bash
npm install @owlmeans/client-auth@^0.2.6-alpha.0
```

## API Reference

### Types

#### `TunnelAuthenticationProps`
Props interface for tunnel authentication components.

```typescript
interface TunnelAuthenticationProps extends AuthenticationProps {
  // AuthenticationProps: type?, callback?, source?, plus the entrypoint context params
  callback: TunnelAuthCallback // (token: AuthToken, wallet: WalletFacade) => Promise<boolean>
}
```

### Components

#### `AuthenticationHOC(Renderer?, type?)`
Builds the authentication screen for one authentication type: it creates the control
(`makeControl`) and renders the registered plugin's `Implementation` with the given `Renderer`.

```typescript
function AuthenticationHOC(
  Renderer?: AuthenticationRenderer,
  type?: string
): FC<AuthenticationProps>
```

**Parameters:**
- `Renderer`: Optional UI the plugin's `Implementation` draws; it receives `stage`, `type`, `control` and `params`
- `type`: Authentication type to use; the screen's `type` prop or route param wins, and `basic-ed25519` is the default

**Returns:** The screen component (`AuthenticationProps`: `type?`, `callback?`, `source?`)

A type with no registered plugin throws `SyntaxError` when the screen mounts.

```typescript
import { AuthenticationHOC } from '@owlmeans/client-auth/manager'
import { AuthenticationType } from '@owlmeans/auth'

// The screen for the registered type taken from the route
const LoginScreen = AuthenticationHOC()

// Or with a specific renderer and authentication type
const KeyLoginScreen = AuthenticationHOC(KeyForm, AuthenticationType.BasicEd25519)
```

#### `TunnelConsumer`
React component for handling WebSocket authentication tunnels.

```typescript
const TunnelConsumer: FC<Partial<TunnelAuthenticationProps>>
```

Provides a consumer interface for authentication tunnels with automatic WebSocket connection management.

```typescript
import { TunnelConsumer } from '@owlmeans/client-auth/manager'

function App() {
  return (
    <TunnelConsumer
      callback={async (token, wallet) => {
        console.log('Authenticated:', token)
        return true
      }}
    />
  )
}
```

### Error Classes

#### `AuthenCredError`
Specialized error class for credential-related authentication failures.

```typescript
class AuthenCredError extends AuthManagerError {
  static typeName: string
  constructor(message?: string)
}
```

**Usage:**
```typescript
import { AuthenCredError } from '@owlmeans/client-auth/manager'

try {
  await authenticateCredentials(credentials)
} catch (error) {
  if (error instanceof AuthenCredError) {
    console.error('Credential error:', error.message)
  }
}
```

### Entrypoints

#### `entrypoints`
Exported from `@owlmeans/client-auth/manager/entrypoints`: browser bindings of the shared
`authProtocols` declarations — `authen`, `init`, `authenticate`, `rely`, `client`, `login`, the
`loginDefault` / `loginTyped` screens (rendered by `AuthenticationHOC()`) and the dispatcher.
Register them in the client context alongside the application's own entrypoints.

## Usage Examples

### Basic Authentication Setup

```typescript
import { entrypoints } from '@owlmeans/client-auth/manager/entrypoints'
import { makeContext } from '@owlmeans/web-client'

const context = makeContext(config)
context.registerEntrypoints(entrypoints)

await context.configure().init()
```

### Authentication HOC Usage

```typescript
import { AuthenticationHOC } from '@owlmeans/client-auth/manager'
import type { AuthenticationRenderer } from '@owlmeans/client-auth/manager'
import { AuthenticationStage, AuthenticationType } from '@owlmeans/auth'

// The renderer the basic Ed25519 plugin draws once the allowance has been requested
const KeyForm: AuthenticationRenderer = ({ stage, control }) =>
  stage === AuthenticationStage.Authenticate
    ? <KeyInput onSubmit={(userId, privateKey) => control.authenticate({ userId, credential: privateKey })} />
    : null

const KeyLoginScreen = AuthenticationHOC(KeyForm, AuthenticationType.BasicEd25519)

function App() {
  return <KeyLoginScreen callback={async token => { console.log('Token:', token); return false }} />
}
```

### Tunnel Consumer for Real-time Auth

```typescript
import { TunnelConsumer } from '@owlmeans/client-auth/manager'
import { useState } from 'react'

function RealtimeApp() {
  const [authStatus, setAuthStatus] = useState('pending')

  return (
    <div>
      <h1>Real-time Application</h1>
      <p>Auth Status: {authStatus}</p>
      
      <TunnelConsumer
        callback={async (token) => {
          setAuthStatus('authenticated')
          console.log('User authenticated via tunnel:', token)
          return true
        }}
      />
    </div>
  )
}
```

### Custom Authentication Flow

Use the typed authentication protocols from `@owlmeans/auth-common`; the context supplies the
registered client binding and infers the request and response types from the protocol.

```typescript
import { AuthenticationType, AuthRole } from '@owlmeans/auth'
import { authProtocols } from '@owlmeans/auth-common'
import { AuthenCredError } from '@owlmeans/client-auth/manager'
import type { ClientContext } from '@owlmeans/client-context'

async function authenticate(context: ClientContext, credentials: { userId: string, credential: string }) {
  try {
    const allowance = await context.entrypoint(authProtocols.init).call({
      body: { type: AuthenticationType.BasicEd25519 },
    })
    return await context.entrypoint(authProtocols.authenticate).call({
      body: { ...credentials, type: AuthenticationType.BasicEd25519, role: AuthRole.User, challenge: allowance.challenge },
    })
  } catch (error) {
    if (error instanceof AuthenCredError) console.error('Invalid credentials:', error.message)
    throw error
  }
}
```

### Error Handling

```typescript
import { AuthenCredError } from '@owlmeans/client-auth/manager'
import { ResilientError } from '@owlmeans/error'

function AuthErrorHandler({ children }) {
  const handleError = (error) => {
    if (error instanceof AuthenCredError) {
      // Handle credential-specific errors
      toast.error(`Credential error: ${error.message}`)
    } else if (error instanceof ResilientError) {
      // Handle other resilient errors
      toast.error(`Authentication error: ${error.message}`)
    } else {
      // Handle unexpected errors
      toast.error('An unexpected error occurred')
    }
  }

  return (
    <ErrorBoundary onError={handleError}>
      {children}
    </ErrorBoundary>
  )
}
```

## Integration Patterns

### Context Provider Pattern

```typescript
import { createContext, useContext } from 'react'
import { TunnelConsumer } from '@owlmeans/client-auth/manager'

const AuthContext = createContext(null)

function AuthProvider({ children }) {
  const [auth, setAuth] = useState(null)

  return (
    <AuthContext.Provider value={auth}>
      <TunnelConsumer callback={async token => { setAuth(token); return true }} />
      {children}
    </AuthContext.Provider>
  )
}

// Custom hook for using auth context
function useAuth() {
  const auth = useContext(AuthContext)
  if (!auth) throw new Error('useAuth must be used within AuthProvider')
  return auth
}
```

## Authentication Types Supported

Importing `@owlmeans/client-auth/manager` registers plugins for these authentication types:

### Key-based Authentication
```typescript
AuthenticationType.BasicEd25519
```
Signs the server's challenge with an Ed25519 private key. Needs a `Renderer` from a UI package.

### Captcha
```typescript
AuthenticationType.Captcha
```
A solved captcha challenge — proves a person, never an identity.

### Wallet-based Authentication
```typescript
AuthenticationType.WalletConsumer
```
Authentication through a wallet tunnel (`TunnelConsumer`).

Other types are added with `authPluginHelper.registerAuthPlugin(plugin)` (`@owlmeans/client-auth/manager/plugins`).

## Best Practices

1. **Plugin Screens**: Render authentication through `AuthenticationHOC` and registered plugins; authorization stays server-side
2. **Error Boundaries**: Implement proper error boundaries around authentication components
3. **State Management**: Integrate authentication state with your app's state management solution
4. **Type Safety**: Leverage TypeScript for type-safe authentication handling
5. **Graceful Fallbacks**: Provide fallback UI for authentication failures
6. **Security**: Never store sensitive credentials in local storage

## Entrypoint wiring

The manager exports a ready-to-use `entrypoints` collection from `@owlmeans/client-auth/manager/entrypoints`. Compose it with the application's
own declarations and use `bind`/`bindScreen` from `@owlmeans/client-entrypoint` when adding a
custom client handler; handlers are attached to declaration objects, never looked up by alias.

## Dependencies

This manager depends on:
- `@owlmeans/auth` - Core authentication functionality
- `@owlmeans/auth-common` - Shared authentication components
- `@owlmeans/client` - Client-side framework functionality
- `@owlmeans/client-entrypoint` - Typed protocol binding system
- `@owlmeans/error` - Error management system
- `react` - React framework for UI components

## Related Packages

- [`@owlmeans/client-auth`](../../README.md) - Parent client authentication package
- [`@owlmeans/server-auth/manager`](../../../server-auth/src/manager/README.md) - Server-side authentication manager
- [`@owlmeans/auth`](../../../auth/README.md) - Core authentication library
- [`@owlmeans/client`](../../../client/README.md) - Client-side framework
