/**
 * @constellia/api-client
 *
 * Typed HTTP + WebSocket client shared by web, desktop, and mobile.
 * Implemented in Task 1.3 (auth) and Task 1.8 (WebSocket messaging).
 *
 * Responsibilities:
 * - Typed wrappers for all REST API endpoints
 * - WebSocket connection management with reconnection
 * - Client version headers (X-Client-Version, X-Client-Platform)
 * - Version compatibility checks (X-Min-Client-Version enforcement)
 * - Token refresh on 401 responses
 */

export * from "./client.js";
export * from "./websocket.js";
