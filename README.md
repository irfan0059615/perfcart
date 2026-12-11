# PerfCart - Advanced React E-Commerce Application & Performance Benchmark

**Milestone 4 Advanced Prototype & Research Benchmark**

- **Student:** Mohamad Irfan Shekh
- **Student Number:** 2419804
- **University:** University of Wolverhampton
- **Module:** 6CS007/UM1 – Project and Professionalism
- **Supervisor:** Salman Arif

**Project title:** Optimizing Load Times in a React-Based E-Commerce Single-Page Application

**Academic question:** How can performance optimisation techniques improve the load times, responsiveness, and overall user experience of a React-based e-commerce single-page application under simulated high user load?

---

## 1. Executive Summary & Purpose

PerfCart is an empirical Single-Page Application (SPA) designed to measure and evaluate performance gains from modern front-end optimization techniques under simulated workloads.

The application has been elevated from an initial proof-of-concept into an **Advanced, Production-Grade Prototype**:
- **Design System:** Standard, high-fidelity UI built with clean typography, Slate/Zinc neutral scales, responsive layouts, and **strictly zero AI emojis** (standard inline SVG icons throughout).
- **Dual Visual Theme (Dark & Light Mode):** Fully integrated theme toggle with automatic OS detection and persistence (`perfcart-theme`).
- **Dedicated Local Product Assets:** Self-contained, accessible product artwork stored directly in `public/images/products/` and indexed in `src/data/images/productImages.js` to guarantee 100% offline availability and zero broken assets.
- **Full Route-Level Code Splitting:** 100% of route views are lazily loaded with layout-stable skeleton fallbacks.
- **Vendor Chunk Optimization:** Rollup configuration divides dependencies into `vendor-react` and `vendor-redux` for granular browser caching.
- **Micro-Interactions & Feedback:** Non-blocking Toast notification system, live search synchronization, in-stock filters, and quantity steppers.
- **In-App Performance Telemetry HUD:** A real-time developer monitor tracking route render latency, active DOM elements, and memory footprint directly in the browser to collect benchmark data for Milestone 5 and the final dissertation.

---

## 2. Demo Credentials

```
Email:    demo@perfcart.test
Password: Demo123!
```

*A one-click **"Auto-Fill Demo Credentials"** button is integrated directly on the Login page for rapid evaluation.*

---

## 3. Technology Stack & Architectural Upgrades

| Layer | Implementation | Academic Benefit |
|---|---|---|
| **Framework & Build** | React 18.3.1 + Vite 5.4.11 | Fast HMR, Rollup production bundling, ES module serving. |
| **Routing** | React Router v6.28.0 | Client-side routing with `React.lazy` and `Suspense`. |
| **State Management** | Redux Toolkit v2.5.0 + React-Redux | Normalized cart and authentication slices, memoized selectors. |
| **Design System** | Custom CSS Design System (`index.css`) | Zero external CSS framework bloat, CSS variables for design tokens. |
| **Icons & Visuals** | Zero-dependency SVG components (`Icons.jsx`) | **No emojis**; lightweight inline SVG vector strokes with high accessibility. |
| **Persistence** | Browser `localStorage` | Cart, authenticated session token, and historical orders. |
| **Telemetry HUD** | Built-in `PerformanceHud.jsx` | Live tracking of route transition latency and DOM node counts. |

---

## 4. Implemented Routes & Capabilities

