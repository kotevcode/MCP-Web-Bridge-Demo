/**
 * App - UI rendering and event handling
 */

class App {
  constructor(store) {
    this.store = store;
    this.showingCart = false;

    this.bindElements();
    this.bindEvents();
    this.store.subscribe(() => this.render());
    this.render();
  }

  bindElements() {
    this.productsGrid = document.getElementById('products-grid');
    this.cartSection = document.getElementById('cart-section');
    this.productsSection = document.getElementById('products-section');
    this.cartItems = document.getElementById('cart-items');
    this.cartCount = document.getElementById('cart-count');
    this.cartTotal = document.getElementById('cart-total');
    this.searchInput = document.getElementById('search-input');
    this.searchBtn = document.getElementById('search-btn');
    this.viewCartBtn = document.getElementById('view-cart-btn');
    this.clearCartBtn = document.getElementById('clear-cart-btn');
    this.checkoutBtn = document.getElementById('checkout-btn');
  }

  bindEvents() {
    this.searchBtn.addEventListener('click', () => this.handleSearch());
    this.searchInput.addEventListener('keypress', (e) => {
      if (e.key === 'Enter') this.handleSearch();
    });
    this.searchInput.addEventListener('input', (e) => {
      if (e.target.value === '') {
        this.store.searchProducts('');
      }
    });
    this.viewCartBtn.addEventListener('click', () => this.toggleCart());
    this.clearCartBtn.addEventListener('click', () => this.handleClearCart());
    this.checkoutBtn.addEventListener('click', () => this.handleCheckout());

    // Delegate click events for product cards
    this.productsGrid.addEventListener('click', (e) => {
      const btn = e.target.closest('.add-to-cart-btn');
      if (btn) {
        this.handleAddToCart(btn.dataset.productId);
      }
    });

    // Delegate click events for cart items
    this.cartItems.addEventListener('click', (e) => {
      const productId = e.target.closest('[data-product-id]')?.dataset.productId;
      if (!productId) return;

      if (e.target.closest('.cart-item-remove')) {
        this.handleRemoveFromCart(productId);
      } else if (e.target.closest('.qty-increase')) {
        this.handleQuantityChange(productId, 1);
      } else if (e.target.closest('.qty-decrease')) {
        this.handleQuantityChange(productId, -1);
      }
    });
  }

  handleSearch() {
    const query = this.searchInput.value.trim();
    const results = this.store.searchProducts(query);
    this.showNotification(`Found ${results.length} product${results.length !== 1 ? 's' : ''}`);
  }

  handleAddToCart(productId) {
    const result = this.store.addToCart(productId);
    if (result.success) {
      this.showNotification(`Added ${result.data.product} to cart`, 'success');
    } else {
      this.showNotification(result.error, 'error');
    }
  }

  handleRemoveFromCart(productId) {
    const result = this.store.removeFromCart(productId);
    if (result.success) {
      this.showNotification(`Removed ${result.data.removed} from cart`);
    }
  }

  handleQuantityChange(productId, delta) {
    const item = this.store.cart.find(i => i.productId === productId);
    if (item) {
      this.store.updateCartQuantity(productId, item.quantity + delta);
    }
  }

  handleClearCart() {
    const result = this.store.clearCart();
    if (result.success) {
      this.showNotification('Cart cleared');
    }
  }

  handleCheckout() {
    const result = this.store.checkout();
    if (result.success) {
      this.showNotification(`Order ${result.data.orderId} placed! Total: $${result.data.total.toFixed(2)}`, 'success');
      this.showingCart = false;
      this.render();
    } else {
      this.showNotification(result.error, 'error');
    }
  }

  toggleCart() {
    this.showingCart = !this.showingCart;
    this.render();
  }

  render() {
    const state = this.store.getState();

    // Update cart summary
    this.cartCount.textContent = state.cartCount;
    this.cartTotal.textContent = state.cartTotal.toFixed(2);
    this.viewCartBtn.textContent = this.showingCart ? 'View Products' : 'View Cart';

    // Toggle sections
    this.productsSection.classList.toggle('hidden', this.showingCart);
    this.cartSection.classList.toggle('hidden', !this.showingCart);

    // Render products or cart
    if (this.showingCart) {
      this.renderCart(state);
    } else {
      this.renderProducts(state);
    }
  }

  renderProducts(state) {
    if (state.products.length === 0) {
      this.productsGrid.innerHTML = `
        <div class="cart-empty" style="grid-column: 1 / -1;">
          <div class="cart-empty-icon">🔍</div>
          <p>No products found for "${state.searchQuery}"</p>
        </div>
      `;
      return;
    }

    this.productsGrid.innerHTML = state.products.map(product => {
      const inCart = state.cart.some(item => item.productId === product.id);
      return `
        <div class="product-card">
          <div class="product-image">${product.emoji}</div>
          <div class="product-info">
            <div class="product-category">${product.category}</div>
            <h3 class="product-name">${product.name}</h3>
            <p class="product-description">${product.description}</p>
            <div class="product-footer">
              <span class="product-price">$${product.price.toFixed(2)}</span>
              <button
                class="add-to-cart-btn ${inCart ? 'in-cart' : ''}"
                data-product-id="${product.id}"
                ${!product.inStock ? 'disabled' : ''}
              >
                ${!product.inStock ? 'Out of Stock' : inCart ? '✓ In Cart' : 'Add to Cart'}
              </button>
            </div>
          </div>
        </div>
      `;
    }).join('');
  }

  renderCart(state) {
    const items = this.store.getCartItems();

    if (items.length === 0) {
      this.cartItems.innerHTML = `
        <div class="cart-empty">
          <div class="cart-empty-icon">🛒</div>
          <p>Your cart is empty</p>
        </div>
      `;
      return;
    }

    this.cartItems.innerHTML = items.map(item => `
      <div class="cart-item" data-product-id="${item.productId}">
        <div class="cart-item-emoji">${item.emoji}</div>
        <div class="cart-item-info">
          <div class="cart-item-name">${item.name}</div>
          <div class="cart-item-price">$${item.price.toFixed(2)} each</div>
        </div>
        <div class="cart-item-quantity">
          <button class="qty-decrease">−</button>
          <span>${item.quantity}</span>
          <button class="qty-increase">+</button>
        </div>
        <div class="cart-item-total">$${item.total.toFixed(2)}</div>
        <button class="cart-item-remove">🗑️</button>
      </div>
    `).join('');
  }

  showNotification(message, type = '') {
    const notification = document.createElement('div');
    notification.className = `notification ${type}`;
    notification.textContent = message;
    document.body.appendChild(notification);

    setTimeout(() => {
      notification.remove();
    }, 3000);
  }
}

// Initialize app when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
  window.app = new App(window.store);
});
