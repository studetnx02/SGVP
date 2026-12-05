// Verificación de JWT y de rol para las rutas privadas.

const jwt = require('jsonwebtoken');

// Exige un token válido en el header Authorization: Bearer <token>.
// Si es válido, agrega req.usuario = { id, correo, rol } para el resto de la petición.
function verificarSesion(req, res, next) {
  const encabezado = req.headers.authorization || '';
  const [tipo, token] = encabezado.split(' ');

  if (tipo !== 'Bearer' || !token) {
    return res.status(401).json({ mensaje: 'Debes iniciar sesión para continuar.' });
  }

  try {
    req.usuario = jwt.verify(token, process.env.JWT_SECRET);
    next();
  } catch (error) {
    return res.status(401).json({ mensaje: 'La sesión no es válida o ha expirado.' });
  }
}

// Exige que el usuario autenticado tenga uno de los roles indicados.
// Se usa después de verificarSesion, por ejemplo: [verificarSesion, permitirRoles('ADMINISTRADOR')]
function permitirRoles(...rolesPermitidos) {
  return (req, res, next) => {
    if (!req.usuario || !rolesPermitidos.includes(req.usuario.rol)) {
      return res.status(403).json({ mensaje: 'No tienes permisos para realizar esta acción.' });
    }
    next();
  };
}

// Para rutas públicas que cambian un poco su respuesta si hay sesión
// (ej. el catálogo de servicios le muestra los inactivos al administrador).
// Nunca bloquea la petición: si no hay token o es inválido, sigue sin req.usuario.
function sesionOpcional(req, res, next) {
  const encabezado = req.headers.authorization || '';
  const [tipo, token] = encabezado.split(' ');
  if (tipo === 'Bearer' && token) {
    try {
      req.usuario = jwt.verify(token, process.env.JWT_SECRET);
    } catch {
      // token inválido o vencido: se ignora, la ruta sigue siendo pública
    }
  }
  next();
}

module.exports = { verificarSesion, permitirRoles, sesionOpcional };
