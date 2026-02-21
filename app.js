/**
 * app.js — Main controller for Shop Inventory PWA
 */

import {
    initDB, addItem, updateItem, deleteItem,
    getAllItems, searchItems, validateItem, estimateStorage
} from './db.js';

import { exportCSV, parseCSV, importRows } from './csv.js';

/* ─────────── DOM References ─────────── */
const $ = (s) => document.getElementById(s);

const searchInput = $('search-input');
const btnClearSearch = $('btn-clear-search');
const btnAdd = $('btn-add');
const btnExport = $('btn-export');
const btnImport = $('btn-import');
const fileImport = $('file-import');
const itemListEl = $('item-list');
const emptyState = $('empty-state');
const noResults = $('no-results');
const countBar = $('count-bar');
const itemCount = $('item-count');
const storageWarning = $('storage-warning');
const btnInstall = $('btn-install');

// Modal
const modalOverlay = $('modal-overlay');
const modalTitle = $('modal-title');
const itemForm = $('item-form');
const formId = $('form-id');
const formName = $('form-name');
const formPrice = $('form-price');
const formQuantity = $('form-quantity');
const formSku = $('form-sku');
const formCategory = $('form-category');
const formNotes = $('form-notes');
const errName = $('err-name');
const errPrice = $('err-price');
const errQuantity = $('err-quantity');
const btnModalClose = $('btn-modal-close');
const btnFormCancel = $('btn-form-cancel');

// Confirm dialog
const confirmOverlay = $('confirm-overlay');
const confirmTitle = $('confirm-title');
const confirmMessage = $('confirm-message');
const btnConfirmOk = $('btn-confirm-ok');
const btnConfirmCancel = $('btn-confirm-cancel');

// Import preview
const importOverlay = $('import-overlay');
const importSummary = $('import-summary');
const importErrors = $('import-errors');
const importPreviewList = $('import-preview-list');
const btnImportClose = $('btn-import-close');
const btnImportCancel = $('btn-import-cancel');
const btnImportApply = $('btn-import-apply');

const toastContainer = $('toast-container');

/* ─────────── State ─────────── */
let currentItems = [];
let currentQuery = '';
let confirmResolve = null;
let pendingImportRows = [];
let deferredInstallPrompt = null;

/* ─────────── Init ─────────── */
async function init() {
    try {
        await initDB();
    } catch (e) {
        showToast('Failed to open database: ' + e.message, 'error');
        return;
    }

    registerSW();
    wireEvents();
    await renderItems();
    checkStorage();
    setupInstallPrompt();
}

/* ─────────── Service Worker ─────────── */
function registerSW() {
    if ('serviceWorker' in navigator) {
        navigator.serviceWorker.register('./sw.js').catch((err) => {
            console.warn('SW registration failed:', err);
        });
    }
}

/* ─────────── Install Prompt ─────────── */
function setupInstallPrompt() {
    window.addEventListener('beforeinstallprompt', (e) => {
        e.preventDefault();
        deferredInstallPrompt = e;
        btnInstall.style.display = 'flex';
    });

    btnInstall.addEventListener('click', async () => {
        if (!deferredInstallPrompt) return;
        deferredInstallPrompt.prompt();
        const { outcome } = await deferredInstallPrompt.userChoice;
        if (outcome === 'accepted') {
            btnInstall.style.display = 'none';
        }
        deferredInstallPrompt = null;
    });

    window.addEventListener('appinstalled', () => {
        btnInstall.style.display = 'none';
        showToast('App installed successfully!', 'success');
    });
}

