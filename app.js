'use strict';

const API_URL = 'https://fakestoreapi.com/products';

let allProducts = [];  // master list from GET
let cart       = [];   // local cart state
let editingId  = null; // null = add mode, number = edit mode

const productGrid    = document.getElementById('productGrid');
const featuredGrid   = document.getElementById('featuredGrid');
const spinner        = document.getElementById('spinner');
const apiStatus      = document.getElementById('apiStatus');
const toast          = document.getElementById('toast');
const modalOverlay   = document.getElementById('modalOverlay');
const productForm    = document.getElementById('productForm');
const searchInput    = document.getElementById('searchInput');
const categoryFilter = document.getElementById('categoryFilter');
const cartCount      = document.getElementById('cartCount');
const addProductBtn  = document.getElementById('addProductBtn');
const modalTitle     = document.getElementById('modalTitle');
const submitBtn      = document.getElementById('submitBtn');
const modalClose     = document.getElementById('modalClose');
const cancelBtn      = document.getElementById('cancelBtn');
const hamburger      = document.getElementById('hamburger');
const navLinks       = document.getElementById('navLinks');
const header         = document.getElementById('header');

// ============================================================
// CRUD — API FUNCTIONS
// ============================================================

/**
 * GET /products
 * Fetches all products from the FakeStore API and populates the UI.
 */
async function fetchProducts() {
  showSpinner(true);
  showStatus('Sending GET request to ' + API_URL + '...', 'info');

  try {
    const response = await fetch(API_URL);

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }

    allProducts = await response.json();

    renderProductGrid(allProducts);
    renderFeaturedCards(allProducts.slice(0, 4));

    showStatus(`GET success — ${allProducts.length} products loaded from API`, 'success');
    showToast(`${allProducts.length} products loaded!`, 'success');

  } catch (err) {
    console.error('[GET] Error:', err);
    showStatus(`GET failed: ${err.message}`, 'error');
    showToast('Could not load products. Check your connection.', 'error');
    productGrid.innerHTML = `
      <div class="no-products">
        <i class="fas fa-wifi-slash"></i>
        <p>Failed to load products. Please refresh the page.</p>
      </div>`;
  } finally {
    showSpinner(false);
  }
}

/**
 * POST /products
 * Sends a new product to the API and adds it to the local list.
 * @param {object} data - Product data from the form
 */
