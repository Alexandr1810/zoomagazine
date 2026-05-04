
## Структура проекта

```
sad-ogorod/
├── backend/          # Node.js / Express API
│   ├── index.js      # Точка входа сервера
│   ├── db.js         # Пул подключений PostgreSQL
│   ├── .env          # Настройки окружения
│   ├── middleware/
│   │   └── auth.js   # Проверка авторизации и ролей
│   ├── routes/
│   │   ├── auth.js   # /api/auth/*
│   │   ├── products.js # /api/products/*
│   │   └── orders.js   # /api/orders/*
│   ├── assets/       # Логотип, фавикон, заглушка
│   ├── images/       # Исходные фото товаров
│   └── uploads/      # Загружаемые фото (создаётся автоматически)
│
└── frontend/         # React SPA
    ├── public/
    │   └── index.html
    └── src/
        ├── App.js              # Роутер
        ├── index.js / index.css
        ├── context/
        │   ├── AuthContext.js  # Глобальное состояние авторизации
        │   └── FlashContext.js # Flash-уведомления
        └── pages/
            ├── LoginPage.js
            ├── ProductsPage.js
            ├── ProductFormPage.js
            ├── OrdersPage.js
            ├── OrderFormPage.js
            └── OrderPlacePage.js
```

---

## Требования

- **Node.js** 18+ и **npm** 9+
- **PostgreSQL** 14+ (база `zoonew` с данными из `create_db.sql`)

---

## 1. Подготовка базы данных

База данных должна быть уже создана (из оригинального проекта).  
Если нет — создайте её и выполните исходный `create_db.sql`:

```bash
psql -U postgres -c "CREATE DATABASE zoonew;"
psql -U postgres -d zoonew -f create_db.sql
```

---

## 2. Запуск бэкенда (Node.js / Express)

```bash
cd backend
```

### Настройка окружения

Откройте файл `.env` и при необходимости измените параметры:

```env
DB_HOST=localhost
DB_PORT=5432
DB_NAME=zoonew
DB_USER=postgres
DB_PASSWORD=root
SESSION_SECRET=zoonew_secret_key_2025
PORT=5000
```

### Установка зависимостей

```bash
npm install
```

### Запуск

```bash
# Продакшн
npm start

# Режим разработки (с авто-перезагрузкой)
npm run dev
```

✅ Бэкенд запустится на **http://localhost:5000**

---

## 3. Запуск фронтенда (React)

```bash
cd frontend
```

### Установка зависимостей

```bash
npm install
```

### Запуск

```bash
npm start
```

✅ Фронтенд запустится на **http://localhost:3000** и откроется в браузере автоматически.

> Прокси настроен в `frontend/package.json` (`"proxy": "http://localhost:5000"`),  
> поэтому все запросы `/api/*` автоматически перенаправляются на бэкенд.

---

## 4. Порядок запуска

1. Убедитесь, что PostgreSQL запущен
2. Запустите **бэкенд**: `cd backend && npm start`
3. Запустите **фронтенд** в отдельном терминале: `cd frontend && npm start`
4. Откройте браузер: **http://localhost:3000**

---

## API эндпоинты

| Метод | URL | Описание |
|-------|-----|----------|
| POST | /api/auth/login | Вход по логину/паролю |
| POST | /api/auth/guest | Войти как гость |
| POST | /api/auth/logout | Выход |
| GET | /api/auth/me | Текущий пользователь |
| GET | /api/products | Список товаров |
| GET | /api/products/form-data | Категории и производители |
| GET | /api/products/:id | Один товар |
| POST | /api/products | Добавить товар |
| PUT | /api/products/:id | Обновить товар |
| DELETE | /api/products/:id | Удалить товар |
| GET | /api/orders | Список заказов |
| GET | /api/orders/:id | Один заказ |
| PUT | /api/orders/:id | Обновить заказ |
| DELETE | /api/orders/:id | Удалить заказ |
| POST | /api/orders/place/:productId | Оформить заказ (клиент) |
| GET | /api/orders/pickup-points/list | Пункты выдачи |

---

## Роли пользователей

| Роль | Возможности |
|------|-------------|
| **Гость** | Просмотр списка товаров (без описания) |
| **АвторизованныйКлиент** | Просмотр + оформление заказа |
| **Менеджер** | Просмотр товаров с поиском/фильтрами + просмотр заказов |
| **Администратор** | Полный доступ: CRUD товаров, управление заказами |

---

## Особенности реализации

- **Сессии** хранятся на сервере (`express-session`), фронтенд получает `user` через `/api/auth/me` при загрузке
- **Изображения** загружаются через `multer`, ресайзятся до 300×200 через `sharp`
- **Транзакции** используются при изменении статуса заказа (возврат/списание товара со склада)
- **Клиентская фильтрация** (поиск, сортировка) реализована через `useMemo` без перезапросов к серверу
- Все цвета и стили CSS скопированы 1-в-1 из оригинала
