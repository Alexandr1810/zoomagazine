import React, { useState, useEffect, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import { useFlash } from '../context/FlashContext';

const ROLE_ADMIN = 'Администратор';

export default function OrdersPage() {
  const { user, logout } = useAuth();
  const { addFlash } = useFlash();
  const navigate = useNavigate();

  const [orders, setOrders] = useState([]);
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState('desc');
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => { loadOrders(); }, []); // eslint-disable-line

  async function loadOrders() {
    try {
      const r = await axios.get('/api/orders');
      setOrders(r.data.orders);
    } catch (err) {
      addFlash('Ошибка загрузки заказов', 'error');
    } finally {
      setLoading(false);
    }
  }

  async function handleDelete(order) {
    if (!window.confirm(`Удалить заказ #${order.id}? Это действие необратимо.`)) return;
    try {
      const r = await axios.delete(`/api/orders/${order.id}`);
      addFlash(r.data.message || 'Заказ успешно удалён', 'success');
      loadOrders();
    } catch (err) {
      addFlash(err.response?.data?.error || 'Ошибка при удалении заказа', 'error');
    }
  }

  const filtered = useMemo(() => {
    let list = [...orders];
    if (search) {
      const q = search.toLowerCase();
      list = list.filter(o =>
        (o.client_name || '').toLowerCase().includes(q) ||
        (o.product_name || '').toLowerCase().includes(q) ||
        String(o.id).includes(q)
      );
    }
    if (statusFilter) list = list.filter(o => o.status === statusFilter);
    list.sort((a, b) => {
      const da = new Date(a.created_at);
      const db = new Date(b.created_at);
      return sort === 'asc' ? da - db : db - da;
    });
    return list;
  }, [orders, search, sort, statusFilter]);

  function formatDate(d) {
    if (!d) return '—';
    return String(d).split('T')[0];
  }

  return (
    <div className="main-wrapper">
      <div className="page-header">
        <span>7. Список заказов (Роль: {user?.role})</span>
        <span className="user-name-badge">ФИО: {user?.name}</span>
      </div>

      <div className="filters-bar">
        <div className="filter-group">
          <label>Поиск:</label>
          <input type="text" placeholder="Поиск по заказам..."
            value={search} onChange={e => setSearch(e.target.value)} />
        </div>
        <div className="filter-group">
          <label>Сортировка:</label>
          <select value={sort} onChange={e => setSort(e.target.value)}>
            <option value="desc">По дате ↓</option>
            <option value="asc">По дате ↑</option>
          </select>
        </div>
        <div className="filter-group">
          <label>Статус:</label>
          <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
            <option value="">Все статусы</option>
            <option value="размещено">Размещено</option>
            <option value="подтверждено">Подтверждено</option>
            <option value="доставлено">Доставлено</option>
            <option value="отменено">Отменено</option>
          </select>
        </div>
      </div>

      <div className="nav-buttons">
        <Link to="/products" className="btn btn-secondary">← Назад</Link>
        <button onClick={() => logout().then(() => navigate('/'))} className="btn btn-danger" style={{ marginLeft: 'auto' }}>
          Выход
        </button>
      </div>

      <div className="orders-list">
        {loading ? (
          <p className="no-data">Загрузка...</p>
        ) : filtered.length === 0 ? (
          <p className="no-data">Заказы не найдены.</p>
        ) : (
          filtered.map(o => (
            <div key={o.id} className="order-card">
              <div className="order-header">
                <span className="order-id">Заказ #{String(o.id).padStart(3, '0')}</span>
                <span className="order-date">{formatDate(o.created_at)}</span>
                <span className={`order-status status-${o.status}`}>{o.status}</span>
              </div>
              <div className="order-body">
                <p><strong>Клиент:</strong> {o.client_name || '—'}</p>
                <p><strong>Товар:</strong> {o.product_name || '—'} ({o.quantity} шт.)</p>
                <p><strong>Сумма:</strong> {o.total_price} ₽</p>
                <p><strong>Пункт выдачи:</strong> {o.pickup_address || '—'}</p>
                <p><strong>Дата поставки:</strong> {formatDate(o.delivery_date)}</p>
              </div>
              {user?.role === ROLE_ADMIN && (
                <div className="order-actions">
                  {o.status !== 'отменено' ? (
                    <Link to={`/order/edit/${o.id}`} className="btn btn-primary btn-sm">Изменить</Link>
                  ) : (
                    <span className="btn btn-secondary btn-sm" style={{ opacity: 0.45, cursor: 'not-allowed' }}
                      title="Отменённый заказ нельзя редактировать">Изменить</span>
                  )}
                  <button className="btn btn-danger btn-sm" onClick={() => handleDelete(o)}>Удалить</button>
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