/* ─────────── Events ─────────── */
function wireEvents() {
    // Search
    let searchTimer;
    searchInput.addEventListener('input', () => {
        currentQuery = searchInput.value;
        btnClearSearch.style.display = currentQuery ? 'flex' : 'none';
        clearTimeout(searchTimer);
        searchTimer = setTimeout(() => renderItems(), 100);
    });

    btnClearSearch.addEventListener('click', () => {
        searchInput.value = '';
        currentQuery = '';
        btnClearSearch.style.display = 'none';
        renderItems();
        searchInput.focus();
    });

    // Add item
    btnAdd.addEventListener('click', () => openModal());

    // Export
    btnExport.addEventListener('click', async () => {
        try {
            const result = await exportCSV();
            if (result.success) {
                showToast('Inventory exported successfully.', 'success');
            }
        } catch (e) {
            showToast('Export failed: ' + e.message, 'error');
        }
    });

    // Import
    btnImport.addEventListener('click', () => fileImport.click());
    fileImport.addEventListener('change', handleImportFile);

    // Modal close
    btnModalClose.addEventListener('click', closeModal);
    btnFormCancel.addEventListener('click', closeModal);
    modalOverlay.addEventListener('click', (e) => {
        if (e.target === modalOverlay) closeModal();
    });

    // Form submit
    itemForm.addEventListener('submit', handleFormSubmit);

    // Confirm dialog
    btnConfirmCancel.addEventListener('click', () => resolveConfirm(false));
    confirmOverlay.addEventListener('click', (e) => {
        if (e.target === confirmOverlay) resolveConfirm(false);
    });

    // Import preview
    btnImportClose.addEventListener('click', closeImportPreview);
    btnImportCancel.addEventListener('click', closeImportPreview);
    importOverlay.addEventListener('click', (e) => {
        if (e.target === importOverlay) closeImportPreview();
    });
    btnImportApply.addEventListener('click', applyImport);

    // Keyboard
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            if (modalOverlay.style.display !== 'none') closeModal();
            if (confirmOverlay.style.display !== 'none') resolveConfirm(false);
            if (importOverlay.style.display !== 'none') closeImportPreview();
        }
    });
}

/* ─────────── Render Items ─────────── */
async function renderItems() {
    try {
        currentItems = currentQuery
            ? await searchItems(currentQuery)
            : await getAllItems();
    } catch (e) {
        showToast('Error loading items: ' + e.message, 'error');
        return;
    }

    // Sort by name
    currentItems.sort((a, b) => a.name.localeCompare(b.name));

    const totalItems = currentQuery ? (await getAllItems()).length : currentItems.length;

    if (totalItems === 0) {
        itemListEl.innerHTML = '';
        emptyState.style.display = 'flex';
        noResults.style.display = 'none';
        countBar.style.display = 'none';
        return;
    }

    emptyState.style.display = 'none';

    if (currentItems.length === 0) {
        itemListEl.innerHTML = '';
        noResults.style.display = 'flex';
        countBar.style.display = 'block';
        itemCount.textContent = `0 of ${totalItems} items`;
        return;
    }

    noResults.style.display = 'none';
    countBar.style.display = 'block';
    itemCount.textContent = currentQuery
        ? `${currentItems.length} of ${totalItems} items`
        : `${currentItems.length} item${currentItems.length !== 1 ? 's' : ''}`;

    itemListEl.innerHTML = currentItems.map((item) => cardHTML(item)).join('');

    // Attach card event listeners
    itemListEl.querySelectorAll('[data-action]').forEach((btn) => {
        btn.addEventListener('click', handleCardAction);
    });
}

function cardHTML(item) {
    const price = Number(item.price).toFixed(2);
    const qty = Number(item.quantity);

    let metaTags = '';
    if (item.sku) {
        metaTags += `<span class="meta-tag">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="16" rx="2"/><line x1="7" y1="8" x2="7" y2="16"/><line x1="11" y1="8" x2="11" y2="16"/><line x1="15" y1="8" x2="15" y2="12"/></svg>
      ${escapeHTML(item.sku)}</span>`;
    }
    if (item.category) {
        metaTags += `<span class="meta-tag">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20.59 13.41l-7.17 7.17a2 2 0 01-2.83 0L2 12V2h10l8.59 8.59a2 2 0 010 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/></svg>
      ${escapeHTML(item.category)}</span>`;
    }

    const notesHTML = item.notes
        ? `<div class="card-notes">${escapeHTML(item.notes)}</div>`
        : '';

    return `
    <div class="item-card" role="listitem" data-id="${item.id}">
      <div class="card-top">
        <span class="card-name">${escapeHTML(item.name)}</span>
        <span class="card-price">₹${price}</span>
      </div>
      ${metaTags ? `<div class="card-meta">${metaTags}</div>` : ''}
      ${notesHTML}
      <div class="card-actions">
        <div class="qty-adjuster">
          <button data-action="qty-dec" data-id="${item.id}" title="Decrease quantity" aria-label="Decrease quantity">−</button>
          <span>${qty}</span>
          <button data-action="qty-inc" data-id="${item.id}" title="Increase quantity" aria-label="Increase quantity">+</button>
        </div>
        <button class="btn btn-ghost" data-action="edit" data-id="${item.id}">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
          Edit
        </button>
        <button class="btn btn-ghost" data-action="delete" data-id="${item.id}" style="color:var(--danger)">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2"/></svg>
          Delete
        </button>
      </div>
    </div>`;
}

