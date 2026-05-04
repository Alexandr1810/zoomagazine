import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { FlashProvider } from './context/FlashContext';

import LoginPage from './pages/LoginPage';
import ProductsPage from './pages/ProductsPage';
import ProductFormPage from './pages/ProductFormPage';
import OrdersPage from './pages/OrdersPage';
import OrderFormPage from './pages/OrderFormPage';
import OrderPlacePage from './pages/OrderPlacePage';

const ROLE_GUEST = 'Гость';
const ROLE_CLIENT = 'АвторизованныйКлиент';
const ROLE_MANAGER = 'Менеджер';
const ROLE_ADMIN = 'Администратор';

function RequireAuth({ children, roles }) {
  const { user, loading } = useAuth();
  if (loading) return <div style={{ padding: 40, textAlign: 'center' }}>Загрузка...</div>;
  if (!user) return <Navigate to="/" replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/products" replace />;
  return children;
}

function AppRoutes() {
  const { user, loading } = useAuth();
  if (loading) return null;

  return (
    <Routes>
      <Route path="/" element={user ? <Navigate to="/products" replace /> : <LoginPage />} />

      <Route path="/products" element={
        <RequireAuth>
          <ProductsPage />
        </RequireAuth>
      } />

      <Route path="/product/add" element={
        <RequireAuth roles={[ROLE_ADMIN]}>
          <ProductFormPage />
        </RequireAuth>
      } />

      <Route path="/product/edit/:id" element={
        <RequireAuth roles={[ROLE_ADMIN]}>
          <ProductFormPage />
        </RequireAuth>
      } />

      <Route path="/orders" element={
        <RequireAuth roles={[ROLE_MANAGER, ROLE_ADMIN]}>
          <OrdersPage />
        </RequireAuth>
      } />

      <Route path="/order/edit/:id" element={
        <RequireAuth roles={[ROLE_ADMIN]}>
          <OrderFormPage />
        </RequireAuth>
      } />

      <Route path="/order/place/:productId" element={
        <RequireAuth roles={[ROLE_CLIENT]}>
          <OrderPlacePage />
        </RequireAuth>
      } />

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <FlashProvider>
          <AppRoutes />
        </FlashProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
