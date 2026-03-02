const express = require('express');
const path = require('path');
const { Pool } = require('pg');

const app = express();
const PORT = process.env.PORT || 3000;

// Connect using DATABASE_URL injected by Embr (points to the cloned branch database)
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

app.get('/health', async (req, res) => {
  try {
    const result = await pool.query('SELECT current_database() as db, now() as server_time');
    res.json({
      status: 'healthy',
      database: result.rows[0].db,
      serverTime: result.rows[0].server_time,
    });
  } catch (error) {
    res.status(503).json({ status: 'unhealthy', error: error.message });
  }
});

app.get('/api/stats', async (req, res) => {
  try {
    const counts = await pool.query(`
      SELECT
        (SELECT count(*) FROM categories) AS categories,
        (SELECT count(*) FROM products) AS products,
        (SELECT count(*) FROM customers) AS customers,
        (SELECT count(*) FROM orders) AS orders,
        (SELECT count(*) FROM order_items) AS order_items
    `);
    const c = counts.rows[0];
    res.json({
      totalRows: Number(c.categories) + Number(c.products) + Number(c.customers) + Number(c.orders) + Number(c.order_items),
      tables: c,
      database: (await pool.query('SELECT current_database() as db')).rows[0].db,
      source: 'cloned from external database via Embr',
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/products', async (req, res) => {
  try {
    const limit = Math.min(parseInt(req.query.limit) || 20, 100);
    const offset = parseInt(req.query.offset) || 0;
    const result = await pool.query(
      `SELECT p.*, c.name as category_name
       FROM products p LEFT JOIN categories c ON p.category_id = c.id
       ORDER BY p.id LIMIT $1 OFFSET $2`,
      [limit, offset]
    );
    const total = await pool.query('SELECT count(*) FROM products');
    res.json({ items: result.rows, total: Number(total.rows[0].count), limit, offset });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/customers', async (req, res) => {
  try {
    const limit = Math.min(parseInt(req.query.limit) || 20, 100);
    const offset = parseInt(req.query.offset) || 0;
    const result = await pool.query(
      'SELECT * FROM customers ORDER BY id LIMIT $1 OFFSET $2',
      [limit, offset]
    );
    const total = await pool.query('SELECT count(*) FROM customers');
    res.json({ items: result.rows, total: Number(total.rows[0].count), limit, offset });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/orders', async (req, res) => {
  try {
    const limit = Math.min(parseInt(req.query.limit) || 20, 100);
    const offset = parseInt(req.query.offset) || 0;
    const result = await pool.query(
      `SELECT o.*, c.first_name, c.last_name, c.email
       FROM orders o JOIN customers c ON o.customer_id = c.id
       ORDER BY o.ordered_at DESC LIMIT $1 OFFSET $2`,
      [limit, offset]
    );
    const total = await pool.query('SELECT count(*) FROM orders');
    res.json({ items: result.rows, total: Number(total.rows[0].count), limit, offset });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/orders/:id/items', async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT oi.*, p.name as product_name, p.sku
       FROM order_items oi JOIN products p ON oi.product_id = p.id
       WHERE oi.order_id = $1 ORDER BY oi.id`,
      [req.params.id]
    );
    res.json({ items: result.rows });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Embr External DB Test App running on port ${PORT}`);
  console.log(`DATABASE_URL: ${process.env.DATABASE_URL ? '(configured)' : '(not set)'}`);
});