/* ─────────── Card Actions ─────────── */
async function handleCardAction(e) {
    const btn = e.currentTarget;
    const action = btn.dataset.action;
    const id = Number(btn.dataset.id);

    if (action === 'edit') {
        const item = currentItems.find((i) => i.id === id);
        if (item) openModal(item);
    }

    if (action === 'delete') {
        const item = currentItems.find((i) => i.id === id);
        if (!item) return;

        let msg = `Delete "${item.name}"?`;
        if (item.quantity > 0) {
            msg = `"${item.name}" still has ${item.quantity} in stock. Delete anyway?`;
        }

        const confirmed = await showConfirm('Delete Item', msg);
        if (confirmed) {
            try {
                await deleteItem(id);
                showToast(`"${item.name}" deleted.`, 'success');
                await renderItems();
            } catch (e) {
                showToast('Delete failed: ' + e.message, 'error');
            }
        }
    }

    if (action === 'qty-inc' || action === 'qty-dec') {
        const item = currentItems.find((i) => i.id === id);
        if (!item) return;
        const newQty = action === 'qty-inc' ? item.quantity + 1 : Math.max(0, item.quantity - 1);
        try {
            await updateItem({ id, quantity: newQty });
            await renderItems();
        } catch (e) {
            showToast('Update failed: ' + e.message, 'error');
        }
    }
}

/* ─────────── Modal ─────────── */
function openModal(item = null) {
    clearFormErrors();
    if (item) {
        modalTitle.textContent = 'Edit Item';
        formId.value = item.id;
        formName.value = item.name;
        formPrice.value = item.price;
        formQuantity.value = item.quantity;
        formSku.value = item.sku || '';
        formCategory.value = item.category || '';
        formNotes.value = item.notes || '';
    } else {
        modalTitle.textContent = 'Add Item';
        itemForm.reset();
        formId.value = '';
        formQuantity.value = '0';
    }
    modalOverlay.style.display = 'flex';
    formName.focus();
}

function closeModal() {
    modalOverlay.style.display = 'none';
}

async function handleFormSubmit(e) {
    e.preventDefault();
    clearFormErrors();

    const data = {
        name: formName.value,
        price: formPrice.value,
        quantity: formQuantity.value,
        sku: formSku.value.trim() || null,
        category: formCategory.value.trim(),
        notes: formNotes.value.trim(),
    };

    const { valid, errors, warnings } = validateItem(data);

    if (!valid) {
        errors.forEach((err) => {
            if (err.includes('Name')) setFieldError(formName, errName, err);
            else if (err.includes('Price') || err.includes('price')) setFieldError(formPrice, errPrice, err);
            else if (err.includes('Quantity') || err.includes('quantity')) setFieldError(formQuantity, errQuantity, err);
        });
        return;
    }

    // Zero-price warning
    if (warnings.length > 0 && Number(data.price) === 0) {
        const ok = await showConfirm('Price is Zero', 'This item has a price of ₹0.00. Continue?');
        if (!ok) return;
    }

    const isEdit = !!formId.value;

    try {
        if (isEdit) {
            await updateItem({ ...data, id: Number(formId.value) });
            showToast(`"${data.name}" updated.`, 'success');
        } else {
            await addItem(data);
            showToast(`"${data.name}" added.`, 'success');
        }
        closeModal();
        await renderItems();
        checkStorage();
    } catch (e) {
        showToast((isEdit ? 'Update' : 'Add') + ' failed: ' + e.message, 'error');
    }
}

function clearFormErrors() {
    [errName, errPrice, errQuantity].forEach((el) => (el.textContent = ''));
    [formName, formPrice, formQuantity].forEach((el) => el.classList.remove('has-error'));
}

