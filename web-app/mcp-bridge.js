/**
 * MCP Bridge - Exposes shop operations to the browser extension via MCP protocol
 *
 * This bridge allows Claude Code (or any MCP client) to control the shop
 * through the browser extension.
 */

(function() {
  'use strict';

  /**
   * Tool definitions in MCP format
   */
  const TOOLS = [
    {
      name: 'listProducts',
      description: 'List all products in the shop, optionally filtered by search query',
      inputSchema: {
        type: 'object',
        properties: {
          query: {
            type: 'string',
            description: 'Optional search query to filter products by name, category, or description',
          },
          category: {
            type: 'string',
            description: 'Optional category filter (Electronics, Home, Sports, Accessories)',
          },
        },
      },
    },
    {
      name: 'getProduct',
      description: 'Get detailed information about a specific product',
      inputSchema: {
        type: 'object',
        properties: {
          productId: {
            type: 'string',
            description: 'The product ID (e.g., "prod-001")',
          },
        },
        required: ['productId'],
      },
    },
    {
      name: 'searchProducts',
      description: 'Search products and update the displayed results in the UI',
      inputSchema: {
        type: 'object',
        properties: {
          query: {
            type: 'string',
            description: 'Search query to find products',
          },
        },
        required: ['query'],
      },
    },
    {
      name: 'addToCart',
      description: 'Add a product to the shopping cart',
      inputSchema: {
        type: 'object',
        properties: {
          productId: {
            type: 'string',
            description: 'The product ID to add',
          },
          quantity: {
            type: 'number',
            description: 'Quantity to add (default: 1)',
          },
        },
        required: ['productId'],
      },
    },
    {
      name: 'removeFromCart',
      description: 'Remove a product from the shopping cart',
      inputSchema: {
        type: 'object',
        properties: {
          productId: {
            type: 'string',
            description: 'The product ID to remove',
          },
        },
        required: ['productId'],
      },
    },
    {
      name: 'updateCartQuantity',
      description: 'Update the quantity of a product in the cart',
      inputSchema: {
        type: 'object',
        properties: {
          productId: {
            type: 'string',
            description: 'The product ID to update',
          },
          quantity: {
            type: 'number',
            description: 'New quantity (0 to remove)',
          },
        },
        required: ['productId', 'quantity'],
      },
    },
    {
      name: 'getCart',
      description: 'Get the current shopping cart contents and total',
      inputSchema: {
        type: 'object',
        properties: {},
      },
    },
    {
      name: 'clearCart',
      description: 'Remove all items from the shopping cart',
      inputSchema: {
        type: 'object',
        properties: {},
      },
    },
    {
      name: 'checkout',
      description: 'Complete the purchase and place an order',
      inputSchema: {
        type: 'object',
        properties: {},
      },
    },
  ];

  /**
   * Execute a tool call
   */
  async function executeTool(toolName, args = {}) {
    const store = window.store;
    if (!store) {
      return { success: false, error: 'Store not initialized' };
    }

    switch (toolName) {
      case 'listProducts': {
        let products = store.products;

        if (args.query) {
          const query = args.query.toLowerCase();
          products = products.filter(p =>
            p.name.toLowerCase().includes(query) ||
            p.category.toLowerCase().includes(query) ||
            p.description.toLowerCase().includes(query)
          );
        }

        if (args.category) {
          products = products.filter(p =>
            p.category.toLowerCase() === args.category.toLowerCase()
          );
        }

        return {
          success: true,
          data: {
            products: products.map(p => ({
              id: p.id,
              name: p.name,
              category: p.category,
              price: p.price,
              inStock: p.inStock,
              description: p.description,
            })),
            totalCount: products.length,
          },
        };
      }

      case 'getProduct': {
        const product = store.getProduct(args.productId);
        if (!product) {
          return { success: false, error: `Product not found: ${args.productId}` };
        }
        return {
          success: true,
          data: product,
        };
      }

      case 'searchProducts': {
        const results = store.searchProducts(args.query);
        return {
          success: true,
          data: {
            query: args.query,
            results: results.map(p => ({
              id: p.id,
              name: p.name,
              category: p.category,
              price: p.price,
            })),
            count: results.length,
          },
        };
      }

      case 'addToCart': {
        return store.addToCart(args.productId, args.quantity || 1);
      }

      case 'removeFromCart': {
        return store.removeFromCart(args.productId);
      }

      case 'updateCartQuantity': {
        return store.updateCartQuantity(args.productId, args.quantity);
      }

      case 'getCart': {
        return {
          success: true,
          data: {
            items: store.getCartItems(),
            itemCount: store.getCartCount(),
            total: store.getCartTotal(),
          },
        };
      }

      case 'clearCart': {
        return store.clearCart();
      }

      case 'checkout': {
        return store.checkout();
      }

      default:
        return { success: false, error: `Unknown tool: ${toolName}` };
    }
  }

  /**
   * Handle MCP protocol requests
   */
  async function handleMCPRequest(request) {
    const { id, method, params } = request;

    try {
      switch (method) {
        case 'initialize':
          return {
            id,
            result: {
              protocolVersion: '2024-11-05',
              capabilities: { tools: {} },
              serverInfo: {
                name: 'demo-shop',
                version: '1.0.0',
              },
            },
          };

        case 'tools/list':
          return {
            id,
            result: { tools: TOOLS },
          };

        case 'tools/call': {
          const toolName = params?.name;
          const args = params?.arguments || {};

          if (!toolName) {
            return {
              id,
              error: { code: -32602, message: 'Missing tool name' },
            };
          }

          const result = await executeTool(toolName, args);

          return {
            id,
            result: {
              content: [
                {
                  type: 'text',
                  text: JSON.stringify(result, null, 2),
                },
              ],
              isError: !result.success,
            },
          };
        }

        default:
          return {
            id,
            error: { code: -32601, message: `Unknown method: ${method}` },
          };
      }
    } catch (error) {
      return {
        id,
        error: {
          code: -32603,
          message: error.message || 'Internal error',
        },
      };
    }
  }

  /**
   * Update the status indicator in the UI
   */
  function updateStatus(status, text) {
    const indicator = document.getElementById('bridge-status');
    if (indicator) {
      indicator.className = `status-indicator ${status}`;
      indicator.querySelector('.text').textContent = text;
    }
  }

  /**
   * Initialize the MCP bridge
   */
  function init() {
    // Expose the MCP handler on window for the extension
    window.__MCP_BRIDGE__ = {
      handleRequest: handleMCPRequest,
      getTools: () => TOOLS,
      isReady: true,
    };

    // Dispatch event to notify extension
    window.dispatchEvent(new CustomEvent('mcp-bridge-ready'));

    updateStatus('connected', 'Bridge ready - waiting for extension');

    console.log('[MCP Bridge] Initialized with', TOOLS.length, 'tools');
  }

  // Initialize when DOM is ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
