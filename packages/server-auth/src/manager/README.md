# OwlMeans Auth Manager App

The **OwlMeans Auth Manager App** is a complete server application for managing authentication and authorization services within the OwlMeans Common Libraries ecosystem. This manager application serves as the core authentication service providing secure authentication, token management, and relay functionality for distributed microservices architectures.

## Purpose

This manager application provides a complete authentication service implementation designed for:

- **Authentication Management**: Secure user authentication with multiple credential types
- **Token Management**: Signed credential envelopes (`@owlmeans/basic-envelope`, Ed25519) issued once a plugin accepts the credential
- **Relay Service**: Cross-service authentication relay for distributed architectures
- **API Security**: Comprehensive API endpoint protection with guards and gates
- **Socket Communication**: Real-time authentication over WebSocket connections
- **Microservice Integration**: Seamless integration with other OwlMeans services

## Key Concepts

### Authentication Model
The manager implements a comprehensive authentication model that handles:
- **Initialization**: Setup and configuration of authentication providers
- **Authentication**: User credential validation and token generation
- **Relay**: Cross-service token validation and relay functionality

### Rely Service
A specialized guard service that enables authentication token relay between microservices, allowing for:
- **One-Time Tokens**: Secure single-use authentication tokens
- **Wallet DID Authentication**: Decentralized identity authentication support
- **Challenge Validation**: Anti-replay protection using challenge-response mechanisms

### Entrypoint-Based Architecture
The manager is built on the OwlMeans entrypoint system, providing:
- **Route Management**: Standardized API endpoints for authentication operations
- **Handler Registration**: Protocol-backed request handlers for different authentication flows
- **Guard Integration**: Automatic security enforcement at the entrypoint level

## Installation

This manager app is part of the `@owlmeans/server-auth` package:

```bash
npm install @owlmeans/server-auth@^0.2.6-alpha.0
```

## API Reference

### Types

#### `AppConfig`
Configuration interface for the Auth Manager App.

```typescript
interface AppConfig extends ServerConfig, KlusterConfig, AuthServiceConfig {
  services: Record<string, ServiceRoute>
}
```

Extends base server configuration with Kluster support, the per-deployment `auth` settings and service routing definitions.

#### `AppContext<C extends AppConfig>`
Main application context interface extending server context with additional capabilities.

```typescript
interface AppContext<C extends AppConfig = AppConfig> extends ServerContext<C>,
  ApiServerAppend,
  StaticResourceAppend { }
```

Provides comprehensive context management with:
- **ServerContext**: Base server functionality
- **ApiServerAppend**: HTTP API server capabilities
- **StaticResourceAppend**: Static resource serving

#### `AuthModel`
Core authentication model interface defining authentication operations.

```typescript
interface AuthModel {
  init: (request: AllowanceRequest) => Promise<AllowanceResponse>
  authenticate: (credential: AuthCredentials) => Promise<AuthToken>
  rely: (conn: Connection, source?: Auth | null) => Promise<void>
}
```

**Methods:**
- **`init`**: Initialize authentication session and return allowance parameters
- **`authenticate`**: Validate credentials and return authentication token
- **`rely`**: Establish authentication relay over WebSocket connection

#### `RelyService`
Guard service interface for handling authentication relay.

```typescript
interface RelyService extends GuardService {
}
```

Extends the base GuardService to provide authentication relay capabilities.

#### `RelyAllowanceRequest`
Extended allowance request interface for relay operations.

```typescript
interface RelyAllowanceRequest extends AllowanceRequest {
  auth?: Auth
  provideRely?: RelyLinker
  conn?: Connection
}
```

**Properties:**
- **`auth`**: Optional authentication context
- **`provideRely`**: Function to link rely tokens
- **`conn`**: WebSocket connection for real-time relay

#### `RelyLinker`
Function interface for linking rely tokens between services.

```typescript
interface RelyLinker {
  (rely: RelyToken, source: RelyToken, notify?: boolean): Promise<void>
}
```

#### `RelyCarrier`
Container for relay token relationships.

```typescript
interface RelyCarrier {
  source: RelyToken
  rely: RelyToken
}
```

### Factory Functions

#### `makeContext<C extends AppConfig, T extends AppContext<C>>(cfg: C, customize?: boolean): T`

Creates a fully configured application context for the Auth Manager App.

```typescript
import { makeContext, config } from '@owlmeans/server-auth/manager'
import type { AppConfig } from '@owlmeans/server-auth/manager'
import { sservice } from '@owlmeans/server-config'

const cfg = config<AppConfig>('auth-manager')
sservice({ service: 'auth-manager', internalHost: 'localhost', internalPort: 3000 }, cfg)

const context = makeContext(cfg)
```

