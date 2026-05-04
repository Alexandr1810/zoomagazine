import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import { useFlash } from '../context/FlashContext';

function getImageSrc(imagePath) {
  if (!imagePath) return '/static/assets/picture.png';
  if (imagePath.startsWith('uploads/')) return `/static/${imagePath}`;
  return `/static/images/${imagePath.replace('images/', '')}`;
}

export default function OrderPlacePage() {
  const { productId } = useParams();
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const { addFlash } = useFlash();

  const [product, setProduct] = useState(null);
  const [pickupPoints, setPickupPoints] = useState([]);
  const [form, setForm] = useState({ quantity: '1', pickup_point_id: '', delivery_date: '' });
  const [loading, setLoading] = useState(false);
  const today = new Date().toISOString().split('T')[0];

  useEffect(() => {
    axios.get(`/api/products/${productId}`).then(r => {
      const p = r.data.product;
      if (p.stock === 0) {
        addFlash('Товар отсутствует на складе', 'error');
        navigate('/products');
        return;
      }
      setProduct(p);
    }).catch(() => {
      addFlash('Товар не найден', 'error');
      navigate('/products');
    });

    axios.get('/api/orders/pickup-points/list').then(r => {
      setPickupPoints(r.data.pickup_points);
    });
  }, [productId]); // eslint-disable-line

  function handleChange(e) {
    const { name, value } = e.target;
    setForm(prev => ({ ...prev, [name]: value }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    const errors = [];
    if (!form.pickup_point_id) errors.push('Выберите пункт выдачи');
    if (!form.delivery_date) {
      errors.push('Укажите дату доставки');
    } else if (form.delivery_date < today) {
      errors.push('Дата доставки не может быть раньше сегодняшнего дня');
    }
    const qty = parseInt(form.quantity);
    if (isNaN(qty) || qty < 1) errors.push('Количество должно быть не менее 1');
    if (product && qty > product.stock) errors.push(`На складе доступно только ${product.stock} ${product.unit}`);
    if (errors.length) { errors.forEach(e => addFlash(e, 'error')); return; }

    setLoading(true);
    try {
      const r = await axios.post(`/api/orders/place/${productId}`, form);
      addFlash(r.data.message, 'success');
      navigate('/products');
    } catch (err) {
      const errs = err.response?.data?.errors || [err.response?.data?.error || 'Ошибка при оформлении заказа'];
      errs.forEach(e => addFlash(e, 'error'));
    } finally {
      setLoading(false);
    }
  }

  if (!product) return <div style={{ padding: 40, textAlign: 'center' }}>Загрузка...</div>;

  const hasDiscount = parseFloat(product.discount) > 0;
  const finalPrice = (parseFloat(product.price) * (1 - parseFloat(product.discount) / 100)).toFixed(2);

  return (
    <div className="main-wrapper">
      <div className="page-header">
        <span>Оформление заказа (Роль: Авторизованный клиент)</span>
        <span className="user-name-badge">ФИО: {user?.name}</span>
      </div>

      <div className="nav-buttons">
        <Link to="/products" className="btn btn-secondary">← Назад к товарам</Link>
        <button onClick={() => logout().then(() => navigate('/'))} className="btn btn-danger" style={{ marginLeft: 'auto' }}>
          Выход
        </button>
      </div>

      <div className="form-card">
        {/* Карточка товара */}
        <div className="order-product-preview">
          <div className="product-image-wrap" style={{ width: 120, height: 90, flexShrink: 0 }}>
            <img
              src={getImageSrc(product.image_path)}
              alt={product.name}
              className="product-img"
              onError={e => { e.target.onerror = null; e.target.src = '/static/assets/picture.png'; }}
            />
          </div>
          <div style={{ padding: '0 16px' }}>
            <p><strong>{product.name}</strong></p>
            <p>Категория: {product.category || '—'}</p>
            {hasDiscount ? (
              <p>
                Цена: <span className="price-old">{parseFloat(product.price).toFixed(2)} ₽</span>
                {' '}<span className="price-new">{finalPrice} ₽</span>
                {' '}(скидка {parseInt(product.discount)}%)
              </p>
            ) : (
              <p>Цена: {parseFloat(product.price).toFixed(2)} ₽</p>
            )}
            <p>На складе: {product.stock} {product.unit}</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} noValidate>
          <div className="form-group">
            <label htmlFor="quantity">Количество: <span className="required">*</span></label>
            <input type="number" id="quantity" name="quantity"
              min="1" max={product.stock} value={form.quantity}
              onChange={handleChange} required />
            <small className="hint">Доступно на складе: {product.stock} {product.unit}</small>
          </div>

          <div className="form-group">
            <label htmlFor="pickup_point_id">Пункт выдачи: <span className="required">*</span></label>
            <select id="pickup_point_id" name="pickup_point_id" value={form.pickup_point_id} onChange={handleChange} required>
              <option value="">— Выберите пункт выдачи —</option>
              {pickupPoints.map(pp => (
                <option key={pp.id} value={String(pp.id)}>{pp.address}</option>
              ))}
            </select>
          </div>

          <div className="form-group">
            <label htmlFor="delivery_date">Желаемая дата доставки: <span className="required">*</span></label>
            <input type="date" id="delivery_date" name="delivery_date"
              min={today} value={form.delivery_date}
              onChange={handleChange} required />
            <small className="hint">Укажите удобную дату получения заказа.</small>
          </div>

          <div className="form-buttons">
            <button type="submit" className="btn btn-accent" disabled={loading}>
              {loading ? 'Оформление...' : 'Оформить заказ'}
            </button>
            <Link to="/products" className="btn btn-secondary">Отмена</Link>
          </div>
        </form>
      </div>
    </div>
  );
}
