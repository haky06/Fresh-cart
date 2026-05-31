// FreshCart Core Application Logic

// Global Application State
let cart = JSON.parse(localStorage.getItem('freshcart_cart')) || [];
let currentView = 'home'; // 'home' | 'products' | 'cart' | 'checkout' | 'confirmation'
let selectedProductId = null;
let activeOrder = null; // Stores receipt after order is placed

// Filter & Sort State
let filters = {
  category: 'All',
  price: 800,
  search: '',
  sort: 'default'
};

// Available Promo Codes
const PROMO_CODES = {
  'FRESH50': { code: 'FRESH50', discount: 50, minOrder: 300, desc: '₹50 off on orders above ₹300' },
  'FRESH100': { code: 'FRESH100', discount: 100, minOrder: 600, desc: '₹100 off on orders above ₹600' },
  'FRESHFREE': { code: 'FRESHFREE', discount: 'free_delivery', minOrder: 0, desc: 'Free Delivery' }
};
let appliedPromo = null;

// Mock Delivery Slots
const DELIVERY_SLOTS = [
  { day: 'Today (Same Day)', time: '1:00 PM - 4:00 PM', id: 'today-afternoon' },
  { day: 'Today (Same Day)', time: '6:00 PM - 9:00 PM', id: 'today-evening' },
  { day: 'Tomorrow (Next Day)', time: '9:00 AM - 12:00 PM', id: 'tomorrow-morning' },
  { day: 'Tomorrow (Next Day)', time: '2:00 PM - 5:00 PM', id: 'tomorrow-afternoon' }
];
let selectedSlotIndex = 0;

// Initialize Application
document.addEventListener('DOMContentLoaded', () => {
  initApp();
});

function initApp() {
  // Set up sticky header search autocomplete
  setupSearchAutocomplete();
  
  // Set up global navigation listeners
  setupNavigation();
  
  // Update header cart count badge
  updateCartBadge();
  
  // Load initial view
  navigateTo('home');
  
  // Close modal when clicking backdrop
  const modalOverlay = document.getElementById('product-modal');
  modalOverlay.addEventListener('click', (e) => {
    if (e.target === modalOverlay) {
      closeProductModal();
    }
  });

  // Load Lucide Icons
  if (window.lucide) {
    window.lucide.createIcons();
  }
}

// Navigation Router
function navigateTo(view, categoryParam = 'All') {
  currentView = view;
  window.scrollTo({ top: 0, behavior: 'smooth' });
  
  if (view === 'products') {
    filters.category = categoryParam;
    filters.search = '';
    const searchInput = document.getElementById('header-search-input');
    if (searchInput) searchInput.value = '';
  }
  
  renderView();
  
  // Highlight active category quick-links in sub-header
  updateCategoryNavHighlights(categoryParam);
}

function setupNavigation() {
  // Bind category quick links in header
  const categoryLinks = document.querySelectorAll('.nav-category-link');
  categoryLinks.forEach(link => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      const category = link.getAttribute('data-category');
      navigateTo('products', category);
    });
  });

  // Bind logo click
  const logo = document.querySelector('.logo-link');
  if (logo) {
    logo.addEventListener('click', (e) => {
      e.preventDefault();
      navigateTo('home');
    });
  }

  // Bind Header Cart Button
  const cartBtn = document.getElementById('header-cart-btn');
  if (cartBtn) {
    cartBtn.addEventListener('click', (e) => {
      e.preventDefault();
      navigateTo('cart');
    });
  }
}

function updateCategoryNavHighlights(category) {
  const categoryLinks = document.querySelectorAll('.nav-category-link');
  categoryLinks.forEach(link => {
    const linkCategory = link.getAttribute('data-category');
    if (currentView === 'products' && linkCategory === category) {
      link.classList.add('active');
    } else {
      link.classList.remove('active');
    }
  });
}

// Search Autocomplete System
function setupSearchAutocomplete() {
  const searchInput = document.getElementById('header-search-input');
  const dropdown = document.getElementById('search-dropdown');
  
  if (!searchInput || !dropdown) return;
  
  searchInput.addEventListener('input', (e) => {
    const query = e.target.value.trim().toLowerCase();
    
    if (query.length < 2) {
      dropdown.style.display = 'none';
      return;
    }
    
    // Filter matching products
    const matches = products.filter(p => 
      p.name.toLowerCase().includes(query) || 
      p.category.toLowerCase().includes(query) ||
      p.brand.toLowerCase().includes(query)
    ).slice(0, 5); // Limit to 5 suggestions
    
    if (matches.length === 0) {
      dropdown.innerHTML = `
        <div class="autocomplete-item" style="cursor: default; color: var(--text-muted); font-size: 14px; font-weight: 500;">
          <i data-lucide="help-circle" style="width: 18px;"></i>
          No items found for "${e.target.value}"
        </div>
      `;
      if (window.lucide) window.lucide.createIcons();
    } else {
      dropdown.innerHTML = matches.map(p => `
        <div class="autocomplete-item" data-id="${p.id}">
          <img src="${p.image}" class="autocomplete-img" alt="${p.name}">
          <div class="autocomplete-info">
            <span class="autocomplete-name">${p.name}</span>
            <span class="autocomplete-category">${p.category} • ₹${p.price}</span>
          </div>
        </div>
      `).join('');
      
      // Bind click triggers
      const items = dropdown.querySelectorAll('.autocomplete-item');
      items.forEach(item => {
        item.addEventListener('click', () => {
          const id = parseInt(item.getAttribute('data-id'));
          dropdown.style.display = 'none';
          searchInput.value = '';
          openProductModal(id);
        });
      });
    }
    
    dropdown.style.display = 'block';
  });
  
  // Close dropdown on click outside
  document.addEventListener('click', (e) => {
    if (!searchInput.contains(e.target) && !dropdown.contains(e.target)) {
      dropdown.style.display = 'none';
    }
  });

  // Handle Search Submission
  const searchForm = searchInput.closest('form') || searchInput;
  searchForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const query = searchInput.value.trim();
    if (query) {
      filters.search = query;
      filters.category = 'All';
      dropdown.style.display = 'none';
      navigateTo('products', 'All');
      applyFiltersAndSearch();
    }
  });
}

