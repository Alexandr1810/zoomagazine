import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import { useFlash } from '../context/FlashContext';

const ROLE_GUEST = 'Гость';
const ROLE_CLIENT = 'АвторизованныйКлиент';
const ROLE_MANAGER = 'Менеджер';
const ROLE_ADMIN = 'Администратор';

function roleLabel(role) {
  if (role === ROLE_GUEST) return '2. Список товаров (Роль: Гость)';
  if (role === ROLE_CLIENT) return '3. Список товаров (Роль: Авторизованный клиент)';
  if (role === ROLE_MANAGER) return '4. Список товаров (Роль: Менеджер)';
  return '5. Список товаров (Роль: Администратор)';
}

function getImageSrc(imagePath) {
  if (!imagePath) return '/static/assets/picture.png';
  if (imagePath.startsWith('uploads/')) return `/static/${imagePath}`;
  return `/static/images/${imagePath.replace('images/', '')}`;
}

export default function ProductsPage() {
  const { user, logout } = useAuth();
  const { addFlash } = useFlash();
  const navigate = useNavigate();

  const [products, setProducts] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState('');
  const [supplierFilter, setSupplierFilter] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadProducts();
    // eslint-disable-next-line
  }, []);

  async function loadProducts() {
    try {
      const r = await axios.get('/api/products');
      setProducts(r.data.products);
      setSuppliers(r.data.suppliers);
    } catch (err) {
      addFlash('Ошибка загрузки товаров', 'error');
    } finally {
      setLoading(false);
    }
  }

  async function handleDelete(product) {
    if (!window.confirm(`Удалить товар «${product.name}»? Это действие необратимо.`)) return;
    try {
      await axios.delete(`/api/products/${product.id}`);
      addFlash('Товар успешно удалён', 'success');
      loadProducts();
    } catch (err) {
      addFlash(err.response?.data?.error || 'Ошибка при удалении товара', 'error');
    }
  }

  async function handleLogout() {
    await logout();
    navigate('/');
  }

  // Client-side filtering & sorting
  const filtered = useMemo(() => {
    let list = [...products];
    if (search && [ROLE_MANAGER, ROLE_ADMIN].includes(user?.role)) {
      const q = search.toLowerCase();
      list = list.filter(p =>
        (p.name || '').toLowerCase().includes(q) ||
        (p.description || '').toLowerCase().includes(q) ||
        (p.sku || '').toLowerCase().includes(q) ||
        (p.category_name || '').toLowerCase().includes(q) ||
        (p.manufacturer_name || '').toLowerCase().includes(q) ||
        (p.supplier_name || '').toLowerCase().includes(q)
      );
    }
    if (supplierFilter && [ROLE_MANAGER, ROLE_ADMIN].includes(user?.role)) {
      list = list.filter(p => (p.supplier_name || '') === supplierFilter);
    }
    if (sort === 'asc') list.sort((a, b) => (a.stock || 0) - (b.stock || 0));
    else if (sort === 'desc') list.sort((a, b) => (b.stock || 0) - (a.stock || 0));
    return list;
  }, [products, search, sort, supplierFilter, user]);

  const isManagerOrAdmin = [ROLE_MANAGER, ROLE_ADMIN].includes(user?.role);

  return (
    <div className="main-wrapper">
      <div className="page-header">
        <span>{roleLabel(user?.role)}</span>
        {user?.role !== ROLE_GUEST && (
          <span className="user-name-badge">ФИО: {user?.name}</span>
        )}
      </div>

      <div className="logo-block">
        <img src="/static/assets/logo.png" alt="Логотип" className="logo" />
      </div>

      {isManagerOrAdmin && (
        <div className="filters-bar">
          <div className="filter-group">
            <label>Поиск:</label>
            <input
              type="text"
              placeholder="Введите для поиска..."
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>
          <div className="filter-group">
            <label>Сортировка:</label>
            <select value={sort} onChange={e => setSort(e.target.value)}>
              <option value="">По умолчанию</option>
              <option value="asc">По остатку ↑</option>
              <option value="desc">По остатку ↓</option>
            </select>
          </div>
          <div className="filter-group">
            <label>Поставщик:</label>
            <select value={supplierFilter} onChange={e => setSupplierFilter(e.target.value)}>
              <option value="">Все поставщики</option>
              {suppliers.map(s => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>
        </div>
      )}

      <div className="nav-buttons">
        {user?.role === ROLE_ADMIN && (
          <Link to="/product/add" className="btn btn-primary">+ Добавить товар</Link>
        )}
        {isManagerOrAdmin && (
          <Link to="/orders" className="btn btn-primary">Просмотр заказов</Link>
        )}
        {user?.role === ROLE_CLIENT && (
          <Link to="/" className="btn btn-secondary">← Назад</Link>
        )}
        <button onClick={handleLogout} className="btn btn-danger" style={{ marginLeft: 'auto' }}>
          Выход
        </button>
      </div>

      <div className="products-list">
        {loading ? (
          <p className="no-data">Загрузка...</p>
        ) : filtered.length === 0 ? (
          <p className="no-data">Товары не найдены.</p>
        ) : (
          filtered.map(p => {
            const hasDiscount = p.discount && parseFloat(p.discount) > 0;
            const bigDiscount = p.discount && parseFloat(p.discount) > 15;
            const outOfStock = p.stock === 0;
            const cardClass = `product-card${bigDiscount ? ' bg-green' : outOfStock ? ' bg-blue' : ''}`;
            const imgSrc = getImageSrc(p.image_path);
            const finalPrice = (parseFloat(p.price) * (1 - parseFloat(p.discount || 0) / 100)).toFixed(2);

            return (
              <div key={p.id} className={cardClass}>
                <div className="product-image-wrap">
                  <img
                    src={imgSrc}
                    alt={p.name}
                    className="product-img"
                    onError={e => { e.target.onerror = null; e.target.src = '/static/assets/picture.png'; }}
                  />
                </div>

                <div className="product-info">
                  <p><strong>Наименование:</strong> {p.name}</p>
                  <p><strong>Категория:</strong> {p.category_name || '—'}</p>
                  {user?.role !== ROLE_GUEST && (
                    <p><strong>Описание:</strong> {p.description || '—'}</p>
                  )}
                  <p><strong>Производитель:</strong> {p.manufacturer_name || '—'}</p>
                  <p><strong>Поставщик:</strong> {p.supplier_name || '—'}</p>
                  {hasDiscount ? (
                    <>
                      <p><strong>Скидка:</strong> {parseInt(p.discount)}%</p>
                      <p>
                        <strong>Цена:</strong>{' '}
                        <span className="price-old">{parseFloat(p.price).toFixed(2)} ₽</span>
                        <span className="price-new">{finalPrice} ₽</span>
                      </p>
                    </>
                  ) : (
                    <p><strong>Цена:</strong> {parseFloat(p.price).toFixed(2)} ₽</p>
                  )}
                  <p><strong>Единица:</strong> {p.unit || '—'}</p>
                  <p>
                    <strong>На складе:</strong>{' '}
                    {outOfStock ? <span>0 (нет в наличии)</span> : p.stock}
                  </p>
                </div>

                <div className="product-actions">
                  {user?.role === ROLE_CLIENT && (
                    outOfStock ? (
                      <button className="btn btn-secondary" disabled>Нет в наличии</button>
                    ) : (
                      <Link to={`/order/place/${p.id}`} className="btn btn-accent">Заказать</Link>
                    )
                  )}
                  {user?.role === ROLE_ADMIN && (
                    <>
                      <Link to={`/product/edit/${p.id}`} className="btn btn-primary">Изменить</Link>
                      <button className="btn btn-danger" onClick={() => handleDelete(p)}>Удалить</button>
                    </>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
