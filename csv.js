/**
 * csv.js — CSV export / import for Shop Inventory PWA
 */

import { getAllItems, getItemBySKU, addItem, updateItem } from './db.js';

/* ────────── Export ────────── */

const CSV_HEADERS = ['sku', 'name', 'price', 'quantity', 'category', 'notes'];

function escapeCSV(value) {
    if (value === null || value === undefined) return '';
    const str = String(value);
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
        return '"' + str.replace(/"/g, '""') + '"';
    }
    return str;
}

/**
 * Export all items as a CSV string and trigger download.
 */
export async function exportCSV() {
    const items = await getAllItems();
    const rows = [CSV_HEADERS.join(',')];

    for (const item of items) {
        const row = CSV_HEADERS.map((h) => escapeCSV(item[h]));
        rows.push(row.join(','));
    }

    const csvString = rows.join('\n');
    const blob = new Blob([csvString], { type: 'text/csv;charset=utf-8;' });

    // Try Web Share API first (mobile friendly)
    if (navigator.share && navigator.canShare) {
        const file = new File([blob], 'shop-inventory.csv', { type: 'text/csv' });
        try {
            if (navigator.canShare({ files: [file] })) {
                await navigator.share({ files: [file], title: 'Shop Inventory Export' });
                return { success: true, method: 'share' };
            }
        } catch (err) {
            if (err.name === 'AbortError') return { success: false, method: 'cancelled' };
            // fall through to download
        }
    }

    // Fallback: programmatic download
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `shop-inventory-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    return { success: true, method: 'download' };
}

/* ────────── Import ────────── */

/**
 * Parse a CSV string into rows + errors.
 * @param {string} text — raw CSV content
 * @returns {{ rows: Object[], errors: {line: number, message: string}[] }}
 */
export function parseCSV(text) {
    const lines = text.split(/\r?\n/).filter((l) => l.trim() !== '');
    if (lines.length === 0) return { rows: [], errors: [{ line: 0, message: 'File is empty.' }] };

    // Parse header
    const headerLine = lines[0].toLowerCase().trim();
    const headers = parseCSVLine(headerLine);

    const nameIdx = headers.indexOf('name');
    const priceIdx = headers.indexOf('price');
    const qtyIdx = headers.indexOf('quantity');
    const skuIdx = headers.indexOf('sku');
    const catIdx = headers.indexOf('category');
    const notesIdx = headers.indexOf('notes');

    if (nameIdx === -1) {
        return { rows: [], errors: [{ line: 1, message: 'Missing required column: name' }] };
    }
    if (priceIdx === -1) {
        return { rows: [], errors: [{ line: 1, message: 'Missing required column: price' }] };
    }

    const rows = [];
    const errors = [];

    for (let i = 1; i < lines.length; i++) {
        const cells = parseCSVLine(lines[i]);
        const lineNum = i + 1;

        const name = cells[nameIdx]?.trim();
        const priceRaw = cells[priceIdx]?.trim();

        if (!name) {
            errors.push({ line: lineNum, message: 'Name is empty.' });
            continue;
        }

        const price = Number(priceRaw);
        if (isNaN(price)) {
            errors.push({ line: lineNum, message: `Invalid price "${priceRaw}".` });
            continue;
        }
        if (price < 0) {
            errors.push({ line: lineNum, message: 'Price is negative.' });
            continue;
        }

        const qtyRaw = qtyIdx !== -1 ? cells[qtyIdx]?.trim() : '0';
        const quantity = parseInt(qtyRaw, 10);
        if (isNaN(quantity)) {
            errors.push({ line: lineNum, message: `Invalid quantity "${qtyRaw}".` });
            continue;
        }

        rows.push({
            sku: skuIdx !== -1 ? (cells[skuIdx]?.trim() || null) : null,
            name,
            price,
            quantity,
            category: catIdx !== -1 ? (cells[catIdx]?.trim() || '') : '',
            notes: notesIdx !== -1 ? (cells[notesIdx]?.trim() || '') : '',
        });
    }

    return { rows, errors };
}

/**
 * Parse a single CSV line, handling quoted fields.
 */
function parseCSVLine(line) {
    const result = [];
    let current = '';
    let inQuotes = false;

    for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (inQuotes) {
            if (ch === '"') {
                if (i + 1 < line.length && line[i + 1] === '"') {
                    current += '"';
                    i++;
                } else {
                    inQuotes = false;
                }
            } else {
                current += ch;
            }
        } else {
            if (ch === '"') {
                inQuotes = true;
            } else if (ch === ',') {
                result.push(current);
                current = '';
            } else {
                current += ch;
            }
        }
    }
    result.push(current);
    return result;
}

/**
 * Import parsed rows into IndexedDB (upsert by SKU).
 * @param {Object[]} rows — parsed items from parseCSV
 * @returns {Promise<{created: number, updated: number, errors: string[]}>}
 */
export async function importRows(rows) {
    let created = 0;
    let updated = 0;
    const importErrors = [];

    for (const row of rows) {
        try {
            if (row.sku) {
                const existing = await getItemBySKU(row.sku);
                if (existing) {
                    await updateItem({ ...existing, ...row, id: existing.id });
                    updated++;
                    continue;
                }
            }
            await addItem(row);
            created++;
        } catch (err) {
            importErrors.push(`"${row.name}": ${err.message}`);
        }
    }

    return { created, updated, errors: importErrors };
}