function applyFiltersAndSearch() {
  const titleEl = document.getElementById('listing-title');
  if (titleEl) {
    if (filters.search) {
      titleEl.textContent = `Search Results for "${filters.search}"`;
    } else {
      titleEl.textContent = filters.category === 'All' ? 'All Fresh Groceries' : filters.category;
    }
  }
}

// Router Renderer
function renderView() {
  const container = document.getElementById('app-view');
  if (!container) return;
  
  // Wipe and rebuild view contents
  container.innerHTML = '';
  
  switch(currentView) {
    case 'home':
      renderHome(container);
      break;
    case 'products':
      renderProductsListing(container);
      break;
    case 'cart':
      renderCart(container);
      break;
    case 'checkout':
      renderCheckout(container);
      break;
    case 'confirmation':
      renderConfirmation(container);
      break;
    default:
      renderHome(container);
  }
  
  // Always trigger Lucide loading on new content
  if (window.lucide) {
    window.lucide.createIcons();
  }
}

// RENDER: HOMEPAGE
function renderHome(container) {
  // Hero Banner Section
  const hero = document.createElement('section');
  hero.className = 'hero-banner';
  hero.innerHTML = `
    <div class="hero-content">
      <span class="hero-tag">🌟 Fresh & Healthy Every Day</span>
      <h1 class="hero-title">Your Friendly Neighborhood Grocery Store, Online.</h1>
      <p class="hero-subtitle">Get fresh organic fruits, vegetables, creamy dairy products, warm bakery items, and tender cuts delivered straight to your door within hours.</p>
      <button class="hero-btn" onclick="navigateTo('products')">
        Shop Fresh Now
        <i data-lucide="arrow-right" style="width: 20px;"></i>
      </button>
    </div>
    <div class="hero-image-container">
      <img src="file:///C:/Users/Mubaxx/.gemini/antigravity/brain/8f7ab30e-fd6f-4f1e-8a95-d8a7abe9ba80/freshcart_hero_1780203266132.png" class="hero-img" alt="Fresh Produce Box" onerror="this.src='https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=600&q=80'">
    </div>
  `;
  container.appendChild(hero);

  // Trust Badges Section
  const badges = document.createElement('section');
  badges.className = 'trust-badges-bar';
  badges.innerHTML = `
    <div class="badge-item">
      <div class="badge-icon-box"><i data-lucide="truck" style="width: 26px; height: 26px;"></i></div>
      <div class="badge-text-box">
        <h3>Free Swift Delivery</h3>
        <p>Free standard shipping on orders above ₹500. Quick slots.</p>
      </div>
    </div>
    <div class="badge-item">
      <div class="badge-icon-box"><i data-lucide="shield-check" style="width: 26px; height: 26px;"></i></div>
      <div class="badge-text-box">
        <h3>Freshness Guarantee</h3>
        <p>Direct from local fields to your table. 100% organic and fresh.</p>
      </div>
    </div>
    <div class="badge-item">
      <div class="badge-icon-box"><i data-lucide="refresh-cw" style="width: 26px; height: 26px;"></i></div>
      <div class="badge-text-box">
        <h3>Hassle-Free Returns</h3>
        <p>Not satisfied with quality? Instant replacement or refund.</p>
      </div>
    </div>
  `;
  container.appendChild(badges);

  // Featured Categories Grid Section
  const categoriesSection = document.createElement('section');
  categoriesSection.innerHTML = `
    <div class="section-header">
      <h2 class="section-title">Shop by Categories</h2>
    </div>
    <div class="featured-categories-grid">
      <div class="category-card" data-category="Fruits & Vegetables">
        <div class="category-icon-wrapper"><i data-lucide="apple" style="width: 28px; height: 28px;"></i></div>
        <span class="category-name">Fruits & Veggies</span>
      </div>
      <div class="category-card" data-category="Dairy & Eggs">
        <div class="category-icon-wrapper"><i data-lucide="milk" style="width: 28px; height: 28px;"></i></div>
        <span class="category-name">Dairy & Eggs</span>
      </div>
      <div class="category-card" data-category="Bakery & Bread">
        <div class="category-icon-wrapper"><i data-lucide="sandwich" style="width: 28px; height: 28px;"></i></div>
        <span class="category-name">Bakery & Bread</span>
      </div>
      <div class="category-card" data-category="Beverages">
        <div class="category-icon-wrapper"><i data-lucide="cup-soda" style="width: 28px; height: 28px;"></i></div>
        <span class="category-name">Beverages</span>
      </div>
      <div class="category-card" data-category="Snacks & Sweets">
        <div class="category-icon-wrapper"><i data-lucide="cookie" style="width: 28px; height: 28px;"></i></div>
        <span class="category-name">Snacks & Sweets</span>
      </div>
      <div class="category-card" data-category="Meat & Seafood">
        <div class="category-icon-wrapper"><i data-lucide="fish" style="width: 28px; height: 28px;"></i></div>
        <span class="category-name">Meat & Seafood</span>
      </div>
    </div>
  `;
  container.appendChild(categoriesSection);
  
  // Bind category cards
  const cards = categoriesSection.querySelectorAll('.category-card');
  cards.forEach(card => {
    card.addEventListener('click', () => {
      const cat = card.getAttribute('data-category');
      navigateTo('products', cat);
    });
  });

  // Featured Products Row
  const featuredRow = document.createElement('section');
  featuredRow.className = 'featured-products-section';
  featuredRow.innerHTML = `
    <div class="section-header">
      <h2 class="section-title">Fresh Arrivals</h2>
      <button class="hero-btn" style="padding: 6px 16px; font-size: 13px;" onclick="navigateTo('products')">View All</button>
    </div>
    <div class="products-grid" id="home-featured-grid"></div>
  `;
  container.appendChild(featuredRow);
  
  // Load 8 popular items in-stock items
  const featuredGrid = document.getElementById('home-featured-grid');
  const featuredList = products.filter(p => p.inStock && p.rating >= 4.8).slice(0, 8);
  renderProductCards(featuredList, featuredGrid);
}

