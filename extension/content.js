/**
 * MCP Web Bridge - Content Script
 *
 * This script runs in the content script context and:
 * 1. Injects a page script to access window.__MCP_BRIDGE__
 * 2. Connects to the MCP server via WebSocket
 * 3. Forwards messages between them
 */

const WS_URL = 'ws://localhost:3456';
const RECONNECT_INTERVAL = 3000;

let ws = null;
let isReady = false;
let reconnectTimeout = null;
let pendingRequests = new Map();

/**
 * Inject page script to access the web app's MCP bridge
 */
function injectPageScript() {
  const script = document.createElement('script');
  script.src = chrome.runtime.getURL('page-script.js');
  script.onload = () => script.remove();
  (document.head || document.documentElement).appendChild(script);
}

/**
 * Listen for messages from the injected page script
 */
window.addEventListener('message', (event) => {
  if (event.source !== window) return;

  const { type, data } = event.data;

  if (type === 'MCP_BRIDGE_READY') {
    isReady = true;
    console.log('[MCP Extension] Bridge ready');
    connectWebSocket();
  }

  if (type === 'MCP_RESPONSE') {
    const { requestId, response } = data;
    const pending = pendingRequests.get(requestId);
    if (pending) {
      pendingRequests.delete(requestId);
      if (ws?.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify(response));
      }
    }
  }
});

/**
 * Connect to the MCP server via WebSocket
 */
function connectWebSocket() {
  if (ws?.readyState === WebSocket.OPEN || ws?.readyState === WebSocket.CONNECTING) {
    return;
  }

  if (!isReady) {
    return;
  }

  console.log('[MCP Extension] Connecting to MCP server...');

  try {
    ws = new WebSocket(WS_URL);

    ws.onopen = () => {
      console.log('[MCP Extension] Connected to MCP server');
      if (reconnectTimeout) {
        clearTimeout(reconnectTimeout);
        reconnectTimeout = null;
      }
    };

    ws.onmessage = (event) => {
      try {
        const request = JSON.parse(event.data);
        const requestId = `${request.id}-${Date.now()}`;
        pendingRequests.set(requestId, request);

        // Forward to page script
        window.postMessage({
          type: 'MCP_REQUEST',
          data: { requestId, request },
        }, '*');
      } catch (error) {
        console.error('[MCP Extension] Error handling message:', error);
      }
    };

    ws.onclose = () => {
      console.log('[MCP Extension] Disconnected from MCP server');
      scheduleReconnect();
    };

    ws.onerror = () => {
      ws.close();
    };
  } catch (error) {
    console.error('[MCP Extension] WebSocket error:', error);
    scheduleReconnect();
  }
}

/**
 * Schedule a reconnection attempt
 */
function scheduleReconnect() {
  if (reconnectTimeout) return;

  reconnectTimeout = setTimeout(() => {
    reconnectTimeout = null;
    if (isReady) {
      connectWebSocket();
    }
  }, RECONNECT_INTERVAL);
}

// Inject page script when DOM is ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', injectPageScript);
} else {
  injectPageScript();
}
