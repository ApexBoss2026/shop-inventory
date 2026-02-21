/**
 * db.js — IndexedDB wrapper for Shop Inventory PWA
 * Database: shop-db, Version: 1
 * Object Store: items (keyPath: id, autoIncrement)
 */

const DB_NAME = 'shop-db';
const DB_VERSION = 1;
const STORE_NAME = 'items';

let _db = null;

/**
 * Open (or create) the IndexedDB database.
 * @returns {Promise<IDBDatabase>}
 */
export function initDB() {
  if (_db) return Promise.resolve(_db);

  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (e) => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, {
          keyPath: 'id',
          autoIncrement: true,
        });
        store.createIndex('name', 'name', { unique: false });
        store.createIndex('sku', 'sku', { unique: false });
        store.createIndex('category', 'category', { unique: false });
      }
    };

    request.onsuccess = (e) => {
      _db = e.target.result;
      resolve(_db);
    };

    request.onerror = (e) => {
      reject(new Error('Failed to open database: ' + e.target.error?.message));
    };
  });
}

/* ---------- helpers ---------- */

function getStore(mode = 'readonly') {
  if (!_db) throw new Error('Database not initialised. Call initDB() first.');
  const tx = _db.transaction(STORE_NAME, mode);
  return tx.objectStore(STORE_NAME);
}

function reqToPromise(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

/* ---------- Validation ---------- */

/**
 * Validate an item before insert/update.
 * Returns { valid: boolean, errors: string[], warnings: string[] }
 */
export function validateItem(item) {
  const errors = [];
  const warnings = [];

  if (!item.name || String(item.name).trim() === '') {
    errors.push('Name is required.');
  }

  const price = Number(item.price);
  if (isNaN(price)) {
    errors.push('Price must be a number.');
  } else if (price < 0) {
    errors.push('Price cannot be negative.');
  } else if (price === 0) {
    warnings.push('Price is zero — are you sure?');
  }

  const qty = Number(item.quantity);
  if (isNaN(qty) || !Number.isInteger(qty)) {
    errors.push('Quantity must be a whole number.');
  }

  return { valid: errors.length === 0, errors, warnings };
}

/* ---------- CRUD ---------- */

/**
 * Add a new item.
 * @param {Object} item
 * @returns {Promise<number>} inserted id
 */
export async function addItem(item) {
  const now = new Date().toISOString();
  const record = {
    sku: item.sku || null,
    name: String(item.name).trim(),
    price: Number(item.price),
    quantity: Number(item.quantity) || 0,
    category: item.category || '',
    notes: item.notes || '',
    createdAt: now,
    updatedAt: now,
  };
  const store = getStore('readwrite');
  return reqToPromise(store.add(record));
}

/**
 * Update an existing item by id.
 * @param {Object} item — must include `id`
 * @returns {Promise<number>}
 */
export async function updateItem(item) {
  const existing = await getItemById(item.id);
  if (!existing) throw new Error('Item not found.');

  const updated = {
    ...existing,
    sku: item.sku !== undefined ? item.sku : existing.sku,
    name: item.name !== undefined ? String(item.name).trim() : existing.name,
    price: item.price !== undefined ? Number(item.price) : existing.price,
    quantity: item.quantity !== undefined ? Number(item.quantity) : existing.quantity,
    category: item.category !== undefined ? item.category : existing.category,
    notes: item.notes !== undefined ? item.notes : existing.notes,
    updatedAt: new Date().toISOString(),
  };

  const store = getStore('readwrite');
  return reqToPromise(store.put(updated));
}

/**
 * Delete item by id.
 * @param {number} id
 * @returns {Promise<void>}
 */
export async function deleteItem(id) {
  const store = getStore('readwrite');
  return reqToPromise(store.delete(id));
}

/**
 * Get a single item by id.
 * @param {number} id
 * @returns {Promise<Object|undefined>}
 */
export async function getItemById(id) {
  const store = getStore('readonly');
  return reqToPromise(store.get(id));
}

/**
 * Get all items, sorted by name.
 * @returns {Promise<Object[]>}
 */
export async function getAllItems() {
  const store = getStore('readonly');
  return reqToPromise(store.getAll());
}

/**
 * Search items by name or SKU (case-insensitive partial match).
 * @param {string} query
 * @returns {Promise<Object[]>}
 */
export async function searchItems(query) {
  const all = await getAllItems();
  if (!query || query.trim() === '') return all;
  const q = query.toLowerCase().trim();
  return all.filter((item) => {
    const nameMatch = item.name && item.name.toLowerCase().includes(q);
    const skuMatch = item.sku && item.sku.toLowerCase().includes(q);
    return nameMatch || skuMatch;
  });
}

/**
 * Find item by SKU (for CSV upsert).
 * @param {string} sku
 * @returns {Promise<Object|undefined>}
 */
export async function getItemBySKU(sku) {
  if (!sku) return undefined;
  const store = getStore('readonly');
  const index = store.index('sku');
  return reqToPromise(index.get(sku));
}

/**
 * Delete all items (for testing / reset).
 * @returns {Promise<void>}
 */
export async function clearAllItems() {
  const store = getStore('readwrite');
  return reqToPromise(store.clear());
}

/**
 * Estimate storage usage.
 * @returns {Promise<{usage: number, quota: number, percent: number}>}
 */
export async function estimateStorage() {
  if (navigator.storage && navigator.storage.estimate) {
    const est = await navigator.storage.estimate();
    const usage = est.usage || 0;
    const quota = est.quota || 0;
    const percent = quota > 0 ? Math.round((usage / quota) * 100) : 0;
    return { usage, quota, percent };
  }
  return { usage: 0, quota: 0, percent: 0 };
}
