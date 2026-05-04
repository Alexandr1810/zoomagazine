const express = require('express');
const router = express.Router();
const pool = require('../db');
const { requireAuth, ROLE_ADMIN, ROLE_MANAGER, ROLE_CLIENT } = require('../middleware/auth');

// GET /api/orders
router.get('/', requireAuth([ROLE_MANAGER, ROLE_ADMIN]), async (req, res) => {
  try {
    const { search = '', sort = 'desc', status = '' } = req.query;
    let query = `
      SELECT o.id, o.status, o.created_at, o.delivery_date,
             u.full_name AS client_name,
             pp.address AS pickup_address,
             p.name AS product_name,
             oi.quantity,
             ROUND(oi.price_at_moment * (1 - oi.discount / 100.0), 2) AS total_price
      FROM orders o
      LEFT JOIN users u ON o.user_id = u.id
      LEFT JOIN pickup_point pp ON o.pickup_point_id = pp.id
      LEFT JOIN order_items oi ON oi.order_id = o.id
      LEFT JOIN products p ON oi.product_id = p.id
      WHERE 1=1
    `;
    const params = [];
    let idx = 1;

    if (search) {
      const sp = `%${search}%`;
      query += ` AND (u.full_name ILIKE $${idx} OR p.name ILIKE $${idx+1} OR CAST(o.id AS TEXT) ILIKE $${idx+2})`;
      params.push(sp, sp, sp);
      idx += 3;
    }
    if (status) {
      query += ` AND o.status = $${idx}`;
      params.push(status);
      idx++;
    }
    query += ` ORDER BY o.created_at ${sort === 'asc' ? 'ASC' : 'DESC'}`;

    const result = await pool.query(query, params);
    res.json({ orders: result.rows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Ошибка базы данных' });
  }
});

// GET /api/orders/:id
router.get('/:id', requireAuth([ROLE_ADMIN]), async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT o.id, o.status, o.created_at, o.delivery_date,
              o.user_id, o.pickup_point_id,
              u.full_name, pp.address,
              oi.product_id, oi.quantity,
              p.name AS product_name
       FROM orders o
       LEFT JOIN users u ON o.user_id = u.id
       LEFT JOIN pickup_point pp ON o.pickup_point_id = pp.id
       LEFT JOIN order_items oi ON oi.order_id = o.id
       LEFT JOIN products p ON oi.product_id = p.id
       WHERE o.id = $1`,
      [req.params.id]
    );
    if (!result.rows.length) return res.status(404).json({ error: 'Заказ не найден' });

    const pickups = await pool.query('SELECT id, address FROM pickup_point ORDER BY id');
    res.json({ order: result.rows[0], pickup_points: pickups.rows });
  } catch (err) {
    res.status(500).json({ error: 'Ошибка базы данных' });
  }
});

// PUT /api/orders/:id
router.put('/:id', requireAuth([ROLE_ADMIN]), async (req, res) => {
  const client = await pool.connect();
  try {
    const { id } = req.params;
    const { status, pickup_point_id, delivery_date } = req.body;

    const VALID_STATUSES = ['размещено', 'подтверждено', 'доставлено', 'отменено'];
    const errors = [];
    if (!VALID_STATUSES.includes(status)) errors.push('Выберите корректный статус заказа');
    if (!pickup_point_id) errors.push('Выберите пункт выдачи');
    if (delivery_date) {
      const today = new Date().toISOString().split('T')[0];
      if (delivery_date < today) errors.push('Дата поставки не может быть раньше сегодняшнего дня');
    }
    if (errors.length) return res.status(400).json({ errors });

    // Get current order
    const orderRes = await client.query('SELECT status FROM orders WHERE id = $1', [id]);
    if (!orderRes.rows.length) return res.status(404).json({ error: 'Заказ не найден' });

    if (orderRes.rows[0].status === 'отменено') {
      return res.status(400).json({ error: 'Отменённый заказ не может быть изменён.' });
    }

    const current_status = orderRes.rows[0].status;
    const active = ['размещено', 'подтверждено'];

    await client.query('BEGIN');

    const items = await client.query(
      'SELECT product_id, quantity FROM order_items WHERE order_id = $1', [id]
    );

    if (status === 'отменено' && active.includes(current_status)) {
      for (const item of items.rows) {
        await client.query('UPDATE products SET stock = stock + $1 WHERE id = $2', [item.quantity, item.product_id]);
      }
    } else if (current_status === 'отменено' && active.includes(status)) {
      for (const item of items.rows) {
        await client.query('UPDATE products SET stock = stock - $1 WHERE id = $2', [item.quantity, item.product_id]);
      }
    }

    await client.query(
      'UPDATE orders SET status=$1, pickup_point_id=$2, delivery_date=$3 WHERE id=$4',
      [status, parseInt(pickup_point_id), delivery_date || null, id]
    );

    await client.query('COMMIT');
    res.json({ ok: true, message: 'Заказ успешно обновлён' });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error(err);
    res.status(500).json({ error: 'Ошибка при обновлении заказа' });
  } finally {
    client.release();
  }
});

// DELETE /api/orders/:id
router.delete('/:id', requireAuth([ROLE_ADMIN]), async (req, res) => {
  const client = await pool.connect();
  try {
    const { id } = req.params;
    const orderRes = await client.query('SELECT status FROM orders WHERE id = $1', [id]);
    if (!orderRes.rows.length) return res.status(404).json({ error: 'Заказ не найден' });

    const current_status = orderRes.rows[0].status;
    await client.query('BEGIN');

    let stock_msg = '';
    if (!['доставлено', 'отменено'].includes(current_status)) {
      const items = await client.query(
        'SELECT product_id, quantity FROM order_items WHERE order_id = $1', [id]
      );
      for (const item of items.rows) {
        await client.query('UPDATE products SET stock = stock + $1 WHERE id = $2', [item.quantity, item.product_id]);
      }
      stock_msg = ', товары возвращены на склад';
    }

    await client.query('DELETE FROM orders WHERE id = $1', [id]);
    await client.query('COMMIT');
    res.json({ ok: true, message: `Заказ успешно удалён${stock_msg}` });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error(err);
    res.status(500).json({ error: 'Ошибка при удалении заказа' });
  } finally {
    client.release();
  }
});

// POST /api/orders/place/:productId  — client places order
router.post('/place/:productId', requireAuth([ROLE_CLIENT]), async (req, res) => {
  const client = await pool.connect();
  try {
    const { productId } = req.params;
    const { pickup_point_id, delivery_date, quantity } = req.body;

    const prodRes = await client.query(
      `SELECT p.id, p.name, p.price, p.discount, p.stock, p.unit, p.image_path, c.name AS category
       FROM products p LEFT JOIN categories c ON p.category_id = c.id WHERE p.id = $1`,
      [productId]
    );
    if (!prodRes.rows.length) return res.status(404).json({ error: 'Товар не найден' });
    const product = prodRes.rows[0];

    if (product.stock === 0) return res.status(400).json({ error: 'Товар отсутствует на складе' });

    const errors = [];
    if (!pickup_point_id) errors.push('Выберите пункт выдачи');
    const today = new Date().toISOString().split('T')[0];
    if (!delivery_date) {
      errors.push('Укажите желаемую дату доставки');
    } else if (delivery_date < today) {
      errors.push('Дата доставки не может быть раньше сегодняшнего дня');
    }
    const qty = parseInt(quantity);
    if (isNaN(qty) || qty < 1) errors.push('Количество должно быть не менее 1');
    if (qty > product.stock) errors.push(`На складе доступно только ${product.stock} ${product.unit}`);
    if (errors.length) return res.status(400).json({ errors });

    await client.query('BEGIN');

    const orderRes = await client.query(
      `INSERT INTO orders (user_id, status, pickup_point_id, created_at, delivery_date)
       VALUES ($1, 'размещено', $2, $3, $4) RETURNING id`,
      [req.session.user.id, parseInt(pickup_point_id), today, delivery_date]
    );
    const order_id = orderRes.rows[0].id;

    const final_price = parseFloat(product.price) * (1 - parseFloat(product.discount) / 100);
    await client.query(
      `INSERT INTO order_items (order_id, product_id, quantity, price_at_moment, discount)
       VALUES ($1, $2, $3, $4, $5)`,
      [order_id, productId, qty, Math.round(final_price * 100) / 100, product.discount]
    );

    await client.query('UPDATE products SET stock = stock - $1 WHERE id = $2', [qty, productId]);

    await client.query('COMMIT');
    res.json({ ok: true, message: `Заказ №${order_id} успешно оформлен! Ожидайте доставки.`, order_id });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error(err);
    res.status(500).json({ error: 'Ошибка при создании заказа' });
  } finally {
    client.release();
  }
});

// GET /api/orders/pickup-points
router.get('/pickup-points/list', requireAuth([ROLE_CLIENT, ROLE_ADMIN]), async (req, res) => {
  try {
    const result = await pool.query('SELECT id, address FROM pickup_point ORDER BY id');
    res.json({ pickup_points: result.rows });
  } catch (err) {
    res.status(500).json({ error: 'Ошибка базы данных' });
  }
});

module.exports = router;