| Route | View | Capabilities |
|---|---|---|
| `/` | **Home** | Hero banner, value propositions, category navigation pills, featured products grid, academic methodology card. |
| `/products` | **Catalogue** | Live debounced search, category chip filters, stock availability toggle, 4-way sorting, URL state synchronization (`?q=`, `?category=`), pagination. |
| `/products/:id` | **Product Details** | Aspect-ratio image container, stock urgency indicators, quantity stepper, rating stars, return/delivery perks, related items grid. |
| `/cart` | **Cart** | Item table with thumbnail previews, quantity adjusters, free delivery progress bar, sticky order summary breakdown with VAT & shipping calculations. |
| `/checkout` | **Checkout** | Protected route, multi-field shipping form, simulated payment method selector, order confirmation receipt with unique reference code. |
| `/orders` | **Order History** | Protected route, historical transaction list with timestamp, status pills, and breakdown of purchased items. |
| `/login` & `/register` | **Authentication** | One-click demo credentials fill, client-side input validation, session creation and token simulation. |

---

## 5. Quick-Start Guide (Beginner-Friendly)

### Prerequisites
- **Node.js**: Version 18.0.0 or newer ([nodejs.org](https://nodejs.org/)). Check your version in terminal with:
  ```bash
  node -v
  ```

### Step-by-Step Setup

1. **Open Terminal / Command Prompt** in the project directory:
   ```bash
   cd "React prototype/React prototype"
   ```

2. **Install Project Dependencies**:
   ```bash
   npm install
   ```
   *(This installs both the client dependencies and the Express backend libraries).*

3. **Start the Application**:
   ```bash
   npm run dev
   ```
   *This single command automatically launches both:*
   - **Express REST Backend Server** on `http://localhost:5000`
   - **Vite React Frontend** on `http://localhost:5173`

4. **Open in Browser**:
   Navigate to [http://localhost:5173](http://localhost:5173).

5. **Sign In**:
   Click **Sign In** in the top navigation, and either:
   - Click the **"Auto-Fill Demo Credentials"** button, or
   - Enter `demo@perfcart.test` and `Demo123!`.

---

## 6. Build & Performance Verification

```bash
# Start both backend and frontend together (development mode)
npm run dev

# Start backend server only
npm run server

# Start frontend client only
npm run client

# Compile optimized production build
npm run build

# Preview production build locally
npm run preview
```

### Production Chunk Breakdown

```
dist/assets/index-2nbq_MX9.css          35.67 kB │ gzip:  6.85 kB
dist/assets/demoUser-fOadvnx-.js         0.11 kB │ gzip:  0.12 kB
dist/assets/orders-Uc5vuYDb.js           0.61 kB │ gzip:  0.42 kB
dist/assets/Orders-tRyxxe2Q.js           2.32 kB │ gzip:  0.87 kB
dist/assets/Login-DLo73u-n.js            2.57 kB │ gzip:  1.10 kB
dist/assets/Register-Ptch1AVF.js         3.70 kB │ gzip:  1.34 kB
dist/assets/Home-Dyt0Payp.js             4.26 kB │ gzip:  1.39 kB
dist/assets/ProductDetail-Bu-5eKPd.js    4.94 kB │ gzip:  1.71 kB
dist/assets/Products-sokYU2EY.js         5.22 kB │ gzip:  1.92 kB
dist/assets/Cart-D1ZAwSvL.js             5.50 kB │ gzip:  1.70 kB
dist/assets/products-D9wJ9kb8.js         5.87 kB │ gzip:  2.09 kB
dist/assets/Checkout-BSfRCbx5.js         7.26 kB │ gzip:  2.18 kB
dist/assets/index-ApqonABX.js           24.57 kB │ gzip:  6.92 kB
dist/assets/vendor-redux-B_LTmggl.js    30.55 kB │ gzip: 11.45 kB
dist/assets/vendor-react-Bsfstklb.js   156.98 kB │ gzip: 51.40 kB
```

*Initial core bundle payload reduced to just **24.57 kB** (6.9 kB gzipped).*

## Final feedback verification (new)

See [evidence/final-verification/READ-ME-FIRST.md](evidence/final-verification/READ-ME-FIRST.md) for the newly executed load, dataset and unit/API tests, the persistence correction, reproducibility commands and remaining browser-specific limitations. The prior Lighthouse and Playwright evidence remains unchanged.
