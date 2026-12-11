import { describe, it, before, after, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import jwt from 'jsonwebtoken';
import { useMemo } from 'react';

import cartReducer, {
  addToCart,
  increaseQuantity,
  decreaseQuantity,
  removeFromCart,
  clearCart,
  loadCart,
  saveCart,
  selectCartItems,
  selectCartCount,
  selectCartSubtotal,
} from '../src/store/cartSlice.js';

import authReducer, {
  createSession,
  loadSession,
  saveSession,
  setSession,
  logout,
  selectSession,
  selectIsLoggedIn,
} from '../src/store/authSlice.js';

import api, {
  getToken,
  setToken,
  clearToken,
  isServerAvailable,
} from '../src/services/api.js';

import { addOrder, getOrdersForUser } from '../src/data/orders.js';
import products, { categories } from '../src/data/products.js';
import { signToken, verifyToken, optionalToken } from '../server/middleware/auth.js';
import db from '../server/db.js';
import {
  ALLOWED_DATASET_SIZES,
  generateDataset,
  isValidDatasetSize,
} from '../server/data/datasetGenerator.js';
import { computeCatalogView } from '../src/utils/catalogView.js';
import * as baselineProfile from '../src/config/perf.baseline.js';
import * as optimisedProfile from '../src/config/perf.optimised.js';
import * as optimisedRoutes from '../src/routes/routes.optimised.js';

function createLocalStorageMock() {
  const store = new Map();
  return {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => store.set(key, String(value)),
    removeItem: (key) => store.delete(key),
    clear: () => store.clear(),
  };
}

function createResMock() {
  const res = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
  return res;
}

describe('Unit: cartSlice', () => {
  const sampleProduct = {
    id: 1,
    name: 'Wireless Earbuds',
    price: 39.99,
    image: '/images/products/product-1.svg',
    stock: 2,
  };

  beforeEach(() => {
    globalThis.localStorage = createLocalStorageMock();
  });

  afterEach(() => {
    delete globalThis.localStorage;
  });

  it('adds an in-stock item, caps quantity at stock, and ignores out-of-stock items', () => {
    let state = { items: [] };
    state = cartReducer(state, addToCart(sampleProduct));
    assert.equal(state.items.length, 1);
    assert.equal(state.items[0].quantity, 1);

    state = cartReducer(state, addToCart(sampleProduct));
    assert.equal(state.items[0].quantity, 2);

    // Stock limit reached (stock = 2)
    state = cartReducer(state, addToCart(sampleProduct));
    assert.equal(state.items[0].quantity, 2);

    // Out-of-stock item should not be added
    state = cartReducer(state, addToCart({ ...sampleProduct, id: 4, stock: 0 }));
    assert.equal(state.items.length, 1);
  });

  it('increases, decreases, removes, and clears cart items with bounds checking', () => {
    let state = {
      items: [
        { id: 1, name: 'Earbuds', price: 10, stock: 2, quantity: 1 },
        { id: 2, name: 'Speaker', price: 25, stock: 5, quantity: 2 },
      ],
    };

    state = cartReducer(state, increaseQuantity(1));
    assert.equal(state.items[0].quantity, 2);

    // Does not exceed stock
    state = cartReducer(state, increaseQuantity(1));
    assert.equal(state.items[0].quantity, 2);

    // Decreases down to 1 minimum
    state = cartReducer(state, decreaseQuantity(1));
    assert.equal(state.items[0].quantity, 1);
    state = cartReducer(state, decreaseQuantity(1));
    assert.equal(state.items[0].quantity, 1);

    // Removes item by id
    state = cartReducer(state, removeFromCart(1));
    assert.deepEqual(state.items.map((i) => i.id), [2]);

    // Clears all items
    state = cartReducer(state, clearCart());
    assert.deepEqual(state.items, []);
  });

  it('computes cart selectors accurately', () => {
    const rootState = {
      cart: {
        items: [
          { id: 1, price: 10.5, quantity: 2 },
          { id: 2, price: 5.25, quantity: 3 },
        ],
      },
    };
    assert.equal(selectCartItems(rootState).length, 2);
    assert.equal(selectCartCount(rootState), 5);
    assert.ok(Math.abs(selectCartSubtotal(rootState) - 36.75) < 1e-9);
  });

  it('persists and loads cart from localStorage and handles malformed JSON', () => {
    const items = [{ id: 1, quantity: 2 }];
    saveCart(items);
    assert.deepEqual(loadCart(), items);

    globalThis.localStorage.setItem('perfcart-cart', '{invalid');
    assert.deepEqual(loadCart(), []);

    globalThis.localStorage.setItem('perfcart-cart', JSON.stringify({ notAnArray: true }));
    assert.deepEqual(loadCart(), []);
  });
});

describe('Unit: authSlice', () => {
  beforeEach(() => {
    globalThis.localStorage = createLocalStorageMock();
  });

  afterEach(() => {
    delete globalThis.localStorage;
  });

  it('creates a valid session with default fallback token and ~2h expiry', () => {
    const beforeMs = Date.now();
    const session = createSession({
      userId: 'u-1',
      name: 'Alice',
      email: 'alice@example.com',
    });
    assert.equal(session.userId, 'u-1');
    assert.equal(session.token, 'prototype-demo-token');
    const expMs = Date.parse(session.expiresAt);
    assert.ok(expMs > beforeMs + 1.9 * 3600 * 1000);
  });

  it('saves, loads, and rejects expired sessions', () => {
    const valid = createSession({ userId: 'u-1', name: 'A', email: 'a@b.c' }, 'jwt-123');
    saveSession(valid);
    assert.deepEqual(loadSession(), valid);

    const expired = { ...valid, expiresAt: new Date(Date.now() - 1000).toISOString() };
    saveSession(expired);
    assert.equal(loadSession(), null);

    saveSession(null);
    assert.equal(loadSession(), null);
  });

  it('updates state and clears auth token on logout', () => {
    setToken('abc.def.ghi');
    const session = createSession({ userId: 'u-1', name: 'A', email: 'a@b.c' }, 'abc.def.ghi');

    let state = authReducer({ session: null }, setSession(session));
    assert.equal(selectSession({ auth: state }), session);
    assert.equal(selectIsLoggedIn({ auth: state }), true);

    state = authReducer(state, logout());
    assert.equal(selectSession({ auth: state }), null);
    assert.equal(selectIsLoggedIn({ auth: state }), false);
    assert.equal(getToken(), null);
  });
});

describe('Unit: frontend API client & data modules', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    globalThis.localStorage = createLocalStorageMock();
  });

  afterEach(() => {
    delete globalThis.localStorage;
    globalThis.fetch = originalFetch;
  });

  it('manages token lifecycle in localStorage', () => {
    assert.equal(getToken(), null);
    setToken('tok-1');
    assert.equal(getToken(), 'tok-1');
    clearToken();
    assert.equal(getToken(), null);
  });

  it('serializes query filters, attaches Bearer token, and throws status-annotated errors', async () => {
    let capturedUrl = '';
    let capturedHeaders = {};
    globalThis.fetch = async (url, opts) => {
      capturedUrl = url;
      capturedHeaders = opts.headers;
      return {
        ok: true,
        json: async () => ({ products: [], pagination: { page: 1 } }),
      };
    };

    setToken('my-jwt');
    await api.products.getAll({ q: 'mouse', category: 'Electronics', inStock: true, page: 2, limit: 10 });
    assert.equal(
      capturedUrl,
      '/api/products?q=mouse&category=Electronics&inStock=true&page=2&limit=10'
    );
    assert.equal(capturedHeaders.Authorization, 'Bearer my-jwt');

    globalThis.fetch = async () => ({
      ok: false,
      status: 404,
      json: async () => ({ error: 'Product not found.' }),
    });

    await assert.rejects(
      () => api.products.getById(9999),
      (err) => err.message === 'Product not found.' && err.status === 404
    );
  });

  it('reports server availability cleanly on success and network failure', async () => {
    globalThis.fetch = async () => ({ ok: true });
    assert.equal(await isServerAvailable(), true);

    globalThis.fetch = async () => {
      throw new Error('ECONNREFUSED');
    };
    assert.equal(await isServerAvailable(), false);
  });

  it('combines seed and stored orders sorted newest first per user', () => {
    addOrder({
      orderId: 'ORD-NEW',
      userId: 'demo-user-001',
      items: [],
      total: 10,
      status: 'Confirmed',
      createdAt: '2026-12-01T12:00:00.000Z',
    });
    const demoOrders = getOrdersForUser('demo-user-001');
    assert.equal(demoOrders[0].orderId, 'ORD-NEW');
    assert.equal(demoOrders[1].orderId, 'DEMO-482915');
    assert.deepEqual(getOrdersForUser('unknown-user'), []);
  });

  it('has valid product catalogue metadata, categories, and strictly local images', () => {
    assert.equal(products.length, 24);
    assert.deepEqual(categories, ['Electronics', 'Clothing', 'Home', 'Sports', 'Books', 'Accessories']);
    for (const p of products) {
      assert.ok(p.id > 0 && p.name && p.price > 0 && p.image && p.fallbackImage);
      assert.ok(p.image.startsWith('/images/'), `Expected local image path, got ${p.image}`);
      assert.ok(p.fallbackImage.startsWith('/images/'), `Expected local fallback path, got ${p.fallbackImage}`);
    }
  });

  it('calls dataset config endpoints via api.dataset client', async () => {
    const calls = [];
    globalThis.fetch = async (url, opts) => {
      calls.push({ url, method: opts.method || 'GET', body: opts.body });
      return {
        ok: true,
        json: async () => ({ datasetSize: 1000, totalProducts: 1000 }),
      };
    };

    const cfg = await api.dataset.getConfig();
    assert.equal(cfg.datasetSize, 1000);
    await api.dataset.setSize(1000);
    assert.equal(calls[0].url, '/api/dataset');
    assert.equal(calls[1].method, 'POST');
    assert.equal(calls[1].body, JSON.stringify({ size: 1000 }));
  });
});