// RENDER: PRODUCT LISTING PAGE (With dynamic filter sidebar)
function renderProductsListing(container) {
  const listingWrapper = document.createElement('div');
  listingWrapper.className = 'listing-layout';
  
  // Filter Sidebar Element
  const sidebar = document.createElement('aside');
  sidebar.className = 'filters-sidebar';
  
  // Gather brands for options dynamically
  const uniqueBrands = [...new Set(products.map(p => p.brand))];
  
  sidebar.innerHTML = `
    <div class="filter-group">
      <h3 class="filter-group-title">Browse Categories</h3>
      <div class="filter-option" style="font-weight:700;" onclick="updateCategoryFilter('All')">
        <span>All Products</span>
        <input type="radio" name="category-filter" ${filters.category === 'All' ? 'checked' : ''}>
      </div>
      <div class="filter-option" onclick="updateCategoryFilter('Fruits & Vegetables')">
        <span>Fruits & Vegetables</span>
        <input type="radio" name="category-filter" ${filters.category === 'Fruits & Vegetables' ? 'checked' : ''}>
      </div>
      <div class="filter-option" onclick="updateCategoryFilter('Dairy & Eggs')">
        <span>Dairy & Eggs</span>
        <input type="radio" name="category-filter" ${filters.category === 'Dairy & Eggs' ? 'checked' : ''}>
      </div>
      <div class="filter-option" onclick="updateCategoryFilter('Bakery & Bread')">
        <span>Bakery & Bread</span>
        <input type="radio" name="category-filter" ${filters.category === 'Bakery & Bread' ? 'checked' : ''}>
      </div>
      <div class="filter-option" onclick="updateCategoryFilter('Beverages')">
        <span>Beverages</span>
        <input type="radio" name="category-filter" ${filters.category === 'Beverages' ? 'checked' : ''}>
      </div>
      <div class="filter-option" onclick="updateCategoryFilter('Snacks & Sweets')">
        <span>Snacks & Sweets</span>
        <input type="radio" name="category-filter" ${filters.category === 'Snacks & Sweets' ? 'checked' : ''}>
      </div>
      <div class="filter-option" onclick="updateCategoryFilter('Meat & Seafood')">
        <span>Meat & Seafood</span>
        <input type="radio" name="category-filter" ${filters.category === 'Meat & Seafood' ? 'checked' : ''}>
      </div>
    </div>
    
    <div class="filter-group">
      <h3 class="filter-group-title">Price Range</h3>
      <div class="price-slider-wrapper">
        <div class="price-slider-labels">
          <span>₹0</span>
          <span id="slider-price-max">Max: ₹${filters.price}</span>
        </div>
        <input type="range" class="price-range-slider" min="30" max="800" step="10" value="${filters.price}" id="price-slider">
      </div>
    </div>
    
    <div class="filter-group">
      <h3 class="filter-group-title">Availability</h3>
      <div class="filter-option" id="instock-checkbox-wrapper">
        <span>In Stock Only</span>
        <input type="checkbox" id="instock-only-checkbox">
      </div>
    </div>
  `;
  listingWrapper.appendChild(sidebar);

  // Main Listings Container
  const displaySection = document.createElement('section');
  displaySection.className = 'products-display';
  displaySection.innerHTML = `
    <div class="listing-controls">
      <div>
        <h2 id="listing-title" style="font-size: 28px; margin-bottom: 4px;">All Fresh Groceries</h2>
        <span class="products-count" id="products-count-label">Showing 0 products</span>
      </div>
      <select class="sort-dropdown" id="sort-dropdown-select">
        <option value="default" ${filters.sort === 'default' ? 'selected' : ''}>Sort By: Featured</option>
        <option value="price-low" ${filters.sort === 'price-low' ? 'selected' : ''}>Price: Low to High</option>
        <option value="price-high" ${filters.sort === 'price-high' ? 'selected' : ''}>Price: High to Low</option>
        <option value="rating" ${filters.sort === 'rating' ? 'selected' : ''}>Customer Rating</option>
      </select>
    </div>
    <div class="products-grid" id="listing-grid"></div>
  `;
  listingWrapper.appendChild(displaySection);
  container.appendChild(listingWrapper);

  // Bind Sidebar Events
  const slider = document.getElementById('price-slider');
  const sliderLabel = document.getElementById('slider-price-max');
  if (slider && sliderLabel) {
    slider.addEventListener('input', (e) => {
      filters.price = parseInt(e.target.value);
      sliderLabel.textContent = `Max: ₹${filters.price}`;
      triggerFilterUpdate();
    });
  }

  const stockCheck = document.getElementById('instock-only-checkbox');
  const stockWrapper = document.getElementById('instock-checkbox-wrapper');
  if (stockCheck && stockWrapper) {
    stockWrapper.addEventListener('click', (e) => {
      if (e.target !== stockCheck) {
        stockCheck.checked = !stockCheck.checked;
      }
      triggerFilterUpdate();
    });
    stockCheck.addEventListener('change', () => {
      triggerFilterUpdate();
    });
  }

  const sortSelect = document.getElementById('sort-dropdown-select');
  if (sortSelect) {
    sortSelect.addEventListener('change', (e) => {
      filters.sort = e.target.value;
      triggerFilterUpdate();
    });
  }

  // Initial Filter Apply
  triggerFilterUpdate();
}

