/** The prefix every `ApiClientError` message carries. */
export const API_CLIENT_MARKER = 'api:client:'

/** The marker of an `ApiStatusError`: `api:client:status:<n>[:<incident id>]`. */
export const API_STATUS_MARKER = `${API_CLIENT_MARKER}status:`

/** The prefix every `ApiNetworkError` message carries: `api:network:<CODE>`. */
export const API_NETWORK_MARKER = 'api:network:'