describe('Unit: server auth middleware', () => {
  it('signs and verifies valid JWT tokens', () => {
    const token = signToken({ userId: 'u1', email: 'u1@test.com', name: 'User One' });
    const req = { headers: { authorization: `Bearer ${token}` } };
    const res = createResMock();
    let nextCalled = false;

    verifyToken(req, res, () => {
      nextCalled = true;
    });

    assert.equal(nextCalled, true);
    assert.equal(req.user.userId, 'u1');
    assert.equal(req.user.email, 'u1@test.com');
  });

  it('rejects missing, malformed, invalid, and expired tokens in verifyToken', () => {
    const missingReq = { headers: {} };
    const missingRes = createResMock();
    verifyToken(missingReq, missingRes, () => {
      throw new Error('Should not call next');
    });
    assert.equal(missingRes.statusCode, 401);

    const invalidReq = { headers: { authorization: 'Bearer bad.token.here' } };
    const invalidRes = createResMock();
    verifyToken(invalidReq, invalidRes, () => {
      throw new Error('Should not call next');
    });
    assert.equal(invalidRes.statusCode, 401);
    assert.equal(invalidRes.body.error, 'Invalid authentication token.');

    const expiredToken = jwt.sign(
      { userId: 'u1' },
      process.env.JWT_SECRET || 'perfcart-secret-key-6cs007',
      { expiresIn: -10 }
    );
    const expiredReq = { headers: { authorization: `Bearer ${expiredToken}` } };
    const expiredRes = createResMock();
    verifyToken(expiredReq, expiredRes, () => {
      throw new Error('Should not call next');
    });
    assert.equal(expiredRes.statusCode, 401);
    assert.equal(expiredRes.body.error, 'Session expired. Please sign in again.');
  });

  it('sets req.user to null without blocking on optionalToken', () => {
    const req = { headers: { authorization: 'Bearer invalid' } };
    const res = createResMock();
    let nextCalled = false;

    optionalToken(req, res, () => {
      nextCalled = true;
    });
    assert.equal(nextCalled, true);
    assert.equal(req.user, null);
  });
});

