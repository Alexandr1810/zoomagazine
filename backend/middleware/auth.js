const ROLE_GUEST = 'Гость';
const ROLE_CLIENT = 'АвторизованныйКлиент';
const ROLE_MANAGER = 'Менеджер';
const ROLE_ADMIN = 'Администратор';

function requireAuth(roles = null) {
  return (req, res, next) => {
    if (!req.session || !req.session.user) {
      return res.status(401).json({ error: 'Необходимо войти в систему' });
    }
    if (roles && !roles.includes(req.session.user.role)) {
      return res.status(403).json({ error: 'Доступ запрещён для вашей роли' });
    }
    next();
  };
}

module.exports = { requireAuth, ROLE_GUEST, ROLE_CLIENT, ROLE_MANAGER, ROLE_ADMIN };