function updateCategoryFilter(cat) {
  filters.category = cat;
  filters.search = '';
  const searchInput = document.getElementById('header-search-input');
  if (searchInput) searchInput.value = '';
  
  // Re-sync checks
  const radios = document.getElementsByName('category-filter');
  radios.forEach(radio => {
    const parent = radio.closest('.filter-option');
    if (parent && parent.innerText.includes(cat === 'All' ? 'All Products' : cat)) {
      radio.checked = true;
    }
  });

  updateCategoryNavHighlights(cat);
  triggerFilterUpdate();
}

function triggerFilterUpdate() {
  const listingGrid = document.getElementById('listing-grid');
  const countLabel = document.getElementById('products-count-label');
  const titleEl = document.getElementById('listing-title');
  const stockCheck = document.getElementById('instock-only-checkbox');
  const inStockOnly = stockCheck ? stockCheck.checked : false;
  
  if (!listingGrid) return;

  // Filter Items
  let filtered = products.filter(p => {
    // Search match
    const matchesSearch = filters.search === '' || 
      p.name.toLowerCase().includes(filters.search.toLowerCase()) || 
      p.category.toLowerCase().includes(filters.search.toLowerCase());
      
    // Category match
    const matchesCategory = filters.category === 'All' || p.category === filters.category;
    
    // Price match
    const matchesPrice = p.price <= filters.price;
    
    // Stock match
    const matchesStock = !inStockOnly || p.inStock;

    return matchesSearch && matchesCategory && matchesPrice && matchesStock;
  });

  // Sort Items
  if (filters.sort === 'price-low') {
    filtered.sort((a, b) => a.price - b.price);
  } else if (filters.sort === 'price-high') {
    filtered.sort((a, b) => b.price - a.price);
  } else if (filters.sort === 'rating') {
    filtered.sort((a, b) => b.rating - a.rating);
  }

  // Render cards
  renderProductCards(filtered, listingGrid);
  
  // Update count label
  if (countLabel) {
    countLabel.textContent = `Showing ${filtered.length} of ${products.length} products`;
  }
  
  // Update header text
  if (titleEl) {
    if (filters.search) {
      titleEl.textContent = `Results for "${filters.search}"`;
    } else {
      titleEl.textContent = filters.category === 'All' ? 'All Fresh Groceries' : filters.category;
    }
  }
}

// SHARED RENDERER: Product Cards
function renderProductCards(list, targetElement) {
  if (!targetElement) return;
  
  if (list.length === 0) {
    targetElement.innerHTML = `
      <div style="grid-column: 1/-1; text-align: center; padding: 48px 24px; color: var(--text-muted);">
        <i data-lucide="search-slash" style="width: 48px; height: 48px; margin: 0 auto 16px; color: var(--text-light);"></i>
        <h3>No products found</h3>
        <p style="font-size: 14px; margin-top: 4px;">Try loosening up your filters or searching for something else!</p>
      </div>
    `;
    if (window.lucide) window.lucide.createIcons();
    return;
  }

  targetElement.innerHTML = list.map(p => `
    <div class="product-card" data-id="${p.id}">
      ${!p.inStock ? `<div class="product-badge-out">Sold Out</div>` : ''}
      <div class="product-img-wrapper" onclick="openProductModal(${p.id})">
        <img src="${p.image}" class="product-img" alt="${p.name}" loading="lazy">
      </div>
      <span class="product-category">${p.category}</span>
      <h3 class="product-name" onclick="openProductModal(${p.id})">${p.name}</h3>
      
      <div class="product-meta">
        <span class="product-rating">
          <i data-lucide="star" style="width: 14px; height: 14px; fill: var(--accent); color: var(--accent);"></i>
          ${p.rating}
        </span>
        <span>(${p.reviews} reviews)</span>
      </div>
      
      <div class="product-bottom-row">
        <div class="product-price-box">
          <span class="product-price">₹${p.price}</span>
          <span class="product-unit">per ${p.unit}</span>
        </div>
        <button class="add-to-cart-btn" onclick="handleAddToCartClick(${p.id})" ${!p.inStock ? 'disabled' : ''}>
          <i data-lucide="shopping-bag" style="width: 18px; height: 18px;"></i>
        </button>
      </div>
    </div>
  `).join('');
  
  if (window.lucide) {
    window.lucide.createIcons();
  }
}

