import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { IncomingMessage, ServerResponse } from 'node:http';
import { PassThrough } from 'node:stream';
import express from 'express';
import cors from 'cors';

import productRoutes from '../server/routes/products.js';
import authRoutes from '../server/routes/auth.js';
import orderRoutes from '../server/routes/orders.js';
import healthRoutes from '../server/routes/health.js';
import datasetRoutes from '../server/routes/dataset.js';
import { resetDBCache } from '../server/db.js';

function createTestApp() {
  const app = express();
  app.use(cors());
  app.use(express.json({ limit: '1mb' }));

  app.use('/api/products', productRoutes);
  app.use('/api/auth', authRoutes);
  app.use('/api/orders', orderRoutes);
  app.use('/api/health', healthRoutes);
  app.use('/api/dataset', datasetRoutes);

  app.use('/api/*path', (req, res) => {
    res.status(404).json({ error: `API endpoint not found: ${req.method} ${req.originalUrl}` });
  });

  app.use((err, req, res, _next) => {
    res.status(500).json({ error: 'An unexpected server error occurred.' });
  });

  return app;
}

function dispatch(app, path, options = {}) {
  return new Promise((resolve, reject) => {
    const socket = new PassThrough();
    socket.remoteAddress = '127.0.0.1';

    const req = new IncomingMessage(socket);
    req.method = options.method || 'GET';
    req.url = path;

    const rawBody = options.body !== undefined ? String(options.body) : null;
    const headers = {};
    for (const [k, v] of Object.entries(options.headers || {})) {
      headers[k.toLowerCase()] = v;
    }
    if (rawBody !== null) {
      if (!headers['content-type']) headers['content-type'] = 'application/json';
      if (!headers['content-length']) headers['content-length'] = String(Buffer.byteLength(rawBody));
    }
    req.headers = headers;

    const res = new ServerResponse(req);
    const chunks = [];

    res.write = (chunk) => {
      if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      return true;
    };

    res.end = (chunk) => {
      if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      const text = Buffer.concat(chunks).toString('utf-8');
      res.emit('finish');
      try {
        resolve({ status: res.statusCode, body: text ? JSON.parse(text) : null });
      } catch (err) {
        reject(new Error(`Invalid JSON response (${res.statusCode}): ${text}`));
      }
      return res;
    };

    app(req, res);

    if (rawBody !== null) {
      req.push(rawBody);
    }
    req.push(null);
  });
}