**Parameters:**
- `cfg`: Application configuration
- `customize`: Optional flag to skip registering the default rely service (`DEFAULT_RELY`) and the static `AUTH_CACHE` resource

**Returns:** Configured application context with all necessary services

#### `createRelyService(alias?: string): RelyService`

Creates a rely service for authentication token relay.

```typescript
import { createRelyService } from '@owlmeans/server-auth/manager'

const relyService = createRelyService('custom-rely')
context.registerService(relyService)
```

**Parameters:**
- `alias`: Optional service alias (defaults to 'auth-rely')

**Returns:** Configured rely service

### Core Functions

#### `main<C extends AppConfig, T extends AppContext<C>>(ctx: T): Promise<void>`

Main application entry point that configures and starts the Auth Manager App.

```typescript
import { main, makeContext } from '@owlmeans/server-auth/manager'

const context = makeContext(cfg)
await main(context)
```

**Functionality:**
- Registers the manager's `entrypoints`
- Configures and initializes the context
- Starts the API server and begins listening for requests

### Authentication Handlers

#### `authenticationInit`
Handler factory for authentication initialization requests.

```typescript
const authenticationInit: (protocol: EntrypointProtocol<{ body: AllowanceRequest }, AllowanceResponse>) => handler
```

Builds the body handler bound to `authProtocols.init`: it runs `makeAuthModel(context).init(body)`
and answers with a signed, single-use challenge.

#### `authenticate`
Handler factory for credential authentication requests.

```typescript
const authenticate: (protocol: EntrypointProtocol<{ body: AuthCredentials }, AuthToken>) => handler
```

Runs `makeAuthModel(context).authenticate(body)`: the plugin of the challenge's type validates the
credential, and the manager answers with a signed credential envelope.

#### `rely`
Handler factory for authentication relay over WebSocket connections.

```typescript
const rely: (protocol: EntrypointProtocol<{ query: Partial<AuthToken> }, undefined>) => handler
```

Establishes authentication relay for real-time communication channels.

### Constants

#### `DEFAULT_RELY`
Default alias for the rely service.

```typescript
const DEFAULT_RELY = 'auth-rely'
```

#### `RELY_TUNNEL`
Identifier for rely tunnel connections.

```typescript
const RELY_TUNNEL = 'rely-tunnel'
```

## Usage Examples

### Basic Server Setup

```typescript
import { main, makeContext, config } from '@owlmeans/server-auth/manager'
import type { AppConfig } from '@owlmeans/server-auth/manager'
import { sservice } from '@owlmeans/server-config'

// Create application configuration
const cfg = config<AppConfig>('auth-manager')
sservice({ service: 'auth-manager', internalHost: 'localhost', internalPort: 3000 }, cfg)

// Create and start the application
const context = makeContext(cfg)
await main(context)

console.log('Auth Manager App is running on port 3000')
```

### Custom Context Configuration

```typescript
import { makeContext, createRelyService } from '@owlmeans/server-auth/manager'

// Create custom context without the default rely service and AUTH_CACHE resource
const context = makeContext(cfg, true)

// The rely route is guarded by DEFAULT_RELY ('auth-rely') — register a rely service under it
context.registerService(createRelyService())

// Register the anti-replay store under AUTH_CACHE (e.g. a Redis resource for several replicas)
context.registerResource(customCacheResource)

// Configure and initialize
await context.configure().init()
```

### Authentication Model Usage

```typescript
import { makeAuthModel, makeContext } from '@owlmeans/server-auth/manager'
import { AuthenticationType, AuthRole } from '@owlmeans/auth'

const context = makeContext(cfg)
const authModel = makeAuthModel(context)

// Issue a signed, single-use challenge
const allowance = await authModel.init({ type: AuthenticationType.BasicEd25519, userId })

// Exchange the answered challenge for a signed credential envelope
const authToken = await authModel.authenticate({
  type: AuthenticationType.BasicEd25519,
  role: AuthRole.User,
  userId,
  challenge: allowance.challenge,
  credential: signatureOfTheChallenge,
})

// Handle WebSocket relay
const connection = getWebSocketConnection()
await authModel.rely(connection, auth)
```

`makeAuthModel(context, { plugins })` takes an exclusive plugin list instead of the global registry.

### API Integration

`main(context)` registers the manager's immutable `entrypoints` and starts the API server. For a
custom bootstrap, register the exported collection yourself; the manager's protocols are then
addressed through the same `context.entrypoint(protocol)` lookup as application endpoints.

