import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import { useFlash } from '../context/FlashContext';

const STATUSES = ['размещено', 'подтверждено', 'доставлено', 'отменено'];

function formatDate(d) {
  if (!d) return '—';
  return String(d).split('T')[0];
}

export default function OrderFormPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const { addFlash } = useFlash();

  const [order, setOrder] = useState(null);
  const [pickupPoints, setPickupPoints] = useState([]);
  const [form, setForm] = useState({ status: '', pickup_point_id: '', delivery_date: '' });
  const [loading, setLoading] = useState(false);
  const today = new Date().toISOString().split('T')[0];

  useEffect(() => {
    axios.get(`/api/orders/${id}`).then(r => {
      const o = r.data.order;
      setOrder(o);
      setPickupPoints(r.data.pickup_points);
      const delivDate = o.delivery_date ? String(o.delivery_date).split('T')[0] : '';
      setForm({
        status: o.status || '',
        pickup_point_id: String(o.pickup_point_id || ''),
        delivery_date: delivDate < today ? today : delivDate,
      });
    }).catch(() => {
      addFlash('Заказ не найден', 'error');
      navigate('/orders');
    });
  }, [id]); // eslint-disable-line

  function handleChange(e) {
    const { name, value } = e.target;
    setForm(prev => ({ ...prev, [name]: value }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    const errors = [];
    if (!form.status) errors.push('Выберите корректный статус');
    if (!form.pickup_point_id) errors.push('Выберите пункт выдачи');
    if (form.delivery_date && form.delivery_date < today) {
      errors.push('Дата поставки не может быть раньше сегодняшнего дня');
    }
    if (errors.length) { errors.forEach(e => addFlash(e, 'error')); return; }

    setLoading(true);
    try {
      await axios.put(`/api/orders/${id}`, form);
      addFlash('Заказ успешно обновлён', 'success');
      navigate('/orders');
    } catch (err) {
      const errs = err.response?.data?.errors || [err.response?.data?.error || 'Ошибка'];
      errs.forEach(e => addFlash(e, 'error'));
    } finally {
      setLoading(false);
    }
  }

  if (!order) return <div style={{ padding: 40, textAlign: 'center' }}>Загрузка...</div>;

  return (
    <div className="main-wrapper">
      <div className="page-header">
        <span>Редактирование заказа №{order.id} (Роль: Администратор)</span>
        <span className="user-name-badge">ФИО: {user?.name}</span>
      </div>

      <div className="nav-buttons">
        <Link to="/orders" className="btn btn-secondary">← Назад</Link>
        <button onClick={() => logout().then(() => navigate('/'))} className="btn btn-danger" style={{ marginLeft: 'auto' }}>
          Выход
        </button>
      </div>

      <div className="form-card">
        {/* Информация только для чтения */}
        <div style={{ background: '#f9f9f9', borderBottom: '2px solid #7FFF00', paddingBottom: 12, marginBottom: 12 }}>
          <h3 style={{ padding: '12px 20px 8px', fontFamily: "'Times New Roman',serif", color: '#555', fontSize: '1rem' }}>
            📋 Информация о заказе (только просмотр)
          </h3>
          <div className="form-group">
            <label>ID заказа:</label>
            <input type="text" value={order.id} readOnly className="input-readonly" />
          </div>
          <div className="form-group">
            <label>Клиент:</label>
            <input type="text" value={order.full_name || '—'} readOnly className="input-readonly" />
          </div>
          <div className="form-group">
            <label>Товар:</label>
            <input type="text" value={order.product_name || '—'} readOnly className="input-readonly" />
          </div>
          <div className="form-group">
            <label>Количество:</label>
            <input type="text" value={order.quantity || 1} readOnly className="input-readonly" />
          </div>
          <div className="form-group">
            <label>Дата оформления:</label>
            <input type="text" value={formatDate(order.created_at)} readOnly className="input-readonly" />
          </div>
        </div>

        {/* Редактируемая часть */}
        <form onSubmit={handleSubmit} noValidate>
          <h3 style={{ padding: '8px 20px 4px', fontFamily: "'Times New Roman',serif", color: '#333', fontSize: '1rem' }}>
            ✏️ Редактируемые поля
          </h3>

          <div className="form-group">
            <label htmlFor="status">Статус заказа: <span className="required">*</span></label>
            <select id="status" name="status" value={form.status} onChange={handleChange} required>
              {STATUSES.map(s => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
            <small className="hint">Изменение статуса отражает текущее состояние обработки заказа.</small>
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
            <label htmlFor="delivery_date">Дата поставки:</label>
            <input type="date" id="delivery_date" name="delivery_date"
              min={today} value={form.delivery_date} onChange={handleChange} />
            <small className="hint">Скорректируйте если изменились сроки доставки.</small>
          </div>

          <div className="form-buttons">
            <button type="submit" className="btn btn-accent" disabled={loading}>
              {loading ? 'Сохранение...' : 'Сохранить изменения'}
            </button>
            <Link to="/orders" className="btn btn-secondary">Отмена</Link>
          </div>
        </form>
      </div>
    </div>
  );
}