// Add to cart click wrapper
function handleAddToCartClick(id) {
  addToCart(id, 1);
}

// RENDER: SHOPPING CART PAGE
function renderCart(container) {
  if (cart.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <i data-lucide="shopping-cart" class="empty-state-icon" style="width: 64px; height: 64px;"></i>
        <h2 style="font-size: 24px; font-weight:800; margin-bottom: 8px;">Your Shopping Cart is Empty</h2>
        <p style="color: var(--text-muted);">Looks like you haven't added anything to your cart yet.</p>
        <button class="empty-state-btn" onclick="navigateTo('products')">Continue Shopping</button>
      </div>
    `;
    if (window.lucide) window.lucide.createIcons();
    return;
  }

  const subtotal = getCartSubtotal();
  const delivery = subtotal >= 500 ? 0 : 40;
  
  // Calculate promo discount
  let discount = 0;
  if (appliedPromo) {
    if (appliedPromo.discount === 'free_delivery') {
      discount = 0; // Handled below by overriding delivery
    } else {
      if (subtotal >= appliedPromo.minOrder) {
        discount = appliedPromo.discount;
      } else {
        appliedPromo = null; // Auto invalidate
        showToast('Promo code removed - Order minimum no longer met.', 'warning');
      }
    }
  }
  
  const activeDeliveryFee = (appliedPromo && appliedPromo.discount === 'free_delivery') ? 0 : delivery;
  const total = Math.max(0, subtotal - discount + activeDeliveryFee);

  const cartWrapper = document.createElement('div');
  cartWrapper.className = 'cart-layout';
  
  // Cart Items Section
  const itemsSection = document.createElement('div');
  itemsSection.className = 'cart-items-section';
  itemsSection.innerHTML = `
    <div class="cart-items-header">
      <h2 style="font-size: 22px; font-weight:800;">Shopping Cart (${cart.reduce((s, i) => s + i.quantity, 0)} items)</h2>
    </div>
    <div class="cart-items-list">
      ${cart.map(item => `
        <div class="cart-table-row">
          <div class="cart-product-cell">
            <img src="${item.image}" class="cart-item-img" alt="${item.name}">
            <div class="cart-item-info">
              <h4>${item.name}</h4>
              <p>${item.category} • Pack: ${item.unit}</p>
            </div>
          </div>
          <div class="cart-item-price">₹${item.price}</div>
          <div>
            <div class="quantity-selector" style="transform: scale(0.9); transform-origin: left center;">
              <button class="quantity-btn" onclick="changeCartQty(${item.id}, -1)">-</button>
              <input type="text" class="quantity-input" value="${item.quantity}" readonly>
              <button class="quantity-btn" onclick="changeCartQty(${item.id}, 1)">+</button>
            </div>
          </div>
          <button class="cart-item-delete" onclick="removeFromCart(${item.id})">
            <i data-lucide="trash-2" style="width: 18px; height: 18px;"></i>
          </button>
        </div>
      `).join('')}
    </div>
  `;
  cartWrapper.appendChild(itemsSection);

  // Cart Totals and Checkout actions
  const totalsSection = document.createElement('div');
  totalsSection.className = 'summary-card';
  totalsSection.innerHTML = `
    <h3 class="summary-title">Order Summary</h3>
    
    <div class="promo-box-wrapper">
      <form class="promo-form" id="promo-code-form">
        <input type="text" class="promo-input" placeholder="Promo Code" id="promo-input-field" value="${appliedPromo ? appliedPromo.code : ''}">
        <button type="submit" class="promo-apply-btn">Apply</button>
      </form>
      
      ${appliedPromo ? `
        <div class="promo-applied-badge">
          <span>🏷️ Coupon Applied: <strong>${appliedPromo.code}</strong> (${appliedPromo.desc})</span>
          <button class="remove-promo-btn" onclick="removePromoCode()">Remove</button>
        </div>
      ` : ''}
    </div>
    
    <div class="summary-list">
      <div class="summary-row">
        <span>Items Subtotal</span>
        <span>₹${subtotal}</span>
      </div>
      ${discount > 0 ? `
        <div class="summary-row" style="color: var(--success);">
          <span>Promo Discount</span>
          <span>-₹${discount}</span>
        </div>
      ` : ''}
      <div class="summary-row">
        <span>Delivery Charges</span>
        <span>${activeDeliveryFee === 0 ? '<span style="color: var(--success); font-weight:700;">FREE</span>' : `₹${activeDeliveryFee}`}</span>
      </div>
      
      ${subtotal < 500 && activeDeliveryFee > 0 ? `
        <div class="receipt-footer-details" style="margin-top: 8px; margin-bottom: 12px; font-size: 11px;">
          Add <strong>₹${500 - subtotal}</strong> more to qualify for <strong>FREE Delivery</strong>!
        </div>
      ` : ''}
      
      <div class="summary-row total">
        <span>Estimated Total</span>
        <span>₹${total}</span>
      </div>
    </div>
    
    <button class="checkout-link-btn" onclick="navigateTo('checkout')">
      Proceed to Checkout
      <i data-lucide="credit-card" style="width: 18px;"></i>
    </button>
  `;
  cartWrapper.appendChild(totalsSection);
  container.appendChild(cartWrapper);

  // Promo form bind
  const promoForm = document.getElementById('promo-code-form');
  if (promoForm) {
    promoForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const input = document.getElementById('promo-input-field');
      if (input) applyPromoCode(input.value.trim());
    });
  }

  if (window.lucide) window.lucide.createIcons();
}

function changeCartQty(id, delta) {
  const item = cart.find(i => i.id === id);
  if (item) {
    const nextQty = item.quantity + delta;
    if (nextQty <= 0) {
      removeFromCart(id);
    } else {
      updateQuantity(id, nextQty);
    }
  }
}

// RENDER: CHECKOUT FORM
function renderCheckout(container) {
  if (cart.length === 0) {
    navigateTo('cart');
    return;
  }

  const subtotal = getCartSubtotal();
  const delivery = subtotal >= 500 ? 0 : 40;
  let discount = 0;
  if (appliedPromo) {
    if (appliedPromo.discount !== 'free_delivery') {
      discount = appliedPromo.discount;
    }
  }
  const activeDeliveryFee = (appliedPromo && appliedPromo.discount === 'free_delivery') ? 0 : delivery;
  const total = Math.max(0, subtotal - discount + activeDeliveryFee);

  const checkoutLayout = document.createElement('div');
  checkoutLayout.className = 'checkout-layout';

  // Address and Slot details forms
  const formSection = document.createElement('div');
  formSection.className = 'checkout-section';
  formSection.innerHTML = `
    <h2 class="checkout-step-title">
      <span class="checkout-step-number">1</span>
      Delivery Address Details
    </h2>
    <form id="checkout-main-form">
      <div class="form-grid">
        <div class="form-group">
          <label class="form-label">Recipient's Full Name</label>
          <input type="text" class="form-control" placeholder="E.g. Rajesh Kumar" required id="cust-name">
        </div>
        <div class="form-group">
          <label class="form-label">Active Mobile Number</label>
          <input type="tel" class="form-control" placeholder="10-digit number" pattern="[0-9]{10}" required id="cust-phone">
        </div>
        <div class="form-group full-width">
          <label class="form-label">Flat / House No. / Building Name / Street Address</label>
          <input type="text" class="form-control" placeholder="E.g. Flat 302, Green Meadows, 5th Main Road" required id="cust-address">
        </div>
        <div class="form-group">
          <label class="form-label">Locality / Landmark</label>
          <input type="text" class="form-control" placeholder="E.g. Opposite Central Park" required id="cust-landmark">
        </div>
        <div class="form-group">
          <label class="form-label">Pincode</label>
          <input type="text" class="form-control" placeholder="6-digit PIN" pattern="[0-9]{6}" required id="cust-pincode">
        </div>
      </div>
      
      <h2 class="checkout-step-title" style="margin-top: 40px;">
        <span class="checkout-step-number">2</span>
        Select Delivery Slot
      </h2>
      <div class="slot-grid" style="margin-bottom: 40px;">
        ${DELIVERY_SLOTS.map((slot, index) => `
          <div class="slot-card ${selectedSlotIndex === index ? 'selected' : ''}" data-index="${index}" onclick="selectDeliverySlot(${index})">
            <span class="slot-day">${slot.day}</span>
            <span class="slot-time">${slot.time}</span>
            <i data-lucide="check-circle-2" class="slot-check" style="width: 20px;"></i>
          </div>
        `).join('')}
      </div>

      <h2 class="checkout-step-title">
        <span class="checkout-step-number">3</span>
        Payment Option
      </h2>
      <div class="slot-card selected" style="cursor: default; margin-bottom: 40px;">
        <span class="slot-day">Cash on Delivery (COD)</span>
        <span class="slot-time">Pay in cash or via UPI when your groceries are delivered.</span>
        <i data-lucide="check-circle-2" class="slot-check" style="width: 20px; display: block;"></i>
      </div>

      <button type="submit" class="checkout-link-btn" style="padding: 16px; font-size: 16px;">
        Place Secure COD Order
        <i data-lucide="check" style="width: 20px;"></i>
      </button>
    </form>
  `;
  checkoutLayout.appendChild(formSection);

  // Cart summary sticky card
  const summaryCard = document.createElement('div');
  summaryCard.className = 'summary-card';
  summaryCard.innerHTML = `
    <h3 class="summary-title">Summary Review</h3>
    <div style="max-height: 240px; overflow-y: auto; margin-bottom: 20px; padding-right: 8px;">
      ${cart.map(item => `
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; font-size: 13px;">
          <div style="max-width: 70%;">
            <strong style="display: block;">${item.name}</strong>
            <span style="color: var(--text-muted);">${item.quantity} x ₹${item.price}</span>
          </div>
          <strong style="color: var(--primary);">₹${item.quantity * item.price}</strong>
        </div>
      `).join('')}
    </div>
    
    <div class="summary-list" style="border-top: 1px solid var(--border); padding-top: 16px;">
      <div class="summary-row">
        <span>Subtotal</span>
        <span>₹${subtotal}</span>
      </div>
      ${discount > 0 ? `
        <div class="summary-row" style="color: var(--success);">
          <span>Discount</span>
          <span>-₹${discount}</span>
        </div>
      ` : ''}
      <div class="summary-row">
        <span>Delivery Fee</span>
        <span>${activeDeliveryFee === 0 ? 'FREE' : `₹${activeDeliveryFee}`}</span>
      </div>
      <div class="summary-row total">
        <span>Final Total</span>
        <span>₹${total}</span>
      </div>
    </div>
  `;
  checkoutLayout.appendChild(summaryCard);
  container.appendChild(checkoutLayout);

  // Bind Submit COD
  const checkForm = document.getElementById('checkout-main-form');
  if (checkForm) {
    checkForm.addEventListener('submit', (e) => {
      e.preventDefault();
      handleOrderPlacement();
    });
  }

  if (window.lucide) window.lucide.createIcons();
}

function selectDeliverySlot(idx) {
  selectedSlotIndex = idx;
  const cards = document.querySelectorAll('.slot-card');
  cards.forEach((card, index) => {
    if (index === idx) {
      card.classList.add('selected');
      const check = card.querySelector('.slot-check');
      if (check) check.style.display = 'block';
    } else {
      card.classList.remove('selected');
      const check = card.querySelector('.slot-check');
      if (check) check.style.display = 'none';
    }
  });
}

function handleOrderPlacement() {
  const name = document.getElementById('cust-name').value;
  const phone = document.getElementById('cust-phone').value;
  const address = document.getElementById('cust-address').value;
  const landmark = document.getElementById('cust-landmark').value;
  const pincode = document.getElementById('cust-pincode').value;
  
  const subtotal = getCartSubtotal();
  const delivery = subtotal >= 500 ? 0 : 40;
  let discount = 0;
  if (appliedPromo) {
    if (appliedPromo.discount !== 'free_delivery') {
      discount = appliedPromo.discount;
    }
  }
  const activeDeliveryFee = (appliedPromo && appliedPromo.discount === 'free_delivery') ? 0 : delivery;
  const total = Math.max(0, subtotal - discount + activeDeliveryFee);

  const slot = DELIVERY_SLOTS[selectedSlotIndex];

  // Build activeOrder receipt
  activeOrder = {
    orderId: 'FC-' + Math.floor(100000 + Math.random() * 900000),
    timestamp: new Date().toLocaleString(),
    customer: { name, phone, address, landmark, pincode },
    items: [...cart],
    subtotal,
    discount,
    promoCode: appliedPromo ? appliedPromo.code : null,
    deliveryFee: activeDeliveryFee,
    total,
    deliverySlot: slot
  };

  // Reset cart
  cart = [];
  appliedPromo = null;
  localStorage.removeItem('freshcart_cart');
  updateCartBadge();
  
  showToast('Order Placed Successfully!', 'success');
  navigateTo('confirmation');
}

// RENDER: ORDER CONFIRMATION RECEIPT PAGE
function renderConfirmation(container) {
  if (!activeOrder) {
    navigateTo('home');
    return;
  }

  const receipt = activeOrder;

  container.innerHTML = `
    <div class="confirmation-card">
      <div class="success-icon-box">
        <i data-lucide="check" style="width: 44px; height: 44px;"></i>
      </div>
      <h1 class="confirm-title">Thank You, ${receipt.customer.name}!</h1>
      <p class="confirm-subtitle">Your organic goodness has been scheduled. We have received your cash-on-delivery order and our shopper is preparing your basket.</p>
      
      <div class="receipt-box">
        <div class="receipt-header">
          <span>ORDER ID: ${receipt.orderId}</span>
          <span>${receipt.timestamp}</span>
        </div>
        
        <div class="receipt-details-list">
          ${receipt.items.map(item => `
            <div class="receipt-item-row">
              <span>${item.name} (x${item.quantity})</span>
              <span>₹${item.quantity * item.price}</span>
            </div>
          `).join('')}
        </div>
        
        <div class="receipt-total-row">
          <span>Order Total</span>
          <span>₹${receipt.total}</span>
        </div>
        
        <div class="receipt-footer-details">
          <span>📍 Scheduled Delivery Slot:</span>
          <strong>${receipt.deliverySlot.day} • ${receipt.deliverySlot.time}</strong>
          <span style="margin-top: 8px;">🏡 Shipping Address:</span>
          ${receipt.customer.address}, Landmark: ${receipt.customer.landmark}, PIN: ${receipt.customer.pincode}
        </div>
      </div>
      
      <button class="hero-btn" onclick="navigateTo('home')">
        <i data-lucide="home" style="width: 18px;"></i>
        Return to Homepage
      </button>
    </div>
  `;

  if (window.lucide) window.lucide.createIcons();
}

// STATE HELPERS: Shopping Cart Dynamics
function updateCartBadge() {
  const badge = document.getElementById('cart-badge-count');
  if (badge) {
    const totalCount = cart.reduce((sum, item) => sum + item.quantity, 0);
    badge.textContent = totalCount;
    badge.style.display = totalCount > 0 ? 'flex' : 'none';
  }
}

function addToCart(productId, qty) {
  const prod = products.find(p => p.id === productId);
  if (!prod || !prod.inStock) {
    showToast('Sorry, this product is currently out of stock.', 'warning');
    return;
  }

  const existing = cart.find(item => item.id === productId);
  if (existing) {
    existing.quantity += qty;
  } else {
    cart.push({
      id: prod.id,
      name: prod.name,
      category: prod.category,
      price: prod.price,
      unit: prod.unit,
      image: prod.image,
      quantity: qty
    });
  }

  saveCart();
  showToast(`Added ${prod.name} to cart!`, 'success');
}

function updateQuantity(productId, qty) {
  const item = cart.find(i => i.id === productId);
  if (item) {
    item.quantity = parseInt(qty);
    saveCart();
    renderView(); // Re-render active list
  }
}

function removeFromCart(productId) {
  const item = cart.find(i => i.id === productId);
  cart = cart.filter(i => i.id !== productId);
  saveCart();
  
  if (item) {
    showToast(`Removed ${item.name} from cart.`, 'warning');
  }
  
  renderView(); // Re-render active list
}

function saveCart() {
  localStorage.setItem('freshcart_cart', JSON.stringify(cart));
  updateCartBadge();
}

function getCartCount() {
  return cart.reduce((sum, i) => sum + i.quantity, 0);
}

function getCartSubtotal() {
  return cart.reduce((sum, i) => sum + (i.price * i.quantity), 0);
}

// Promo Engine Checks
function applyPromoCode(code) {
  const codeFormatted = code.toUpperCase().trim();
  const subtotal = getCartSubtotal();

  if (!PROMO_CODES[codeFormatted]) {
    showToast('Invalid promo code. Try FLASH50 or FLASH100!', 'warning');
    return;
  }

  const promo = PROMO_CODES[codeFormatted];
  if (subtotal < promo.minOrder) {
    showToast(`This code requires a minimum order value of ₹${promo.minOrder}.`, 'warning');
    return;
  }

  appliedPromo = promo;
  showToast(`Coupon "${codeFormatted}" applied successfully!`, 'success');
  renderView();
}

function removePromoCode() {
  appliedPromo = null;
  showToast('Promo code removed.', 'warning');
  renderView();
}

// DYNAMIC MODAL ENGINE: Product Detail
function openProductModal(productId) {
  const prod = products.find(p => p.id === productId);
  if (!prod) return;

  selectedProductId = productId;
  
  const modal = document.getElementById('product-modal');
  const modalContainer = modal.querySelector('.modal-container');
  
  // Build product modal template inside overlay
  modalContainer.innerHTML = `
    <button class="modal-close-btn" onclick="closeProductModal()">
      <i data-lucide="x" style="width: 20px; height: 20px;"></i>
    </button>
    
    <div class="modal-grid">
      <div class="modal-image-area">
        ${!prod.inStock ? `<div class="product-badge-out" style="top: 16px; left: 16px;">Sold Out</div>` : ''}
        <img src="${prod.image}" class="modal-img" alt="${prod.name}">
      </div>
      
      <div class="modal-body">
        <span class="modal-category">${prod.category}</span>
        <h2 class="modal-title">${prod.name}</h2>
        
        <div class="modal-rating-row">
          <span style="display: flex; align-items: center; gap: 4px; color: var(--accent); font-weight:700;">
            <i data-lucide="star" style="width: 16px; height: 16px; fill: var(--accent); color: var(--accent);"></i>
            ${prod.rating}
          </span>
          <span>(${prod.reviews} customer reviews)</span>
          <span>• Brand: <strong>${prod.brand}</strong></span>
        </div>
        
        <p class="modal-description">${prod.description}</p>
        
        <div class="modal-price-row">
          <span class="modal-price">₹${prod.price}</span>
          <span class="modal-unit">per ${prod.unit}</span>
        </div>
        
        <div class="modal-actions">
          <div class="quantity-selector">
            <button class="quantity-btn" onclick="adjustModalQty(-1)">-</button>
            <input type="text" class="quantity-input" value="1" id="modal-qty-input" readonly>
            <button class="quantity-btn" onclick="adjustModalQty(1)">+</button>
          </div>
          
          <button class="modal-add-btn" onclick="addModalProductToCart()" ${!prod.inStock ? 'disabled' : ''}>
            <i data-lucide="shopping-bag" style="width: 20px; height: 20px;"></i>
            Add to Basket
          </button>
        </div>
      </div>
    </div>
  `;

  modal.classList.add('active');
  
  if (window.lucide) {
    window.lucide.createIcons();
  }
}

function closeProductModal() {
  const modal = document.getElementById('product-modal');
  modal.classList.remove('active');
  selectedProductId = null;
}

function adjustModalQty(delta) {
  const input = document.getElementById('modal-qty-input');
  if (input) {
    const nextVal = parseInt(input.value) + delta;
    if (nextVal >= 1) {
      input.value = nextVal;
    }
  }
}

function addModalProductToCart() {
  const input = document.getElementById('modal-qty-input');
  if (input && selectedProductId) {
    const qty = parseInt(input.value);
    addToCart(selectedProductId, qty);
    closeProductModal();
  }
}

// INTERACTIVE ACTION feedback: Toast Notification System
function showToast(message, type = 'success') {
  const container = document.getElementById('toast-container');
  if (!container) return;

  const toast = document.createElement('div');
  toast.className = 'toast';
  
  let icon = 'check-circle';
  if (type === 'warning') {
    toast.style.borderLeftColor = 'var(--danger)';
    icon = 'alert-circle';
  } else if (type === 'info') {
    toast.style.borderLeftColor = 'var(--warning)';
    icon = 'info';
  }

  toast.innerHTML = `
    <i data-lucide="${icon}" style="width: 18px; height: 18px; color: ${type === 'warning' ? 'var(--danger)' : 'var(--primary)'};"></i>
    <span>${message}</span>
  `;

  container.appendChild(toast);
  
  if (window.lucide) {
    window.lucide.createIcons();
  }

  // Auto clean-up after animations complete
  setTimeout(() => {
    toast.remove();
  }, 3300);
}