describe('Unit: server db engine (isolated temp DB)', () => {
  let tempDir;
  let originalDbPath;

  before(async () => {
    tempDir = await mkdtemp(join(tmpdir(), 'perfcart-unit-db-'));
    originalDbPath = process.env.PERFCART_DB_PATH;
    process.env.PERFCART_DB_PATH = join(tempDir, 'db.json');
    await db.resetDBCache();
  });

  after(async () => {
    if (originalDbPath === undefined) delete process.env.PERFCART_DB_PATH;
    else process.env.PERFCART_DB_PATH = originalDbPath;
    await db.resetDBCache();
    await rm(tempDir, { recursive: true, force: true });
  });

  it('filters, sorts, and paginates products accurately', async () => {
    const all = await db.getProducts();
    assert.equal(all.pagination.totalCount, 24);

    const electronicsInStock = await db.getProducts({
      category: 'Electronics',
      inStock: 'true',
      sort: 'price-asc',
    });
    assert.ok(electronicsInStock.products.every((p) => p.category === 'Electronics' && p.stock > 0));
    for (let i = 1; i < electronicsInStock.products.length; i++) {
      assert.ok(electronicsInStock.products[i].price >= electronicsInStock.products[i - 1].price);
    }

    const paged = await db.getProducts({ page: 2, limit: 5 });
    assert.equal(paged.products.length, 5);
    assert.equal(paged.pagination.page, 2);
    assert.equal(paged.pagination.totalPages, 5);
  });

  it('returns flash deals sorted by highest discount percentage', async () => {
    const deals = await db.getFlashDeals(4);
    assert.equal(deals.length, 4);
    for (let i = 1; i < deals.length; i++) {
      const prevDisc = (deals[i - 1].originalPrice - deals[i - 1].price) / deals[i - 1].originalPrice;
      const currDisc = (deals[i].originalPrice - deals[i].price) / deals[i].originalPrice;
      assert.ok(prevDisc >= currDisc);
    }
  });

  it('validates stock atomically on createOrder without partial stock mutation on failure', async () => {
    const earbudsBefore = await db.getProductById(1);
    const initialStock = earbudsBefore.stock;

    await assert.rejects(
      () =>
        db.createOrder({
          userId: 'demo-user-001',
          items: [
            { id: 1, name: 'Wireless Earbuds', price: 39.99, quantity: 1 },
            { id: 4, name: 'Wireless Mouse', price: 14.99, quantity: 1 }, // stock is 0
          ],
          total: 54.98,
        }),
      /Insufficient stock/
    );

    // Ensure product 1 stock was NOT decremented when product 4 failed
    const earbudsAfterFail = await db.getProductById(1);
    assert.equal(earbudsAfterFail.stock, initialStock);

    // Now place valid order
    const order = await db.createOrder({
      userId: 'demo-user-001',
      items: [{ id: 1, name: 'Wireless Earbuds', price: 39.99, quantity: 2 }],
      total: 79.98,
      shippingAddress: '1 Test Way',
    });
    assert.ok(order.orderId.startsWith('PERF-'));
    const earbudsAfterSuccess = await db.getProductById(1);
    assert.equal(earbudsAfterSuccess.stock, initialStock - 2);
  });

  it('treats category="All" as unfiltered and sort="default" as id-ascending', async () => {
    const res = await db.getProducts({ category: 'All', sort: 'default', limit: 24 });
    assert.equal(res.pagination.totalCount, 24);
    for (let i = 1; i < res.products.length; i++) {
      assert.ok(res.products[i].id > res.products[i - 1].id);
    }
  });

  it('switches dataset sizes on DB engine cleanly via setDatasetSize', async () => {
    const cfgBefore = await db.getDatasetConfig();
    assert.equal(cfgBefore.datasetSize, 24);

    const switched = await db.setDatasetSize(1000);
    assert.equal(switched.datasetSize, 1000);
    assert.equal(switched.totalProducts, 1000);

    const stats = await db.getStats();
    assert.equal(stats.totalProducts, 1000);
    assert.equal(stats.datasetSize, 1000);

    await db.setDatasetSize(24);
  });
});