function setFieldError(input, errEl, msg) {
    input.classList.add('has-error');
    errEl.textContent = msg;
}

/* ─────────── Confirm Dialog ─────────── */
function showConfirm(title, message) {
    confirmTitle.textContent = title;
    confirmMessage.textContent = message;
    confirmOverlay.style.display = 'flex';
    btnConfirmOk.focus();

    return new Promise((resolve) => {
        confirmResolve = resolve;
        btnConfirmOk.onclick = () => resolveConfirm(true);
    });
}

function resolveConfirm(result) {
    confirmOverlay.style.display = 'none';
    if (confirmResolve) {
        confirmResolve(result);
        confirmResolve = null;
    }
}

/* ─────────── Import ─────────── */
async function handleImportFile() {
    const file = fileImport.files[0];
    if (!file) return;
    fileImport.value = '';

    try {
        const text = await file.text();
        const { rows, errors } = parseCSV(text);

        if (rows.length === 0 && errors.length > 0) {
            showToast('CSV has errors. No items to import.', 'error');
            return;
        }

        pendingImportRows = rows;

        // Show preview
        importSummary.innerHTML = `<strong>${rows.length}</strong> item${rows.length !== 1 ? 's' : ''} ready to import.`;

        if (errors.length > 0) {
            importErrors.innerHTML = `<strong>${errors.length} row${errors.length !== 1 ? 's' : ''} skipped:</strong><br>` +
                errors.map((e) => `<p>Line ${e.line}: ${escapeHTML(e.message)}</p>`).join('');
            importErrors.style.display = 'block';
        } else {
            importErrors.innerHTML = '';
            importErrors.style.display = 'none';
        }

        // Preview table
        const previewRows = rows.slice(0, 50);
        importPreviewList.innerHTML = `
      <table>
        <thead><tr><th>Name</th><th>Price</th><th>Qty</th><th>SKU</th></tr></thead>
        <tbody>
          ${previewRows.map((r) => `<tr>
            <td>${escapeHTML(r.name)}</td>
            <td>₹${Number(r.price).toFixed(2)}</td>
            <td>${r.quantity}</td>
            <td>${r.sku ? escapeHTML(r.sku) : '—'}</td>
          </tr>`).join('')}
          ${rows.length > 50 ? `<tr><td colspan="4" style="color:var(--text-muted)">… and ${rows.length - 50} more</td></tr>` : ''}
        </tbody>
      </table>`;

        importOverlay.style.display = 'flex';
    } catch (e) {
        showToast('Failed to read file: ' + e.message, 'error');
    }
}

function closeImportPreview() {
    importOverlay.style.display = 'none';
    pendingImportRows = [];
}

async function applyImport() {
    if (pendingImportRows.length === 0) return;

    btnImportApply.disabled = true;
    btnImportApply.textContent = 'Importing…';

    try {
        const result = await importRows(pendingImportRows);
        closeImportPreview();

        let msg = '';
        if (result.created > 0) msg += `${result.created} created`;
        if (result.updated > 0) msg += `${msg ? ', ' : ''}${result.updated} updated`;
        if (result.errors.length > 0) msg += `${msg ? ', ' : ''}${result.errors.length} failed`;

        showToast(`Import complete: ${msg}.`, result.errors.length > 0 ? 'warning' : 'success');
        await renderItems();
        checkStorage();
    } catch (e) {
        showToast('Import failed: ' + e.message, 'error');
    } finally {
        btnImportApply.disabled = false;
        btnImportApply.textContent = 'Import Items';
    }
}

/* ─────────── Storage Check ─────────── */
async function checkStorage() {
    try {
        const { percent } = await estimateStorage();
        storageWarning.style.display = percent >= 80 ? 'flex' : 'none';
    } catch {
        // ignore
    }
}

/* ─────────── Toast ─────────── */
function showToast(message, type = 'info', duration = 3500) {
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.textContent = message;
    toastContainer.appendChild(toast);

    setTimeout(() => {
        toast.style.animation = 'toastOut 0.3s ease forwards';
        toast.addEventListener('animationend', () => toast.remove());
    }, duration);
}

/* ─────────── Helpers ─────────── */
function escapeHTML(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
}

/* ─────────── Boot ─────────── */
document.addEventListener('DOMContentLoaded', init);
