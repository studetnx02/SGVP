const pool = require('../config/db');
const ErrorHttp = require('../utils/ErrorHttp');
const { reglaDelServicio, tieneReglaPropia } = require('../config/reglasPorServicio');

const DURACION_MINIMA = 5;
const DURACION_MAXIMA = 480; // una jornada de atención

// Convierte una fila de la tabla servicio al formato que espera el front.
// `rol` y `ficha` salen de config/reglasPorServicio.js (quién lo atiende y qué se registra).
function mapearServicio(fila) {
  const regla = reglaDelServicio(fila.nombre);
  return {
    id: fila.id_servicio,
    nombre: fila.nombre,
    descripcion: fila.descripcion,
    precio: Number(fila.precio),
    duracion: fila.duracion_min,
    activo: fila.activo,
    rol: regla.rol,
    ficha: regla.ficha,
    reglaPropia: tieneReglaPropia(fila.nombre),
  };
}

async function listar({ soloActivos } = {}) {
  const condicion = soloActivos ? 'WHERE activo = true' : '';
  const { rows } = await pool.query(`SELECT * FROM servicio ${condicion} ORDER BY id_servicio`);
  return rows.map(mapearServicio);
}

async function obtenerPorId(id) {
  const { rows } = await pool.query('SELECT * FROM servicio WHERE id_servicio = $1', [id]);
  return rows[0] ? mapearServicio(rows[0]) : null;
}

// Validaciones del formulario. En una edición los campos que no llegan se conservan.
function leerDatosServicio({ nombre, descripcion, precio, duracion, activo }, { esNuevo }) {
  const datos = {};

  if (nombre !== undefined || esNuevo) {
    datos.nombre = String(nombre ?? '').trim();
    if (!datos.nombre) throw new ErrorHttp(400, 'El nombre del servicio es obligatorio.');
  }
  if (descripcion !== undefined) datos.descripcion = String(descripcion ?? '').trim() || null;

  if (precio !== undefined || esNuevo) {
    datos.precio = Number(precio);
    if (precio === '' || precio === null || !Number.isFinite(datos.precio) || datos.precio <= 0) {
      throw new ErrorHttp(400, 'El precio debe ser un número mayor que 0.');
    }
    datos.precio = Math.round(datos.precio * 100) / 100;
  }

  if (duracion !== undefined || esNuevo) {
    datos.duracion = Number(duracion);
    if (!Number.isInteger(datos.duracion) || datos.duracion < DURACION_MINIMA || datos.duracion > DURACION_MAXIMA) {
      throw new ErrorHttp(400, `La duración debe ser un número entero de minutos, entre ${DURACION_MINIMA} y ${DURACION_MAXIMA}.`);
    }
  }

  if (activo !== undefined) {
    if (typeof activo !== 'boolean') throw new ErrorHttp(400, 'El estado del servicio no es válido.');
    datos.activo = activo;
  }
  return datos;
}

async function crear(entrada) {
  const datos = leerDatosServicio(entrada, { esNuevo: true });
  const { rows } = await pool.query(
    `INSERT INTO servicio (nombre, descripcion, precio, duracion_min, activo)
     VALUES ($1, $2, $3, $4, true)
     RETURNING *`,
    [datos.nombre, datos.descripcion ?? null, datos.precio, datos.duracion]
  );
  return mapearServicio(rows[0]);
}

async function actualizar(id, entrada) {
  const datos = leerDatosServicio(entrada, { esNuevo: false });

  const actual = await obtenerPorId(id);
  if (!actual) throw new ErrorHttp(404, 'El servicio no existe.');
  // El nombre es la llave de las reglas de reglasPorServicio.js (quién atiende,
  // qué ficha se registra, promo 2x1): renombrarlo cambiaría esas reglas sin aviso.
  if (datos.nombre !== undefined && datos.nombre !== actual.nombre && actual.reglaPropia) {
    throw new ErrorHttp(400, `"${actual.nombre}" tiene reglas propias (quién lo atiende y qué se registra) y no se puede renombrar.`);
  }

  const { rows } = await pool.query(
    `UPDATE servicio
     SET nombre = COALESCE($2, nombre),
         descripcion = CASE WHEN $3 THEN $4 ELSE descripcion END,
         precio = COALESCE($5, precio),
         duracion_min = COALESCE($6, duracion_min),
         activo = COALESCE($7, activo)
     WHERE id_servicio = $1
     RETURNING *`,
    [id, datos.nombre ?? null, datos.descripcion !== undefined, datos.descripcion ?? null, datos.precio ?? null, datos.duracion ?? null, datos.activo ?? null]
  );
  return mapearServicio(rows[0]);
}

// No se borra físicamente: otras tablas (cita, detalle_atencion) referencian el servicio.
// Se desactiva para que deje de ofrecerse sin perder el historial.
async function desactivar(id) {
  const { rows } = await pool.query(
    'UPDATE servicio SET activo = false WHERE id_servicio = $1 RETURNING *',
    [id]
  );
  if (!rows[0]) throw new ErrorHttp(404, 'El servicio no existe.');
  return mapearServicio(rows[0]);
}

module.exports = { listar, obtenerPorId, crear, actualizar, desactivar, mapearServicio };