describe('API Integration Tests (isolated Express app + temp DB)', () => {
  let app;
  let tempDir;
  let originalDbPath;
  let demoToken;

  before(async () => {
    tempDir = await mkdtemp(join(tmpdir(), 'perfcart-api-test-'));
    originalDbPath = process.env.PERFCART_DB_PATH;
    process.env.PERFCART_DB_PATH = join(tempDir, 'db.json');
    await resetDBCache();
    app = createTestApp();
  });

  after(async () => {
    if (originalDbPath === undefined) delete process.env.PERFCART_DB_PATH;
    else process.env.PERFCART_DB_PATH = originalDbPath;
    await resetDBCache();
    await rm(tempDir, { recursive: true, force: true });
  });

  function apiFetch(path, options = {}) {
    return dispatch(app, path, options);
  }

  it('GET /api/health returns healthy status and DB telemetry', async () => {
    const { status, body } = await apiFetch('/api/health');
    assert.equal(status, 200);
    assert.equal(body.status, 'healthy');
    assert.equal(body.database.status, 'connected');
    assert.equal(body.database.totalProducts, 24);
    assert.ok(body.memory && body.memory.rss);
  });

  it('GET /api/products supports listing, filtering, sorting, and pagination', async () => {
    const all = await apiFetch('/api/products');
    assert.equal(all.status, 200);
    assert.equal(all.body.products.length, 24);

    const filtered = await apiFetch('/api/products?category=Books&inStock=true&sort=price-desc');
    assert.equal(filtered.status, 200);
    assert.equal(filtered.body.products.length, 3);
    assert.ok(filtered.body.products[0].price >= filtered.body.products[1].price);

    const searched = await apiFetch('/api/products?q=earbuds');
    assert.equal(searched.status, 200);
    assert.equal(searched.body.products.length, 1);
    assert.equal(searched.body.products[0].id, 1);

    const paged = await apiFetch('/api/products?page=2&limit=5');
    assert.equal(paged.status, 200);
    assert.equal(paged.body.products.length, 5);
    assert.equal(paged.body.pagination.page, 2);
  });

  it('GET /api/products/categories/all and /deals/flash return expected subsets', async () => {
    const cats = await apiFetch('/api/products/categories/all');
    assert.equal(cats.status, 200);
    assert.deepEqual(cats.body.categories, [
      'Electronics',
      'Clothing',
      'Home',
      'Sports',
      'Books',
      'Accessories',
    ]);

    const deals = await apiFetch('/api/products/deals/flash?count=3');
    assert.equal(deals.status, 200);
    assert.equal(deals.body.deals.length, 3);
    assert.ok(deals.body.deals.every((d) => d.stock > 0 && d.originalPrice > d.price));
  });

  it('GET /api/products/:id returns product or 404 when missing', async () => {
    const found = await apiFetch('/api/products/1');
    assert.equal(found.status, 200);
    assert.equal(found.body.product.name, 'Wireless Earbuds');

    const missing = await apiFetch('/api/products/99999');
    assert.equal(missing.status, 404);
    assert.equal(missing.body.error, 'Product not found.');
  });

  it('POST /api/auth/login validates inputs and authenticates demo user', async () => {
    const badReq = await apiFetch('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'demo@perfcart.test' }),
    });
    assert.equal(badReq.status, 400);

    const wrongPass = await apiFetch('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'demo@perfcart.test', password: 'WrongPassword' }),
    });
    assert.equal(wrongPass.status, 401);

    const unknownUser = await apiFetch('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'nobody@perfcart.test', password: 'Demo123!' }),
    });
    assert.equal(unknownUser.status, 401);

    const login = await apiFetch('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'demo@perfcart.test', password: 'Demo123!' }),
    });
    assert.equal(login.status, 200);
    assert.ok(login.body.token);
    assert.equal(login.body.user.userId, 'demo-user-001');
    demoToken = login.body.token;
  });

  it('GET /api/auth/me requires Bearer token and returns user profile', async () => {
    const unauth = await apiFetch('/api/auth/me');
    assert.equal(unauth.status, 401);

    const me = await apiFetch('/api/auth/me', {
      headers: { Authorization: `Bearer ${demoToken}` },
    });
    assert.equal(me.status, 200);
    assert.equal(me.body.user.email, 'demo@perfcart.test');
  });

  it('POST /api/auth/register enforces validation, prevents duplicates, and creates account', async () => {
    const shortPw = await apiFetch('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ name: 'Test', email: 'new@perfcart.test', password: '123' }),
    });
    assert.equal(shortPw.status, 400);

    const dup = await apiFetch('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ name: 'Dup', email: 'demo@perfcart.test', password: 'Password123' }),
    });
    assert.equal(dup.status, 409);

    const created = await apiFetch('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ name: 'Jane Doe', email: 'jane@perfcart.test', password: 'Password123' }),
    });
    assert.equal(created.status, 201);
    assert.ok(created.body.token);
    assert.equal(created.body.user.email, 'jane@perfcart.test');
  });

  it('Orders API enforces auth, creates orders, decrements stock, and isolates user orders', async () => {
    const unauth = await apiFetch('/api/orders');
    assert.equal(unauth.status, 401);

    const list = await apiFetch('/api/orders', {
      headers: { Authorization: `Bearer ${demoToken}` },
    });
    assert.equal(list.status, 200);
    assert.equal(list.body.orders.length, 1);
    assert.equal(list.body.orders[0].orderId, 'DEMO-482915');

    const emptyOrder = await apiFetch('/api/orders', {
      method: 'POST',
      headers: { Authorization: `Bearer ${demoToken}` },
      body: JSON.stringify({ items: [], total: 10 }),
    });
    assert.equal(emptyOrder.status, 400);

    const invalidTotal = await apiFetch('/api/orders', {
      method: 'POST',
      headers: { Authorization: `Bearer ${demoToken}` },
      body: JSON.stringify({ items: [{ id: 1, name: 'Wireless Earbuds', price: 39.99, quantity: 1 }], total: 0 }),
    });
    assert.equal(invalidTotal.status, 400);

    const outOfStock = await apiFetch('/api/orders', {
      method: 'POST',
      headers: { Authorization: `Bearer ${demoToken}` },
      body: JSON.stringify({
        items: [{ id: 4, name: 'Wireless Mouse', price: 14.99, quantity: 1 }],
        total: 14.99,
      }),
    });
    assert.equal(outOfStock.status, 400);
    assert.match(outOfStock.body.error, /Insufficient stock/);

    const created = await apiFetch('/api/orders', {
      method: 'POST',
      headers: { Authorization: `Bearer ${demoToken}` },
      body: JSON.stringify({
        items: [{ id: 2, name: 'Portable Speaker', price: 29.99, quantity: 2 }],
        total: 59.98,
        shippingAddress: '221B Baker Street',
      }),
    });
    assert.equal(created.status, 201);
    assert.ok(created.body.order.orderId.startsWith('PERF-'));

    const speaker = await apiFetch('/api/products/2');
    assert.equal(speaker.body.product.stock, 12);

    const fetchedOrder = await apiFetch(`/api/orders/${created.body.order.orderId}`, {
      headers: { Authorization: `Bearer ${demoToken}` },
    });
    assert.equal(fetchedOrder.status, 200);
    assert.equal(fetchedOrder.body.order.total, 59.98);

    const missingOrder = await apiFetch('/api/orders/NON-EXISTENT', {
      headers: { Authorization: `Bearer ${demoToken}` },
    });
    assert.equal(missingOrder.status, 404);
  });

  it('GET /api/dataset & POST /api/dataset configure reproducible 24/1000/10000 datasets', async () => {
    const initialCfg = await apiFetch('/api/dataset');
    assert.equal(initialCfg.status, 200);
    assert.equal(initialCfg.body.datasetSize, 24);
    assert.deepEqual(initialCfg.body.allowedSizes, [24, 1000, 10000]);

    const invalid = await apiFetch('/api/dataset', {
      method: 'POST',
      body: JSON.stringify({ size: 500 }),
    });
    assert.equal(invalid.status, 400);

    const set1000 = await apiFetch('/api/dataset', {
      method: 'POST',
      body: JSON.stringify({ size: 1000 }),
    });
    assert.equal(set1000.status, 200);
    assert.equal(set1000.body.totalProducts, 1000);

    const page125 = await apiFetch('/api/products?limit=8&page=125');
    assert.equal(page125.status, 200);
    assert.equal(page125.body.products.length, 8);
    assert.equal(page125.body.pagination.totalPages, 125);

    const set10000 = await apiFetch('/api/dataset', {
      method: 'POST',
      body: JSON.stringify({ size: 10000 }),
    });
    assert.equal(set10000.status, 200);
    assert.equal(set10000.body.totalProducts, 10000);

    const item10000 = await apiFetch('/api/products/10000');
    assert.equal(item10000.status, 200);
    assert.equal(item10000.body.product.id, 10000);
    assert.ok(item10000.body.product.image.startsWith('/images/products/'));

    // Restore default 24
    const restore = await apiFetch('/api/dataset', {
      method: 'POST',
      body: JSON.stringify({ size: 24 }),
    });
    assert.equal(restore.status, 200);
    assert.equal(restore.body.totalProducts, 24);
  });

  it('returns 404 JSON for unknown /api routes', async () => {
    const res = await apiFetch('/api/nonexistent/route');
    assert.equal(res.status, 404);
    assert.match(res.body.error, /API endpoint not found/);
  });
});