```typescript
import { entrypoints, makeContext } from '@owlmeans/server-auth/manager'

const context = makeContext(cfg)
context.registerEntrypoints(entrypoints)
await context.configure().init()
```

## API Endpoints

The Auth Manager App automatically exposes these authentication endpoints (the `authProtocols`
declarations of `@owlmeans/auth-common`):

### POST `/authentication/init`
Initialize authentication session.

**Request Body** (`AllowanceRequest`):
```typescript
{
  type: string,     // the authentication plugin type
  userId?: string,  // plus the other optional AuthPayload fields
  source?: string
}
```

**Response** (`AllowanceResponse`):
```typescript
{
  challenge: string
}
```

### POST `/authentication/authenticate`
Authenticate user credentials.

**Request Body** (`AuthCredentials`):
```typescript
{
  type: string,
  role: AuthRole,
  userId: string,
  challenge: string,
  credential: string
}
```

**Response** (`AuthToken`):
```typescript
{
  token: string
}
```

### WebSocket `/authentication/rely`
Establish authentication relay connection.

**Query Parameters:**
- `token`: Authentication token for relay validation

## Security Features

### Guard System
The manager implements comprehensive request guards:
- **Authentication Guards**: Validate user authentication status
- **Rely Guards**: Secure cross-service authentication relay
- **Challenge Validation**: Anti-replay protection mechanisms

### Token Management
- **Signed Envelopes**: Ed25519-signed credential envelopes (`@owlmeans/basic-envelope`)
- **One-Time Tokens**: Single-use authentication tokens for enhanced security
- **Token Relay**: Secure token passing between microservices

### Wallet DID Support
- **Decentralized Identity**: Wallet-based authentication over the rely socket
- **Cryptographic Validation**: Secure signature verification
- **Challenge-Response**: Anti-replay protection for DID authentication

## Error Handling

The manager handles various authentication errors:

### `AuthenFailed`
Thrown when authentication validation fails.

```typescript
try {
  await authModel.authenticate(credentials)
} catch (error) {
  if (error instanceof AuthenFailed) {
    console.error('Authentication failed:', error.message)
  }
}
```

### Common Error Scenarios
- **Invalid Credentials**: The plugin rejects the presented credential
- **Expired Challenge**: Authentication challenge has expired  
- **Invalid Token**: Malformed or expired authentication token
- **Rely Failure**: Cross-service authentication relay failed

## Integration Patterns

### Microservice Architecture

The auth manager is a service of its own; other services declare it as a backend service route and
verify its tokens with `appendAuthService` from the package root.

```typescript
import { config } from '@owlmeans/server-auth/manager'
import type { AppConfig } from '@owlmeans/server-auth/manager'
import { sservice } from '@owlmeans/server-config'

// Auth Manager as central authentication service
const managerCfg = config<AppConfig>('auth-manager')
sservice({ service: 'auth-manager', internalHost: 'auth-manager', internalPort: 3001 }, managerCfg)

// Another service names the auth manager among its services
const userCfg = config('user-service')
sservice({ service: 'user-service', internalHost: 'user-service', internalPort: 3002 }, userCfg)
sservice({ service: 'auth-manager', internalHost: 'auth-manager', internalPort: 3001 }, userCfg)
```

### Load Balancing and High Availability

The static `AUTH_CACHE` resource `makeContext` registers holds the spent challenges in process,
which is correct for a single replica only. With several replicas, pass `customize = true` and
register a shared resource (e.g. Redis) under `AUTH_CACHE`.

## Best Practices

1. **Secure Configuration**: Store sensitive configuration in environment variables or secrets
2. **Service Discovery**: Use proper service discovery mechanisms in microservice deployments
3. **Token Rotation**: Implement regular token refresh and rotation
4. **Monitoring**: Add comprehensive logging and monitoring for authentication events
5. **Rate Limiting**: Implement rate limiting to prevent brute force attacks
6. **HTTPS Only**: Always use HTTPS in production environments

## Dependencies

This manager app depends on:
- `@owlmeans/auth` - Core authentication functionality
- `@owlmeans/auth-common` - Shared authentication components
- `@owlmeans/server-context` - Server context management
- `@owlmeans/server-api` - HTTP API server functionality
- `@owlmeans/server-socket` - WebSocket server support
- `@owlmeans/static-resource` - Static resource management
- `@owlmeans/api-config-server` - API configuration server

## Related Packages

- [`@owlmeans/server-auth`](../../README.md) - Parent server authentication package
- [`@owlmeans/auth`](../../../auth/README.md) - Core authentication library
- [`@owlmeans/client-auth`](../../../client-auth/README.md) - Client-side authentication
- [`@owlmeans/context`](../../../context/README.md) - Context management system