describe('Unit: reproducible synthetic dataset generator', () => {
  it('validates allowed dataset sizes', () => {
    assert.deepEqual(ALLOWED_DATASET_SIZES, [24, 1000, 10000]);
    assert.equal(isValidDatasetSize(24), true);
    assert.equal(isValidDatasetSize(1000), true);
    assert.equal(isValidDatasetSize(10000), true);
    assert.equal(isValidDatasetSize(500), false);
    assert.throws(() => generateDataset(500), /Unsupported dataset size/);
  });

  it('generates reproducible 24, 1000, and 10000 datasets with unique fields and local images', () => {
    const ds24 = generateDataset(24);
    const ds1000a = generateDataset(1000);
    const ds1000b = generateDataset(1000);
    const ds10000 = generateDataset(10000);

    assert.equal(ds24.length, 24);
    assert.equal(ds1000a.length, 1000);
    assert.equal(ds10000.length, 10000);
    assert.deepEqual(ds1000a, ds1000b);

    // Consistency across experimental configurations
    assert.deepEqual(ds1000a.slice(0, 24), ds24);
    assert.deepEqual(ds10000.slice(0, 1000), ds1000a);

    const ids = new Set();
    const names = new Set();
    for (const p of ds10000) {
      ids.add(p.id);
      names.add(p.name);
      assert.ok(p.description && p.description.length > 10);
      assert.ok(p.category);
      assert.ok(typeof p.price === 'number' && p.price > 0);
      assert.ok(typeof p.stock === 'number' && p.stock >= 0);
      assert.ok(p.image.startsWith('/images/products/product-') && p.image.endsWith('.svg'));
      assert.ok(p.fallbackImage.startsWith('/images/') && p.fallbackImage.endsWith('.svg'));
    }
    assert.equal(ids.size, 10000);
    assert.equal(names.size, 10000);
  });
});

