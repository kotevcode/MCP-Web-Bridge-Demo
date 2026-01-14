#!/usr/bin/env node

/**
 * MCP Web Bridge Server
 *
 * Bridges Claude Code (via MCP/stdio) to web applications through a browser extension.
 *
 * Architecture:
 * ┌─────────────────┐                 ┌───────────────────────────┐
 * │   Claude Code   │◄─── stdio ─────►│  This MCP Server          │
 * │                 │                 │  (WebSocket on port 3456) │
 * └─────────────────┘                 └───────────┬───────────────┘
 *                                                 │ WebSocket
 *                                     ┌───────────▼───────────────┐
 *                                     │  Browser Extension        │
 *                                     │  (content script)         │
 *                                     └───────────┬───────────────┘
 *                                                 │ postMessage
 *                                     ┌───────────▼───────────────┐
 *                                     │  Web Application          │
 *                                     │  (window.__MCP_BRIDGE__)  │
 *                                     └───────────────────────────┘
 */

const { WebSocketServer } = require('ws');
const readline = require('readline');

const WS_PORT = 3456;
const REQUEST_TIMEOUT = 30000;

let extensionWs = null;
let pendingRequests = new Map();

// ─────────────────────────────────────────────────────────────────────────────
// WebSocket Server (for browser extension)
// ─────────────────────────────────────────────────────────────────────────────

const wss = new WebSocketServer({ port: WS_PORT });

wss.on('connection', (ws) => {
  log('Browser extension connected');
  extensionWs = ws;

  ws.on('message', (data) => {
    try {
      const response = JSON.parse(data.toString());
      handleExtensionResponse(response);
    } catch (error) {
      log(`Error parsing extension message: ${error.message}`);
    }
  });

  ws.on('close', () => {
    log('Browser extension disconnected');
    if (extensionWs === ws) {
      extensionWs = null;
      // Reject all pending requests
      for (const [id, { reject }] of pendingRequests) {
        reject(new Error('Extension disconnected'));
      }
      pendingRequests.clear();
    }
  });

  ws.on('error', (error) => {
    log(`WebSocket error: ${error.message}`);
  });
});

wss.on('error', (error) => {
  if (error.code === 'EADDRINUSE') {
    log(`Port ${WS_PORT} is already in use. Is another instance running?`);
    process.exit(1);
  }
  log(`WebSocket server error: ${error.message}`);
});

log(`WebSocket server listening on port ${WS_PORT}`);
log('Waiting for browser extension to connect...');

// ─────────────────────────────────────────────────────────────────────────────
// MCP Protocol Handler (stdio)
// ─────────────────────────────────────────────────────────────────────────────

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
  terminal: false,
});

rl.on('line', async (line) => {
  try {
    const request = JSON.parse(line);
    const response = await handleMCPRequest(request);
    sendResponse(response);
  } catch (error) {
    log(`Error handling request: ${error.message}`);
  }
});

rl.on('close', () => {
  log('stdin closed, shutting down');
  wss.close();
  process.exit(0);
});

/**
 * Handle incoming MCP request from Claude Code
 */
async function handleMCPRequest(request) {
  const { id, method } = request;

  // Handle protocol-level methods locally
  if (method === 'initialize') {
    return {
      jsonrpc: '2.0',
      id,
      result: {
        protocolVersion: '2024-11-05',
        capabilities: {
          tools: {},
        },
        serverInfo: {
          name: 'mcp-web-bridge',
          version: '1.0.0',
        },
      },
    };
  }

  if (method === 'notifications/initialized') {
    return null; // No response needed
  }

  // Forward tool-related requests to extension
  if (method === 'tools/list' || method === 'tools/call') {
    return forwardToExtension(request);
  }

  return {
    jsonrpc: '2.0',
    id,
    error: {
      code: -32601,
      message: `Unknown method: ${method}`,
    },
  };
}

/**
 * Forward request to browser extension via WebSocket
 */
async function forwardToExtension(request) {
  if (!extensionWs || extensionWs.readyState !== 1) {
    return {
      jsonrpc: '2.0',
      id: request.id,
      error: {
        code: -32603,
        message: 'Browser extension not connected. Please open your web app in Chrome with the extension installed.',
      },
    };
  }

  return new Promise((resolve) => {
    const timeout = setTimeout(() => {
      pendingRequests.delete(request.id);
      resolve({
        jsonrpc: '2.0',
        id: request.id,
        error: {
          code: -32603,
          message: 'Request timed out. Make sure the web app is loaded and responsive.',
        },
      });
    }, REQUEST_TIMEOUT);

    pendingRequests.set(request.id, {
      resolve: (response) => {
        clearTimeout(timeout);
        resolve(response);
      },
      reject: (error) => {
        clearTimeout(timeout);
        resolve({
          jsonrpc: '2.0',
          id: request.id,
          error: {
            code: -32603,
            message: error.message,
          },
        });
      },
    });

    extensionWs.send(JSON.stringify(request));
  });
}

/**
 * Handle response from browser extension
 */
function handleExtensionResponse(response) {
  const pending = pendingRequests.get(response.id);
  if (pending) {
    pendingRequests.delete(response.id);
    pending.resolve({
      jsonrpc: '2.0',
      ...response,
    });
  }
}

/**
 * Send response to Claude Code via stdout
 */
function sendResponse(response) {
  if (response) {
    console.log(JSON.stringify(response));
  }
}

/**
 * Log to stderr (doesn't interfere with MCP protocol on stdout)
 */
function log(message) {
  process.stderr.write(`[mcp-web-bridge] ${message}\n`);
}

// ─────────────────────────────────────────────────────────────────────────────
// Graceful Shutdown
// ─────────────────────────────────────────────────────────────────────────────

process.on('SIGINT', () => {
  log('Shutting down...');
  wss.close();
  process.exit(0);
});

process.on('SIGTERM', () => {
  log('Shutting down...');
  wss.close();
  process.exit(0);
});
