/**
 * MCP Web Bridge - Background Service Worker
 *
 * Minimal service worker - main logic is in content script
 */

console.log('[MCP Web Bridge] Extension loaded');

// Keep service worker alive
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'PING') {
    sendResponse({ type: 'PONG' });
  }
  return false;
});
