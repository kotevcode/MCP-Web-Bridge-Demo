/**
 * Store - Simple state management for the demo shop
 */

const PRODUCTS = [
  {
    id: 'prod-001',
    name: 'Wireless Headphones',
    category: 'Electronics',
    description: 'Premium noise-canceling wireless headphones with 30hr battery',
    price: 199.99,
    emoji: '🎧',
    inStock: true,
  },
  {
    id: 'prod-002',
    name: 'Mechanical Keyboard',
    category: 'Electronics',
    description: 'RGB backlit mechanical keyboard with Cherry MX switches',
    price: 149.99,
    emoji: '⌨️',
    inStock: true,
  },
  {
    id: 'prod-003',
    name: 'Coffee Maker',
    category: 'Home',
    description: 'Programmable 12-cup coffee maker with thermal carafe',
    price: 89.99,
    emoji: '☕',
    inStock: true,
  },
  {
    id: 'prod-004',
    name: 'Running Shoes',
    category: 'Sports',
    description: 'Lightweight running shoes with responsive cushioning',
    price: 129.99,
    emoji: '👟',
    inStock: true,
  },
  {
    id: 'prod-005',
    name: 'Desk Lamp',
    category: 'Home',
    description: 'LED desk lamp with adjustable brightness and color temperature',
    price: 49.99,
    emoji: '💡',
    inStock: true,
  },
  {
    id: 'prod-006',
    name: 'Backpack',
    category: 'Accessories',
    description: 'Water-resistant laptop backpack with USB charging port',
    price: 79.99,
    emoji: '🎒',
    inStock: true,
  },
  {
    id: 'prod-007',
    name: 'Smart Watch',
    category: 'Electronics',
    description: 'Fitness tracker with heart rate monitor and GPS',
    price: 249.99,
    emoji: '⌚',
    inStock: true,
  },
  {
    id: 'prod-008',
    name: 'Yoga Mat',
    category: 'Sports',
    description: 'Non-slip yoga mat with alignment guides',
    price: 39.99,
    emoji: '🧘',
    inStock: true,
  },
  {
    id: 'prod-009',
    name: 'Bluetooth Speaker',
    category: 'Electronics',
    description: 'Portable waterproof speaker with 360° sound',
    price: 99.99,
    emoji: '🔊',
    inStock: false,
  },
  {
    id: 'prod-010',
    name: 'Plant Pot Set',
    category: 'Home',
    description: 'Set of 3 ceramic plant pots with drainage holes',
    price: 34.99,
    emoji: '🪴',
    inStock: true,
  },
  {
    id: 'prod-011',
    name: 'Sunglasses',
    category: 'Accessories',
    description: 'Polarized sunglasses with UV400 protection',
    price: 59.99,
    emoji: '🕶️',
    inStock: true,
  },
  {
    id: 'prod-012',
    name: 'Water Bottle',
    category: 'Sports',
    description: 'Insulated stainless steel water bottle - 32oz',
    price: 29.99,
    emoji: '🥤',
    inStock: true,
  },
];

class Store {
  constructor() {
    this.products = [...PRODUCTS];
    this.cart = this.loadCart();
    this.searchQuery = '';
    this.listeners = [];
  }

  // Cart persistence
  loadCart() {
    try {
      const saved = localStorage.getItem('demo-shop-cart');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  }

  saveCart() {
    localStorage.setItem('demo-shop-cart', JSON.stringify(this.cart));
  }

  // Subscribe to changes
  subscribe(listener) {
    this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter(l => l !== listener);
    };
  }

  notify() {
    this.listeners.forEach(listener => listener(this.getState()));
  }

  getState() {
    return {
      products: this.getFilteredProducts(),
      cart: this.cart,
      cartTotal: this.getCartTotal(),
      cartCount: this.getCartCount(),
      searchQuery: this.searchQuery,
    };
  }

  // Products
  getFilteredProducts() {
    if (!this.searchQuery) return this.products;
    const query = this.searchQuery.toLowerCase();
    return this.products.filter(p =>
      p.name.toLowerCase().includes(query) ||
      p.category.toLowerCase().includes(query) ||
      p.description.toLowerCase().includes(query)
    );
  }

  getProduct(productId) {
    return this.products.find(p => p.id === productId);
  }

  searchProducts(query) {
    this.searchQuery = query;
    this.notify();
    return this.getFilteredProducts();
  }

  // Cart operations
  addToCart(productId, quantity = 1) {
    const product = this.getProduct(productId);
    if (!product) return { success: false, error: 'Product not found' };
    if (!product.inStock) return { success: false, error: 'Product out of stock' };

    const existingItem = this.cart.find(item => item.productId === productId);
    if (existingItem) {
      existingItem.quantity += quantity;
    } else {
      this.cart.push({ productId, quantity });
    }

    this.saveCart();
    this.notify();
    return {
      success: true,
      data: {
        product: product.name,
        quantity: existingItem ? existingItem.quantity : quantity,
        cartTotal: this.getCartTotal(),
      },
    };
  }

  removeFromCart(productId) {
    const index = this.cart.findIndex(item => item.productId === productId);
    if (index === -1) return { success: false, error: 'Item not in cart' };

    const product = this.getProduct(productId);
    this.cart.splice(index, 1);
    this.saveCart();
    this.notify();

    return {
      success: true,
      data: {
        removed: product?.name,
        cartTotal: this.getCartTotal(),
      },
    };
  }

  updateCartQuantity(productId, quantity) {
    const item = this.cart.find(item => item.productId === productId);
    if (!item) return { success: false, error: 'Item not in cart' };

    if (quantity <= 0) {
      return this.removeFromCart(productId);
    }

    item.quantity = quantity;
    this.saveCart();
    this.notify();

    const product = this.getProduct(productId);
    return {
      success: true,
      data: {
        product: product?.name,
        quantity,
        itemTotal: (product?.price || 0) * quantity,
      },
    };
  }

  clearCart() {
    const itemCount = this.cart.length;
    this.cart = [];
    this.saveCart();
    this.notify();

    return {
      success: true,
      data: { clearedItems: itemCount },
    };
  }

  getCartItems() {
    return this.cart.map(item => {
      const product = this.getProduct(item.productId);
      return {
        productId: item.productId,
        name: product?.name,
        price: product?.price,
        quantity: item.quantity,
        total: (product?.price || 0) * item.quantity,
        emoji: product?.emoji,
      };
    });
  }

  getCartTotal() {
    return this.cart.reduce((total, item) => {
      const product = this.getProduct(item.productId);
      return total + (product?.price || 0) * item.quantity;
    }, 0);
  }

  getCartCount() {
    return this.cart.reduce((count, item) => count + item.quantity, 0);
  }

  // Checkout (simulated)
  checkout() {
    if (this.cart.length === 0) {
      return { success: false, error: 'Cart is empty' };
    }

    const order = {
      orderId: 'ORD-' + Date.now(),
      items: this.getCartItems(),
      total: this.getCartTotal(),
      date: new Date().toISOString(),
    };

    this.cart = [];
    this.saveCart();
    this.notify();

    return {
      success: true,
      data: order,
    };
  }
}

// Global store instance
window.store = new Store();
