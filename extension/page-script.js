/**
 * MCP Web Bridge - Page Script
 *
 * Runs in the page context to access window.__MCP_BRIDGE__
 * Communicates with content script via postMessage
 */

(function() {
  'use strict';

  let isReady = false;

  /**
   * Check if the web app's MCP bridge is ready
   */
  function checkBridgeReady() {
    if (window.__MCP_BRIDGE__?.isReady) {
      if (!isReady) {
        isReady = true;
        window.postMessage({ type: 'MCP_BRIDGE_READY' }, '*');
        console.log('[MCP Page Script] Bridge detected');
      }
      return true;
    }
    return false;
  }

  /**
   * Listen for bridge ready event from the web app
   */
  window.addEventListener('mcp-bridge-ready', () => {
    if (!isReady) {
      isReady = true;
      window.postMessage({ type: 'MCP_BRIDGE_READY' }, '*');
      console.log('[MCP Page Script] Bridge ready event received');
    }
  });

  /**
   * Listen for MCP requests from content script
   */
  window.addEventListener('message', async (event) => {
    if (event.source !== window) return;

    const { type, data } = event.data;

    if (type === 'MCP_REQUEST') {
      const { requestId, request } = data;
      const response = await handleRequest(request);

      window.postMessage({
        type: 'MCP_RESPONSE',
        data: { requestId, response },
      }, '*');
    }
  });

  /**
   * Forward request to the web app's MCP bridge
   */
  async function handleRequest(request) {
    if (!window.__MCP_BRIDGE__?.handleRequest) {
      return {
        id: request.id,
        error: {
          code: -32603,
          message: 'MCP bridge not available. Make sure the web app is loaded.',
        },
      };
    }

    try {
      return await window.__MCP_BRIDGE__.handleRequest(request);
    } catch (error) {
      return {
        id: request.id,
        error: {
          code: -32603,
          message: error.message || 'Failed to execute request',
        },
      };
    }
  }

  // Poll for bridge ready
  const checkInterval = setInterval(() => {
    if (checkBridgeReady()) {
      clearInterval(checkInterval);
    }
  }, 500);

  // Stop polling after 30 seconds
  setTimeout(() => clearInterval(checkInterval), 30000);

  // Initial check
  checkBridgeReady();
})();
