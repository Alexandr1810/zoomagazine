const express = require('express');
const router = express.Router();
const multer = require('multer');
const sharp = require('sharp');
const path = require('path');
const fs = require('fs');
const { v4: uuidv4 } = require('crypto');
const pool = require('../db');
const { requireAuth, ROLE_MANAGER, ROLE_ADMIN, ROLE_GUEST, ROLE_CLIENT } = require('../middleware/auth');

// Папка для загрузок
const UPLOAD_DIR = path.join(__dirname, '..', 'uploads');
if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const storage = multer.memoryStorage();
const upload = multer({
  storage,
  fileFilter: (req, file, cb) => {
    const allowed = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
    cb(null, allowed.includes(file.mimetype));
  },
});

function generateUUID() {
  return require('crypto').randomBytes(16).toString('hex');
}

async function saveImage(buffer, mimetype) {
  const ext = mimetype.split('/')[1].replace('jpeg', 'jpg');
  const filename = `${generateUUID()}.${ext}`;
  const dest = path.join(UPLOAD_DIR, filename);
  await sharp(buffer)
    .resize(300, 200, { fit: 'inside', withoutEnlargement: true })
    .toFile(dest);
  return `uploads/${filename}`;
}

function deleteImage(imagePath) {
  if (!imagePath || !imagePath.startsWith('uploads/')) return;
  const full = path.join(__dirname, '..', imagePath);
  if (fs.existsSync(full)) fs.unlinkSync(full);
}