async function addProduct(data) {
  showStatus('Sending POST request...', 'info');

  try {
    const response = await fetch(API_URL, {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify(data)
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }

    const newProduct = await response.json();

    // FakeStore returns id=21 for every POST — assign a unique local id
    const localProduct = {
      ...data,
      id:     Date.now(),
      rating: { rate: 4.0, count: 0 }
    };

    allProducts.unshift(localProduct);
    renderProductGrid(getFilteredProducts());

    closeModal();
    showStatus(`POST success — Product "${data.title}" created (API returned id: ${newProduct.id})`, 'success');
    showToast(`"${truncate(data.title, 30)}" added!`, 'success');

  } catch (err) {
    console.error('[POST] Error:', err);
    showStatus(`POST failed: ${err.message}`, 'error');
    showToast('Failed to add product.', 'error');
  }
}

/**
 * PUT /products/:id
 * Updates an existing product via the API and refreshes the UI.
 * @param {number} id   - Product ID
 * @param {object} data - Updated product data
 */
async function updateProduct(id, data) {
  showStatus(`Sending PUT request for product ID ${id}...`, 'info');

  try {
    const response = await fetch(`${API_URL}/${id}`, {
      method:  'PUT',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify({ id, ...data })
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }

    const updated = await response.json();

    // Apply update to local state
    const idx = allProducts.findIndex(p => p.id === id);
    if (idx !== -1) {
      allProducts[idx] = { ...allProducts[idx], ...data };
    }

    renderProductGrid(getFilteredProducts());
    closeModal();
    showStatus(`PUT success — Product ID ${id} updated (API confirmed: ${updated.title})`, 'success');
    showToast('Product updated!', 'success');

  } catch (err) {
    console.error('[PUT] Error:', err);
    showStatus(`PUT failed: ${err.message}`, 'error');
    showToast('Failed to update product.', 'error');
  }
}

/**
 * DELETE /products/:id
 * Deletes a product via the API and removes it from the UI.
 * @param {number} id - Product ID
 */
async function deleteProduct(id) {
  const product = allProducts.find(p => p.id === id);
  const name    = product ? truncate(product.title, 30) : `ID ${id}`;

  if (!confirm(`Delete "${name}"?\n\nThis action cannot be undone.`)) return;

  showStatus(`Sending DELETE request for product ID ${id}...`, 'info');

  try {
    const response = await fetch(`${API_URL}/${id}`, {
      method: 'DELETE'
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }

    allProducts = allProducts.filter(p => p.id !== id);
    renderProductGrid(getFilteredProducts());

    showStatus(`DELETE success — Product ID ${id} removed`, 'success');
    showToast(`"${name}" deleted.`, 'success');

  } catch (err) {
    console.error('[DELETE] Error:', err);
    showStatus(`DELETE failed: ${err.message}`, 'error');
    showToast('Failed to delete product.', 'error');
  }
}

// ============================================================
// RENDER FUNCTIONS
// ============================================================

/**
 * Renders the main product grid.
 * @param {Array} products
 */
function renderProductGrid(products) {
  if (!products || products.length === 0) {
    productGrid.innerHTML = `
      <div class="no-products">
        <i class="fas fa-box-open"></i>
        <p>No products found. Try a different search or category.</p>
      </div>`;
    return;
  }

  productGrid.innerHTML = products.map(p => buildProductCard(p)).join('');
}

/**
 * Builds HTML for a single product card.
 * @param {object} product
 * @returns {string} HTML string
 */
function buildProductCard(product) {
  const price = parseFloat(product.price || 0).toFixed(2);
  const stars = buildStars(product.rating?.rate ?? 4);
  const count = product.rating?.count ?? 0;
  const img   = product.image || 'https://via.placeholder.com/300x300?text=No+Image';

  return `
    <div class="product-card" data-id="${product.id}">
      <div class="card-image">
        <img
          src="${escapeAttr(img)}"
          alt="${escapeAttr(product.title)}"
          loading="lazy"
          onerror="this.src='https://via.placeholder.com/300x300?text=No+Image'"
        >
        <div class="card-overlay">
          <button class="icon-btn edit-btn"
                  onclick="openEditModal(${product.id})"
                  title="Edit product">
            <i class="fas fa-edit"></i>
          </button>
          <button class="icon-btn delete-btn"
                  onclick="deleteProduct(${product.id})"
                  title="Delete product">
            <i class="fas fa-trash"></i>
          </button>
        </div>
        <span class="card-category">${escapeHtml(product.category || 'general')}</span>
      </div>
      <div class="card-body">
        <h3 class="card-title">${escapeHtml(product.title)}</h3>
        <p class="card-desc">${escapeHtml(product.description || '')}</p>
        <div class="card-rating">
          <span class="stars-display">${stars}</span>
          <span class="rating-count">(${count})</span>
        </div>
        <div class="card-footer">
          <span class="card-price">$${price}</span>
          <button class="btn-cart" onclick="addToCart(${product.id})">
            <i class="fas fa-shopping-cart"></i> Add to Cart
          </button>
        </div>
      </div>
    </div>`;
}

/**
 * Renders the Featured Products section.
 * @param {Array} products
 */
function renderFeaturedCards(products) {
  featuredGrid.innerHTML = products.map(p => {
    const price = parseFloat(p.price || 0).toFixed(2);
    const stars = buildStars(p.rating?.rate ?? 4);
    const count = p.rating?.count ?? 0;
    return `
      <div class="featured-card">
        <div class="featured-img">
          <img
            src="${escapeAttr(p.image)}"
            alt="${escapeAttr(p.title)}"
            loading="lazy"
            onerror="this.src='https://via.placeholder.com/300x300?text=No+Image'"
          >
        </div>
        <div class="featured-body">
          <span class="featured-tag">${escapeHtml(p.category)}</span>
          <h3>${escapeHtml(truncate(p.title, 45))}</h3>
          <div class="featured-rating">
            ${stars}
            <span>(${count} reviews)</span>
          </div>
          <div class="featured-price-row">
            <span class="featured-price">$${price}</span>
            <button class="btn btn-primary btn-sm" onclick="addToCart(${p.id})">
              <i class="fas fa-bolt"></i> Buy Now
            </button>
          </div>
        </div>
      </div>`;
  }).join('');
}

// ============================================================
// FILTER & SEARCH
// ============================================================

/**
 * Returns products filtered by search text and selected category.
 * @returns {Array}
 */
function getFilteredProducts() {
  const query    = searchInput.value.trim().toLowerCase();
  const category = categoryFilter.value;

  return allProducts.filter(p => {
    const matchesSearch = !query ||
      p.title.toLowerCase().includes(query) ||
      (p.description || '').toLowerCase().includes(query);

    const matchesCategory = !category || p.category === category;

    return matchesSearch && matchesCategory;
  });
}

// ============================================================
// MODAL FUNCTIONS
// ============================================================

/** Opens the modal in "Add Product" mode. */
function openAddModal() {
  editingId = null;
  modalTitle.textContent = 'Add New Product';
  submitBtn.innerHTML    = '<i class="fas fa-plus"></i> Add Product';
  productForm.reset();
  modalOverlay.classList.add('active');
  document.getElementById('prodTitle').focus();
}

/**
 * Opens the modal in "Edit Product" mode, pre-filled with existing data.
 * @param {number} id
 */
function openEditModal(id) {
  const product = allProducts.find(p => p.id === id);
  if (!product) return;

  editingId = id;
  modalTitle.textContent = 'Edit Product';
  submitBtn.innerHTML    = '<i class="fas fa-save"></i> Update Product';

  document.getElementById('productId').value  = id;
  document.getElementById('prodTitle').value  = product.title    || '';
  document.getElementById('prodPrice').value  = product.price    || '';
  document.getElementById('prodDesc').value   = product.description || '';
  document.getElementById('prodCategory').value = product.category || '';
  document.getElementById('prodImage').value  = product.image    || '';

  modalOverlay.classList.add('active');
  document.getElementById('prodTitle').focus();
}

/** Closes the modal and resets state. */
function closeModal() {
  modalOverlay.classList.remove('active');
  productForm.reset();
  editingId = null;
}

// ============================================================
// CART FUNCTIONS
// ============================================================

/**
 * Adds a product to the local cart and updates the badge.
 * @param {number} id
 */
function addToCart(id) {
  const product = allProducts.find(p => p.id === id);
  if (!product) return;

  const existing = cart.find(item => item.id === id);
  if (existing) {
    existing.qty++;
  } else {
    cart.push({ ...product, qty: 1 });
  }

  const total = cart.reduce((sum, item) => sum + item.qty, 0);
  cartCount.textContent = total;

  showToast(`"${truncate(product.title, 28)}" added to cart!`, 'success');
}

// ============================================================
// UI HELPERS
// ============================================================

/**
 * Builds an HTML star-rating string.
 * @param {number} rating - Numeric rating 0–5
 * @returns {string}
 */
function buildStars(rating) {
  const full  = Math.round(Math.min(Math.max(rating, 0), 5));
  const empty = 5 - full;
  return '★'.repeat(full) + '☆'.repeat(empty);
}

/**
 * Shows or hides the loading spinner.
 * @param {boolean} show
 */
function showSpinner(show) {
  spinner.style.display = show ? 'flex' : 'none';
}

/**
 * Displays a status banner below the product controls.
 * @param {string} message
 * @param {'success'|'error'|'info'} type
 */
function showStatus(message, type) {
  apiStatus.textContent = message;
  apiStatus.className   = `api-status ${type}`;
  apiStatus.style.display = 'block';

  clearTimeout(showStatus._timer);
  showStatus._timer = setTimeout(() => {
    apiStatus.style.display = 'none';
  }, 5000);
}

let toastTimer;
/**
 * Shows a toast notification.
 * @param {string} message
 * @param {'success'|'error'|'info'} type
 */
function showToast(message, type = 'success') {
  clearTimeout(toastTimer);
  toast.textContent = message;
  toast.className   = `toast ${type} show`;
  toastTimer = setTimeout(() => {
    toast.className = `toast ${type}`;
  }, 3200);
}

/**
 * Escapes a string for safe HTML text insertion.
 * @param {string} str
 * @returns {string}
 */
function escapeHtml(str) {
  if (!str) return '';
  const el = document.createElement('div');
  el.textContent = str;
  return el.innerHTML;
}

/**
 * Escapes a string for safe HTML attribute insertion.
 * @param {string} str
 * @returns {string}
 */
function escapeAttr(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/**
 * Truncates a string to a max length with ellipsis.
 * @param {string} str
 * @param {number} max
 * @returns {string}
 */
function truncate(str, max) {
  if (!str) return '';
  return str.length > max ? str.slice(0, max) + '…' : str;
}

// ============================================================
// EVENT LISTENERS
// ============================================================

// --- Form: Add or Update product ---
productForm.addEventListener('submit', e => {
  e.preventDefault();

  const title    = document.getElementById('prodTitle').value.trim();
  const price    = parseFloat(document.getElementById('prodPrice').value);
  const desc     = document.getElementById('prodDesc').value.trim();
  const category = document.getElementById('prodCategory').value;
  const image    = document.getElementById('prodImage').value.trim()
    || 'https://via.placeholder.com/300x300?text=No+Image';

  // Basic validation
  if (!title || !price || !desc || !category) {
    showToast('Please fill in all required fields.', 'error');
    return;
  }

  const data = { title, price, description: desc, category, image };

  if (editingId !== null) {
    updateProduct(editingId, data);
  } else {
    addProduct(data);
  }
});

// --- Search and filter ---
searchInput.addEventListener('input',    () => renderProductGrid(getFilteredProducts()));
categoryFilter.addEventListener('change', () => renderProductGrid(getFilteredProducts()));

// --- Modal open/close ---
addProductBtn.addEventListener('click', openAddModal);
modalClose.addEventListener('click', closeModal);
cancelBtn.addEventListener('click', closeModal);
modalOverlay.addEventListener('click', e => {
  if (e.target === modalOverlay) closeModal();
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && modalOverlay.classList.contains('active')) closeModal();
});

// --- Hamburger nav toggle ---
hamburger.addEventListener('click', () => {
  hamburger.classList.toggle('active');
  navLinks.classList.toggle('active');
});
navLinks.querySelectorAll('a').forEach(link => {
  link.addEventListener('click', () => {
    hamburger.classList.remove('active');
    navLinks.classList.remove('active');
  });
});

// --- Sticky navbar background ---
window.addEventListener('scroll', () => {
  if (window.scrollY > 60) {
    header.classList.add('scrolled');
  } else {
    header.classList.remove('scrolled');
  }
}, { passive: true });

// --- FAQ Accordion ---
document.querySelectorAll('.faq-question').forEach(btn => {
  btn.addEventListener('click', () => {
    const item     = btn.closest('.faq-item');
    const isActive = item.classList.contains('active');

    // Close all
    document.querySelectorAll('.faq-item.active').forEach(i => i.classList.remove('active'));

    // Open clicked (unless it was already open)
    if (!isActive) item.classList.add('active');
  });
});

// ============================================================
// INITIALISE
// ============================================================

fetchProducts();
