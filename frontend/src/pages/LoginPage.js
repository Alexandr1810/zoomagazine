import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useFlash } from '../context/FlashContext';

export default function LoginPage() {
  const { login, loginAsGuest } = useAuth();
  const { addFlash } = useFlash();
  const navigate = useNavigate();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleLogin(e) {
    e.preventDefault();
    if (!username.trim() || !password.trim()) {
      addFlash('Логин и пароль не могут быть пустыми', 'error');
      return;
    }
    setLoading(true);
    try {
      await login(username, password);
      navigate('/products');
    } catch (err) {
      const msg = err.response?.data?.error || 'Неверный логин или пароль';
      addFlash(msg, 'error');
    } finally {
      setLoading(false);
    }
  }

  async function handleGuest() {
    await loginAsGuest();
    navigate('/products');
  }

  return (
    <div className="login-wrapper">
      <div className="login-card">
        <div className="page-header">
          <span>1. Экран входа в систему</span>
        </div>

        <div className="logo-block">
          <img src="/static/assets/logo.png" alt="Логотип Зоомагазин" className="logo" />
        </div>

        <form onSubmit={handleLogin} noValidate>
          <div className="form-group">
            <label htmlFor="username">Логин:</label>
            <input
              type="text"
              id="username"
              placeholder="Введите логин"
              autoComplete="username"
              value={username}
              onChange={e => setUsername(e.target.value)}
            />
          </div>

          <div className="form-group">
            <label htmlFor="password">Пароль:</label>
            <input
              type="password"
              id="password"
              placeholder="Введите пароль"
              autoComplete="current-password"
              value={password}
              onChange={e => setPassword(e.target.value)}
            />
          </div>

          <div className="login-buttons">
            <button type="submit" className="btn btn-accent" disabled={loading}>
              {loading ? 'Вход...' : 'Войти'}
            </button>
            <button type="button" className="btn btn-secondary" onClick={handleGuest}>
              Продолжить как гость
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
