// Validaciones de formato de los datos que llegan a la API. Responden 400 con un
// mensaje claro antes de tocar la base de datos (sin esto, un dato mal formado
// llegaba a PostgreSQL y terminaba en un 500 genérico).

const ErrorHttp = require('./ErrorHttp');

// Celular peruano: 9 dígitos empezando en 9 (se aceptan espacios al escribirlo).
const REGEX_CELULAR = /^9\d{8}$/;
// Correo: formato básico usuario@dominio.ext
const REGEX_CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const REGEX_FECHA = /^\d{4}-\d{2}-\d{2}$/;

const texto = (valor) => (valor === undefined || valor === null ? '' : String(valor).trim());

function validarCelular(valor) {
  const celular = texto(valor).replace(/\s+/g, '');
  if (!celular) throw new ErrorHttp(400, 'El celular es obligatorio.');
  if (!REGEX_CELULAR.test(celular)) throw new ErrorHttp(400, 'El celular debe tener 9 dígitos y empezar con 9.');
  return celular;
}

// Devuelve el correo en minúsculas, o null si es opcional y vino vacío.
function validarCorreo(valor, { obligatorio = false } = {}) {
  const correo = texto(valor).toLowerCase();
  if (!correo) {
    if (obligatorio) throw new ErrorHttp(400, 'El correo es obligatorio.');
    return null;
  }
  if (!REGEX_CORREO.test(correo)) throw new ErrorHttp(400, 'El correo no tiene un formato válido (ej. nombre@correo.com).');
  return correo;
}

// Número de registro positivo (ids en la URL o en el body).
function exigirId(valor, nombre = 'registro') {
  const id = Number(valor);
  if (!Number.isInteger(id) || id <= 0 || !/^\d+$/.test(texto(valor))) {
    throw new ErrorHttp(400, `El número de ${nombre} no es válido.`);
  }
  return id;
}

// Fecha 'YYYY-MM-DD' que además exista en el calendario (rechaza 2026-02-30).
function exigirFecha(valor, nombre = 'fecha') {
  const fecha = texto(valor);
  if (!REGEX_FECHA.test(fecha)) throw new ErrorHttp(400, `La ${nombre} debe tener el formato AAAA-MM-DD.`);
  const [anio, mes, dia] = fecha.split('-').map(Number);
  const d = new Date(Date.UTC(anio, mes - 1, dia));
  if (d.getUTCFullYear() !== anio || d.getUTCMonth() !== mes - 1 || d.getUTCDate() !== dia) {
    throw new ErrorHttp(400, `La ${nombre} no es una fecha válida.`);
  }
  return fecha;
}

// Hora 'HH:MM' (se aceptan los segundos 'HH:MM:SS') dentro de un día.
function exigirHora(valor) {
  const hora = texto(valor);
  const partes = /^(\d{2}):(\d{2})(:\d{2})?$/.exec(hora);
  if (!partes || Number(partes[1]) > 23 || Number(partes[2]) > 59) {
    throw new ErrorHttp(400, 'La hora debe tener el formato HH:MM.');
  }
  return `${partes[1]}:${partes[2]}`;
}

// Periodo desde/hasta: las dos fechas válidas, en orden y sin pasar de `maximoDias`.
function exigirPeriodo(desde, hasta, { maximoDias = 366 } = {}) {
  if (!desde || !hasta) throw new ErrorHttp(400, 'Indica las dos fechas del periodo (desde y hasta).');
  const inicio = exigirFecha(desde, 'fecha de inicio');
  const fin = exigirFecha(hasta, 'fecha de fin');
  if (inicio > fin) throw new ErrorHttp(400, 'La fecha de inicio no puede ser posterior a la fecha de fin.');
  const dias = (Date.parse(`${fin}T00:00:00Z`) - Date.parse(`${inicio}T00:00:00Z`)) / 86400000;
  if (dias > maximoDias) throw new ErrorHttp(400, `El periodo no puede ser mayor a ${maximoDias} días.`);
  return { desde: inicio, hasta: fin };
}

// Middleware para router.param('id', ...): rechaza con 400 un :id que no sea un número.
function validarIdParam(req, res, next, valor) {
  try {
    exigirId(valor, 'registro');
    next();
  } catch (error) {
    next(error);
  }
}

module.exports = {
  validarCelular,
  validarCorreo,
  exigirId,
  exigirFecha,
  exigirHora,
  exigirPeriodo,
  validarIdParam,
  REGEX_CELULAR,
  REGEX_CORREO,
};