// GET /api/products
router.get('/', requireAuth(), async (req, res) => {
  try {
    const { user } = req.session;
    const { search = '', sort = '', supplier = '' } = req.query;

    let query = `
      SELECT p.id, p.sku, p.name, p.description, p.unit, p.price,
             p.discount, p.stock, p.image_path,
             c.name AS category_name,
             m.name AS manufacturer_name,
             s.name AS supplier_name
      FROM products p
      LEFT JOIN categories c ON p.category_id = c.id
      LEFT JOIN manufacturers m ON p.manufacturer_id = m.id
      LEFT JOIN suppliers s ON p.suppliers_id = s.id
      WHERE 1=1
    `;
    const params = [];
    let idx = 1;

    if (search && [ROLE_MANAGER, ROLE_ADMIN].includes(user.role)) {
      const sp = `%${search}%`;
      query += ` AND (p.name ILIKE $${idx} OR p.description ILIKE $${idx+1} OR p.sku ILIKE $${idx+2} OR c.name ILIKE $${idx+3} OR m.name ILIKE $${idx+4} OR s.name ILIKE $${idx+5})`;
      params.push(sp, sp, sp, sp, sp, sp);
      idx += 6;
    }

    if (supplier && [ROLE_MANAGER, ROLE_ADMIN].includes(user.role)) {
      query += ` AND s.name = $${idx}`;
      params.push(supplier);
      idx++;
    }

    if (sort === 'asc') query += ' ORDER BY p.stock ASC';
    else if (sort === 'desc') query += ' ORDER BY p.stock DESC';
    else query += ' ORDER BY p.id';

    const result = await pool.query(query, params);

    const suppliersResult = await pool.query('SELECT name FROM suppliers ORDER BY name');

    res.json({
      products: result.rows,
      suppliers: suppliersResult.rows.map(r => r.name),
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Ошибка базы данных' });
  }
});

// GET /api/products/form-data (categories & manufacturers for add/edit form)
router.get('/form-data', requireAuth([ROLE_ADMIN]), async (req, res) => {
  try {
    const cats = await pool.query('SELECT id, name FROM categories ORDER BY name');
    const mans = await pool.query('SELECT id, name FROM manufacturers ORDER BY name');
    res.json({ categories: cats.rows, manufacturers: mans.rows });
  } catch (err) {
    res.status(500).json({ error: 'Ошибка базы данных' });
  }
});

// GET /api/products/:id
router.get('/:id', requireAuth([ROLE_ADMIN, ROLE_CLIENT]), async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT p.id, p.sku, p.name, p.description, p.unit, p.price,
              p.discount, p.stock, p.image_path,
              p.category_id, p.manufacturer_id, p.suppliers_id,
              s.name AS supplier_name,
              c.name AS category_name
       FROM products p
       LEFT JOIN suppliers s ON p.suppliers_id = s.id
       LEFT JOIN categories c ON p.category_id = c.id
       WHERE p.id = $1`,
      [req.params.id]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Товар не найден' });

    // reserved qty
    const res2 = await pool.query(
      `SELECT COALESCE(SUM(oi.quantity), 0) AS reserved
       FROM order_items oi JOIN orders o ON oi.order_id = o.id
       WHERE oi.product_id = $1 AND o.status NOT IN ('доставлено', 'отменено')`,
      [req.params.id]
    );
    res.json({ product: result.rows[0], reserved_qty: parseInt(res2.rows[0].reserved) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Ошибка базы данных' });
  }
});

// POST /api/products
router.post('/', requireAuth([ROLE_ADMIN]), upload.single('image'), async (req, res) => {
  try {
    const { name, description, category, manufacturer, supplier, unit, price, discount, stock } = req.body;

    const errors = validateProduct(req.body);
    if (errors.length) return res.status(400).json({ errors });

    // Resolve category_id
    const catResult = await pool.query('SELECT id FROM categories WHERE name = $1', [category]);
    const category_id = catResult.rows[0]?.id || null;

    const manResult = await pool.query('SELECT id FROM manufacturers WHERE name = $1', [manufacturer]);
    const manufacturer_id = manResult.rows[0]?.id || null;

    let supplier_id = null;
    if (supplier?.trim()) {
      await pool.query('INSERT INTO suppliers(name) VALUES($1) ON CONFLICT(name) DO NOTHING', [supplier.trim()]);
      const supResult = await pool.query('SELECT id FROM suppliers WHERE name = $1', [supplier.trim()]);
      supplier_id = supResult.rows[0]?.id || null;
    }

    let image_path = null;
    if (req.file) {
      image_path = await saveImage(req.file.buffer, req.file.mimetype);
    }

    // Auto SKU
    const skuResult = await pool.query("SELECT MAX(CAST(sku AS INTEGER)) FROM products WHERE sku ~ '^[0-9]+$'");
    const next_sku = String((skuResult.rows[0].max || 0) + 1);

    await pool.query(
      `INSERT INTO products (sku, name, description, category_id, manufacturer_id, suppliers_id, unit, price, discount, stock, image_path)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
      [next_sku, name.trim(), description?.trim() || '', category_id, manufacturer_id, supplier_id,
       unit?.trim() || '', parseFloat(price), parseFloat(discount || 0), parseInt(stock), image_path]
    );

    res.json({ ok: true, message: 'Товар успешно добавлен' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Ошибка при добавлении товара' });
  }
});

// PUT /api/products/:id
router.put('/:id', requireAuth([ROLE_ADMIN]), upload.single('image'), async (req, res) => {
  try {
    const { id } = req.params;
    const { name, description, category, manufacturer, supplier, unit, price, discount, stock } = req.body;

    const errors = validateProduct(req.body);
    if (errors.length) return res.status(400).json({ errors });

    // Check reserved qty
    const resResult = await pool.query(
      `SELECT COALESCE(SUM(oi.quantity), 0) AS reserved
       FROM order_items oi JOIN orders o ON oi.order_id = o.id
       WHERE oi.product_id = $1 AND o.status NOT IN ('доставлено', 'отменено')`,
      [id]
    );
    const reserved_qty = parseInt(resResult.rows[0].reserved);
    if (parseInt(stock) < reserved_qty) {
      return res.status(400).json({
        errors: [`Нельзя установить количество ${stock} шт. — в активных заказах зарезервировано ${reserved_qty} шт.`]
      });
    }

    const catResult = await pool.query('SELECT id FROM categories WHERE name = $1', [category]);
    const category_id = catResult.rows[0]?.id || null;

    const manResult = await pool.query('SELECT id FROM manufacturers WHERE name = $1', [manufacturer]);
    const manufacturer_id = manResult.rows[0]?.id || null;

    let supplier_id = null;
    if (supplier?.trim()) {
      await pool.query('INSERT INTO suppliers(name) VALUES($1) ON CONFLICT(name) DO NOTHING', [supplier.trim()]);
      const supResult = await pool.query('SELECT id FROM suppliers WHERE name = $1', [supplier.trim()]);
      supplier_id = supResult.rows[0]?.id || null;
    }

    // Get current image
    const curImg = await pool.query('SELECT image_path FROM products WHERE id = $1', [id]);
    let image_path = curImg.rows[0]?.image_path || null;

    if (req.file) {
      deleteImage(image_path);
      image_path = await saveImage(req.file.buffer, req.file.mimetype);
    }

    await pool.query(
      `UPDATE products SET name=$1, description=$2, category_id=$3, manufacturer_id=$4,
       suppliers_id=$5, unit=$6, price=$7, discount=$8, stock=$9, image_path=$10
       WHERE id=$11`,
      [name.trim(), description?.trim() || '', category_id, manufacturer_id, supplier_id,
       unit?.trim() || '', parseFloat(price), parseFloat(discount || 0), parseInt(stock), image_path, id]
    );

    res.json({ ok: true, message: 'Товар успешно обновлён' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Ошибка при обновлении товара' });
  }
});

// DELETE /api/products/:id
router.delete('/:id', requireAuth([ROLE_ADMIN]), async (req, res) => {
  try {
    const { id } = req.params;
    const inOrders = await pool.query('SELECT COUNT(*) FROM order_items WHERE product_id = $1', [id]);
    if (parseInt(inOrders.rows[0].count) > 0) {
      return res.status(400).json({ error: 'Невозможно удалить товар: он присутствует в заказах.' });
    }
    const img = await pool.query('SELECT image_path FROM products WHERE id = $1', [id]);
    deleteImage(img.rows[0]?.image_path);
    await pool.query('DELETE FROM products WHERE id = $1', [id]);
    res.json({ ok: true, message: 'Товар успешно удалён' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Ошибка при удалении товара' });
  }
});

function validateProduct(body) {
  const errors = [];
  const { name, price, discount, stock } = body;
  if (!name?.trim()) errors.push('Наименование товара не может быть пустым');
  const p = parseFloat(price);
  if (isNaN(p) || p < 0) errors.push('Цена должна быть числом ≥ 0');
  const d = parseFloat(discount || 0);
  if (isNaN(d) || d < 0 || d > 100) errors.push('Скидка должна быть от 0 до 100');
  const s = parseInt(stock);
  if (isNaN(s) || s < 0) errors.push('Количество должно быть целым числом ≥ 0');
  return errors;
}

module.exports = router;
