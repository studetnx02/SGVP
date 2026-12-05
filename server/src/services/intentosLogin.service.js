// Bloqueo por intentos fallidos de inicio de sesión (contra fuerza bruta).
// - Por cuenta: tras MAX_FALLOS_POR_CUENTA claves incorrectas seguidas con el
//   mismo correo, ese correo queda bloqueado BLOQUEO_MINUTOS, aunque después se
//   escriba la clave correcta.
// - Por IP: tras MAX_FALLOS_POR_IP fallos desde el mismo equipo (probando
//   correos distintos), se bloquea ese equipo el mismo tiempo.
// Se cuenta igual exista o no el correo, para no revelar qué cuentas existen.
//
// Los contadores viven en memoria porque el esquema de la base de datos está
// congelado (no hay columnas para guardarlos). Limitación conocida: si la API
// se reinicia, los contadores vuelven a cero.

const ErrorHttp = require('../utils/ErrorHttp');

const MAX_FALLOS_POR_CUENTA = Number(process.env.LOGIN_MAX_FALLOS_CUENTA) || 3;
const MAX_FALLOS_POR_IP = Number(process.env.LOGIN_MAX_FALLOS_IP) || 10;
const BLOQUEO_MS = (Number(process.env.LOGIN_BLOQUEO_MINUTOS) || 15) * 60 * 1000;

// clave ('cuenta:correo' o 'ip:direccion') -> { fallos, desde, bloqueadoHasta }
const registros = new Map();

const claveCuenta = (correo) => `cuenta:${String(correo).trim().toLowerCase()}`;
const claveIp = (ip) => `ip:${ip}`;

// Un registro vence cuando pasó su bloqueo o, si no llegó a bloquearse, cuando
// el primer fallo quedó fuera de la ventana: así los fallos viejos no se acumulan.
function vigente(clave, ahora) {
  const registro = registros.get(clave);
  if (!registro) return null;
  const vencido = registro.bloqueadoHasta ? ahora >= registro.bloqueadoHasta : ahora - registro.desde >= BLOQUEO_MS;
  if (vencido) {
    registros.delete(clave);
    return null;
  }
  return registro;
}

function minutosRestantes(hasta, ahora) {
  return Math.max(1, Math.ceil((hasta - ahora) / 60000));
}

function errorBloqueo(hasta, ahora, motivo) {
  const minutos = minutosRestantes(hasta, ahora);
  return new ErrorHttp(429, `${motivo} Intenta de nuevo en ${minutos} ${minutos === 1 ? 'minuto' : 'minutos'}.`);
}

// Antes de revisar la clave: si la cuenta o el equipo están bloqueados, responde 429.
function verificar(correo, ip) {
  const ahora = Date.now();
  const cuenta = vigente(claveCuenta(correo), ahora);
  if (cuenta?.bloqueadoHasta) {
    throw errorBloqueo(cuenta.bloqueadoHasta, ahora, 'La cuenta está bloqueada por demasiados intentos fallidos.');
  }
  const equipo = vigente(claveIp(ip), ahora);
  if (equipo?.bloqueadoHasta) {
    throw errorBloqueo(equipo.bloqueadoHasta, ahora, 'Demasiados intentos fallidos desde este equipo.');
  }
}

function sumarFallo(clave, maximo, ahora) {
  const registro = vigente(clave, ahora) || { fallos: 0, desde: ahora, bloqueadoHasta: null };
  registro.fallos += 1;
  if (registro.fallos >= maximo) registro.bloqueadoHasta = ahora + BLOQUEO_MS;
  registros.set(clave, registro);
  return registro;
}

// Clave incorrecta: suma el fallo y devuelve el error que debe recibir el usuario
// (401 con los intentos que le quedan, o 429 si con este fallo quedó bloqueado).
function registrarFallo(correo, ip) {
  const ahora = Date.now();
  limpiarVencidos(ahora);
  const cuenta = sumarFallo(claveCuenta(correo), MAX_FALLOS_POR_CUENTA, ahora);
  const equipo = sumarFallo(claveIp(ip), MAX_FALLOS_POR_IP, ahora);

  if (cuenta.bloqueadoHasta) {
    return errorBloqueo(cuenta.bloqueadoHasta, ahora, 'Superaste los intentos permitidos y la cuenta quedó bloqueada.');
  }
  if (equipo.bloqueadoHasta) {
    return errorBloqueo(equipo.bloqueadoHasta, ahora, 'Demasiados intentos fallidos desde este equipo.');
  }
  const quedan = MAX_FALLOS_POR_CUENTA - cuenta.fallos;
  return new ErrorHttp(401, `Correo o contraseña incorrectos. ${quedan === 1 ? 'Te queda 1 intento' : `Te quedan ${quedan} intentos`} antes del bloqueo.`);
}

// Inicio de sesión correcto: se reinician los contadores de la cuenta y del equipo
// (en la veterinaria varias personas entran desde el mismo equipo).
function registrarExito(correo, ip) {
  registros.delete(claveCuenta(correo));
  registros.delete(claveIp(ip));
}

// Evita que el mapa crezca sin límite con correos o IPs que no vuelven a intentar.
function limpiarVencidos(ahora) {
  if (registros.size < 500) return;
  for (const clave of registros.keys()) vigente(clave, ahora);
}

module.exports = { verificar, registrarFallo, registrarExito, MAX_FALLOS_POR_CUENTA, BLOQUEO_MS };
