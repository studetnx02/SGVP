const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const pool = require('../config/db');
const ErrorHttp = require('../utils/ErrorHttp');

async function iniciarSesion(correo, clave) {
  const { rows } = await pool.query(
    `SELECT id_usuario, nombres, correo, clave_hash, rol
     FROM usuario
     WHERE correo = $1 AND activo = true`,
    [String(correo).trim().toLowerCase()]
  );
  const usuario = rows[0];
  if (!usuario) throw new ErrorHttp(401, 'Correo o contraseña incorrectos.');

  const claveValida = await bcrypt.compare(clave, usuario.clave_hash);
  if (!claveValida) throw new ErrorHttp(401, 'Correo o contraseña incorrectos.');

  // El groomer sigue activo como profesional (cuenta para los cupos de baño y
  // corte), pero no usa el sistema: recepción registra su trabajo.
  if (usuario.rol === 'GROOMER') {
    throw new ErrorHttp(403, 'El personal de grooming no usa el sistema. Coordina con recepción.');
  }

  const datosPublicos = {
    id: usuario.id_usuario,
    nombre: usuario.nombres,
    correo: usuario.correo,
    rol: usuario.rol,
    // Un veterinario/groomer es su propio "id de veterinario" para citas y atenciones.
    veterinarioId: ['VETERINARIO', 'GROOMER'].includes(usuario.rol) ? usuario.id_usuario : null,
  };

  const token = jwt.sign(
    { id: usuario.id_usuario, correo: usuario.correo, rol: usuario.rol },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '8h' }
  );

  return { token, usuario: datosPublicos };
}

module.exports = { iniciarSesion };
