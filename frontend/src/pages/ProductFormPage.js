import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import { useFlash } from '../context/FlashContext';

function getImageSrc(imagePath) {
  if (!imagePath) return '/static/assets/picture.png';
  if (imagePath.startsWith('uploads/')) return `/static/${imagePath}`;
  return `/static/images/${imagePath.replace('images/', '')}`;
}

export default function ProductFormPage() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const { addFlash } = useFlash();

  const [categories, setCategories] = useState([]);
  const [manufacturers, setManufacturers] = useState([]);
  const [reservedQty, setReservedQty] = useState(0);

  const [form, setForm] = useState({
    name: '',
    description: '',
    category: '',
    manufacturer: '',
    supplier: '',
    unit: 'шт.',
    price: '0.00',
    discount: '0',
    stock: '0',
  });
  const [productId, setProductId] = useState(null);
  const [previewSrc, setPreviewSrc] = useState('/static/assets/picture.png');
  const [imageFile, setImageFile] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    axios.get('/api/products/form-data').then(r => {
      setCategories(r.data.categories);
      setManufacturers(r.data.manufacturers);
    });

    if (isEdit) {
      axios.get(`/api/products/${id}`).then(r => {
        const p = r.data.product;
        setProductId(p.id);
        setReservedQty(r.data.reserved_qty || 0);
        setForm({
          name: p.name || '',
          description: p.description || '',
          category: p.category_name || '',
          manufacturer: p.manufacturer_id ? (manufacturers.find(m => m.id === p.manufacturer_id)?.name || '') : '',
          supplier: p.supplier_name || '',
          unit: p.unit || 'шт.',
          price: String(p.price || '0.00'),
          discount: String(p.discount || '0'),
          stock: String(p.stock || '0'),
        });
        if (p.image_path) setPreviewSrc(getImageSrc(p.image_path));
      });
    }
    // eslint-disable-next-line
  }, [id]);

  // Re-set manufacturer name after categories load
  useEffect(() => {
    if (isEdit && id) {
      axios.get(`/api/products/${id}`).then(r => {
        const p = r.data.product;
        const manName = manufacturers.find(m => m.id === p.manufacturer_id)?.name || '';
        const catName = categories.find(c => c.id === p.category_id)?.name || '';
        setForm(prev => ({
          ...prev,
          category: catName || prev.category,
          manufacturer: manName || prev.manufacturer,
        }));
      });
    }
    // eslint-disable-next-line
  }, [manufacturers, categories]);

  function handleChange(e) {
    const { name, value } = e.target;
    setForm(prev => ({ ...prev, [name]: value }));
  }

  function handleImageChange(e) {
    const file = e.target.files[0];
    if (!file) return;
    setImageFile(file);
    const reader = new FileReader();
    reader.onload = ev => setPreviewSrc(ev.target.result);
    reader.readAsDataURL(file);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    const errors = [];
    if (!form.name.trim()) errors.push('Наименование не может быть пустым');
    const price = parseFloat(form.price);
    if (isNaN(price) || price < 0) errors.push('Цена должна быть числом ≥ 0');
    const discount = parseFloat(form.discount || 0);
    if (isNaN(discount) || discount < 0 || discount > 100) errors.push('Скидка должна быть от 0 до 100');
    const stock = parseInt(form.stock);
    if (isNaN(stock) || stock < 0) errors.push('Количество должно быть целым числом ≥ 0');
    if (errors.length) { errors.forEach(e => addFlash(e, 'error')); return; }

    setLoading(true);
    const fd = new FormData();
    Object.entries(form).forEach(([k, v]) => fd.append(k, v));
    if (imageFile) fd.append('image', imageFile);

    try {
      if (isEdit) {
        await axios.put(`/api/products/${id}`, fd);
      } else {
        await axios.post('/api/products', fd);
      }
      addFlash(isEdit ? 'Товар успешно обновлён' : 'Товар успешно добавлен', 'success');
      navigate('/products');
    } catch (err) {
      const errs = err.response?.data?.errors || [err.response?.data?.error || 'Ошибка'];
      errs.forEach(e => addFlash(e, 'error'));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="main-wrapper">
      <div className="page-header">
        <span>
          6. {isEdit ? 'Редактирование товара' : 'Добавление товара'} (Роль: Администратор)
        </span>
        <span className="user-name-badge">ФИО: {user?.name}</span>
      </div>

      <div className="nav-buttons">
        <Link to="/products" className="btn btn-secondary">← Назад</Link>
        <button onClick={() => logout().then(() => navigate('/'))} className="btn btn-danger" style={{ marginLeft: 'auto' }}>
          Выход
        </button>
      </div>

      <div className="form-card">
        <form onSubmit={handleSubmit} noValidate>

          {/* Фото */}
          <div className="form-group image-upload-group">
            <label>Фото товара:</label>
            <div className="image-preview-wrap">
              <img
                src={previewSrc}
                alt="Фото товара"
                onError={e => { e.target.onerror = null; e.target.src = '/static/assets/picture.png'; }}
              />
            </div>
            <input
              type="file"
              accept="image/*"
              onChange={handleImageChange}
            />
            <small className="hint">Максимальный размер: 300×200 пикселей. Форматы: JPG, PNG, GIF, WebP.</small>
          </div>

          {/* ID (только при редактировании) */}
          {isEdit && (
            <div className="form-group">
              <label>ID товара:</label>
              <input type="text" value={productId || ''} readOnly className="input-readonly" />
            </div>
          )}

          {/* Наименование */}
          <div className="form-group">
            <label htmlFor="name">Наименование: <span className="required">*</span></label>
            <input
              type="text" id="name" name="name"
              placeholder="Введите наименование"
              value={form.name} onChange={handleChange} required
            />
          </div>

          {/* Категория */}
          <div className="form-group">
            <label htmlFor="category">Категория: <span className="required">*</span></label>
            <select id="category" name="category" value={form.category} onChange={handleChange} required>
              <option value="">Выберите категорию ▼</option>
              {categories.map(c => (
                <option key={c.id} value={c.name}>{c.name}</option>
              ))}
            </select>
          </div>

          {/* Описание */}
          <div className="form-group">
            <label htmlFor="description">Описание:</label>
            <textarea id="description" name="description" placeholder="Введите описание товара..."
              value={form.description} onChange={handleChange} />
          </div>

          {/* Производитель */}
          <div className="form-group">
            <label htmlFor="manufacturer">Производитель:</label>
            <select id="manufacturer" name="manufacturer" value={form.manufacturer} onChange={handleChange}>
              <option value="">Выберите производителя ▼</option>
              {manufacturers.map(m => (
                <option key={m.id} value={m.name}>{m.name}</option>
              ))}
            </select>
          </div>

          {/* Поставщик */}
          <div className="form-group">
            <label htmlFor="supplier">Поставщик:</label>
            <input type="text" id="supplier" name="supplier"
              placeholder="Введите поставщика"
              value={form.supplier} onChange={handleChange} />
          </div>

          {/* Цена */}
          <div className="form-group">
            <label htmlFor="price">Цена (₽): <span className="required">*</span></label>
            <input type="number" id="price" name="price" step="0.01" min="0"
              placeholder="0.00" value={form.price} onChange={handleChange} required />
            <small className="hint">Может содержать копейки (например: 199.99). Не может быть отрицательной.</small>
          </div>

          {/* Единица */}
          <div className="form-group">
            <label htmlFor="unit">Единица измерения:</label>
            <input type="text" id="unit" name="unit" placeholder="шт."
              value={form.unit} onChange={handleChange} />
          </div>

          {/* Количество */}
          <div className="form-group">
            <label htmlFor="stock">Количество на складе: <span className="required">*</span></label>
            <input type="number" id="stock" name="stock" min="0" step="1"
              placeholder="0" value={form.stock} onChange={handleChange} required />
            {isEdit && reservedQty > 0 ? (
              <small className="hint hint-warning">
                ⚠ В активных заказах зарезервировано: <strong>{reservedQty} шт.</strong>{' '}
                Новое количество не может быть меньше этого значения.{' '}
                Фактически свободно: <strong>{Math.max(parseInt(form.stock || 0) - reservedQty, 0)} шт.</strong>
              </small>
            ) : (
              <small className="hint">Не может быть отрицательным.</small>
            )}
          </div>

          {/* Скидка */}
          <div className="form-group">
            <label htmlFor="discount">Скидка (%):</label>
            <input type="number" id="discount" name="discount" min="0" max="100" step="0.01"
              placeholder="0" value={form.discount} onChange={handleChange} />
          </div>

          <div className="form-buttons">
            <button type="submit" className="btn btn-accent" disabled={loading}>
              {loading ? 'Сохранение...' : 'Сохранить'}
            </button>
            <Link to="/products" className="btn btn-secondary">Отмена</Link>
          </div>
        </form>
      </div>
    </div>
  );
}
