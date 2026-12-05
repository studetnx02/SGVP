const authService = require('../services/auth.service');
const intentosLogin = require('../services/intentosLogin.service');
const ErrorHttp = require('../utils/ErrorHttp');

async function login(req, res) {
  const { correo, clave } = req.body;
  if (!correo || !clave) throw new ErrorHttp(400, 'Ingresa correo y contraseña.');

  // Cuenta o equipo bloqueados por intentos fallidos: 429 sin revisar la clave.
  intentosLogin.verificar(correo, req.ip);

  let resultado;
  try {
    resultado = await authService.iniciarSesion(correo, clave);
  } catch (error) {
    // Solo la clave o el correo incorrectos (401) cuentan como intento fallido.
    if (error.status === 401) throw intentosLogin.registrarFallo(correo, req.ip);
    throw error;
  }

  intentosLogin.registrarExito(correo, req.ip);
  res.json(resultado);
}

module.exports = { login };