describe('Unit: performance profiles & catalogue view helper', () => {
  it('filters and sorts products accurately in computeCatalogView', () => {
    const sample = [
      { id: 3, name: 'USB-C Cable', description: 'Fast cable', category: 'Electronics', price: 7.99, stock: 10 },
      { id: 1, name: 'Wireless Earbuds', description: 'Bluetooth audio', category: 'Electronics', price: 39.99, stock: 5 },
      { id: 4, name: 'Wireless Mouse', description: 'Compact mouse', category: 'Electronics', price: 14.99, stock: 0 },
      { id: 5, name: 'Cotton T-Shirt', description: 'Crew neck', category: 'Clothing', price: 9.99, stock: 20 },
    ];

    assert.deepEqual(computeCatalogView([], {}), []);
    assert.deepEqual(
      computeCatalogView(sample, { sort: 'default' }).map((p) => p.id),
      [1, 3, 4, 5]
    );
    assert.deepEqual(
      computeCatalogView(sample, { category: 'Electronics', inStockOnly: true, sort: 'price-desc' }).map((p) => p.id),
      [1, 3]
    );
    assert.deepEqual(
      computeCatalogView(sample, { search: 'wireless', sort: 'name-asc' }).map((p) => p.id),
      [1, 4]
    );
    assert.deepEqual(
      computeCatalogView(sample, { sort: 'price-asc' }).map((p) => p.id),
      [3, 5, 4, 1]
    );
  });

  it('configures Baseline and Optimised profiles distinctly', () => {
    assert.equal(baselineProfile.PERF_PROFILE, 'baseline');
    assert.equal(baselineProfile.IMAGE_LOADING, 'eager');
    assert.equal(baselineProfile.IMAGE_DECODING, 'sync');
    assert.notEqual(baselineProfile.useCatalogMemo, useMemo);

    let calls = 0;
    const val = baselineProfile.useCatalogMemo(() => {
      calls += 1;
      return 42;
    }, []);
    assert.equal(val, 42);
    assert.equal(calls, 1);

    assert.equal(optimisedProfile.PERF_PROFILE, 'optimised');
    assert.equal(optimisedProfile.IMAGE_LOADING, 'lazy');
    assert.equal(optimisedProfile.IMAGE_DECODING, 'async');
    assert.equal(optimisedProfile.useCatalogMemo, useMemo);
  });

  it('exports all 8 routes as React.lazy wrappers in routes.optimised.js', () => {
    const expectedRoutes = ['Home', 'Products', 'ProductDetail', 'Cart', 'Login', 'Register', 'Checkout', 'Orders'];
    const lazySymbol = Symbol.for('react.lazy');
    for (const key of expectedRoutes) {
      assert.ok(optimisedRoutes[key], `Missing route ${key}`);
      assert.equal(optimisedRoutes[key].$$typeof, lazySymbol);
    }
  });
});
