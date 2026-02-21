# Shop Inventory PWA

A lightweight, offline-first Progressive Web App for small shop owners to manage inventory. Runs entirely on the device — no backend, no cost.

## Features

- ✅ Add / Edit / Delete items (name, price, quantity, SKU, category, notes)
- 🔍 Instant search by name or SKU
- 📥 CSV export & import with duplicate SKU handling
- 📱 Installable to home screen (Android / Chrome)
- 🔌 Works fully offline after first load
- 💾 All data stored locally in IndexedDB

---

## Run Locally

You need a local HTTPS server (or localhost) for service worker registration.

**Option A — npx serve:**
```bash
npx -y serve .
```
Open `http://localhost:3000` in your browser.

**Option B — Python:**
```bash
python -m http.server 8000
```
Open `http://localhost:8000`.

> **Note:** Service worker features require `localhost` or `https://`. They won't work on a plain `file://` URL.

---

## Deploy to GitHub Pages

1. **Create a GitHub repository** (e.g. `shop-inventory`).

2. **Push files:**
   ```bash
   git init
   git add .
   git commit -m "Initial commit"
   git branch -M main
   git remote add origin https://github.com/<your-username>/shop-inventory.git
   git push -u origin main
   ```

3. **Enable GitHub Pages:**
   - Go to repo → **Settings** → **Pages**
   - Source: **Deploy from a branch**
   - Branch: `main`, folder: `/ (root)`
   - Click **Save**

4. **Access your app:**
   ```
   https://<your-username>.github.io/shop-inventory/
   ```

---

## Install on Android

1. Open the deployed URL in **Chrome** on your phone.
2. Tap the **menu (⋮)** → **"Install app"** or **"Add to Home screen"**.
3. The app will appear on your home screen and run as a standalone window.

---

## Test Checklist

Run these steps to verify everything works:

| # | Test | Expected Result |
|---|------|-----------------|
| 1 | Open app in Chrome | App loads with empty state message |
| 2 | Tap "Add Item" → fill name + price → Save | Item appears in list |
| 3 | Add 2 more items | All 3 items visible, sorted by name |
| 4 | Tap "Edit" on one item → change price → Save | Updated price shows immediately |
| 5 | Tap "Delete" on one item → Confirm | Item removed from list |
| 6 | Type partial name in search bar | List filters instantly |
| 7 | Clear search | All items show again |
| 8 | Tap "Export" | CSV file downloads |
| 9 | Delete all items, then "Import" the CSV | Items restored |
| 10 | Tap +/− buttons on an item | Quantity changes instantly |
| 11 | Go offline → reload app | App loads from cache, items visible |
| 12 | On Android: install → go offline → tap icon | App opens and works |

---

## Tech Stack

- **HTML / CSS / JS** — no framework, no build step
- **IndexedDB** — local data persistence
- **Service Worker + Cache API** — offline support
- **Web App Manifest** — installability

## Data Model

| Field | Type | Notes |
|-------|------|-------|
| id | auto-increment | Primary key |
| sku | string (nullable) | Optional barcode/SKU |
| name | string | Required |
| price | number | ≥ 0 |
| quantity | integer | Default 0 |
| category | string | Optional |
| notes | string | Optional |
| createdAt | ISO string | Auto-set |
| updatedAt | ISO string | Auto-updated |
