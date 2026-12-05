const pool = require('../config/db');
const ErrorHttp = require('../utils/ErrorHttp');
const { separarNombreCompleto } = require('../utils/nombres');
const { validarCelular, validarCorreo } = require('../utils/validaciones');

function mapearCliente(fila) {
  return {
    id: fila.id_cliente,
    nombre: `${fila.nombres} ${fila.apellidos}`.trim(),
    nombres: fila.nombres,
    apellidos: fila.apellidos,
    celular: fila.celular,
    correo: fila.correo,
    direccion: fila.direccion,
    distrito: fila.direccion || 'Lima',
  };
}

// Datos del formulario de clientes. Acepta nombres y apellidos por separado o,
// como la reserva web, un "nombre completo" que se parte en dos.
function leerDatosCliente({ nombres, apellidos, nombre, celular, correo, direccion, distrito }) {
  let partes = { nombres: String(nombres || '').trim(), apellidos: String(apellidos || '').trim() };
  if (!partes.nombres && nombre) partes = separarNombreCompleto(nombre);
  if (!partes.nombres) throw new ErrorHttp(400, 'El nombre del cliente es obligatorio.');
  if (!partes.apellidos) throw new ErrorHttp(400, 'Los apellidos del cliente son obligatorios.');
  return {
    ...partes,
    celular: validarCelular(celular),
    correo: validarCorreo(correo),
    direccion: String(direccion ?? distrito ?? '').trim() || null,
  };
}

// Sin búsqueda la lista se corta en LIMITE_LISTA filas: para encontrar a alguien se usa ?buscar.
const LIMITE_LISTA = 50;

// Lista de clientes con los nombres de sus mascotas (para la pantalla Clientes).
async function listar(buscar) {
  const condicion = buscar
    ? `WHERE (nombres || ' ' || apellidos) ILIKE $1 OR celular ILIKE $1`
    : '';
  const parametros = buscar ? [`%${buscar}%`] : [];

  const { rows } = await pool.query(
    `SELECT c.*,
            COALESCE(
              (SELECT array_agg(m.nombre ORDER BY m.nombre) FROM mascota m WHERE m.id_cliente = c.id_cliente),
              '{}'
            ) AS mascotas
     FROM cliente c
     ${condicion}
     ORDER BY c.apellidos, c.nombres
     LIMIT ${LIMITE_LISTA}`,
    parametros
  );

  return rows.map((fila) => ({ ...mapearCliente(fila), mascotas: fila.mascotas }));
}

async function obtenerPorId(id) {
  const { rows } = await pool.query('SELECT * FROM cliente WHERE id_cliente = $1', [id]);
  return rows[0] ? mapearCliente(rows[0]) : null;
}

async function crear(datos) {
  const cliente = leerDatosCliente(datos);
  const { rows } = await pool.query(
    `INSERT INTO cliente (nombres, apellidos, celular, correo, direccion)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING *`,
    [cliente.nombres, cliente.apellidos, cliente.celular, cliente.correo, cliente.direccion]
  );
  return mapearCliente(rows[0]);
}

async function actualizar(id, datos) {
  const cliente = leerDatosCliente(datos);
  const { rows } = await pool.query(
    `UPDATE cliente
     SET nombres = $2, apellidos = $3, celular = $4, correo = $5, direccion = $6
     WHERE id_cliente = $1
     RETURNING *`,
    [id, cliente.nombres, cliente.apellidos, cliente.celular, cliente.correo, cliente.direccion]
  );
  if (!rows[0]) throw new ErrorHttp(404, 'El cliente no existe.');
  return mapearCliente(rows[0]);
}

// Usado por la reserva pública: si el correo ya existe se reutiliza al cliente,
// si no, se crea uno nuevo. Recibe/entrega un cliente de conexión para que la
// reserva completa (cliente + mascota + cita) sea una sola transacción.
async function obtenerOCrearPorReserva(conexion, { nombre, celular, correo }) {
  const correoNormalizado = String(correo).trim().toLowerCase();
  const existente = await conexion.query('SELECT * FROM cliente WHERE lower(correo) = $1', [correoNormalizado]);
  if (existente.rows[0]) return mapearCliente(existente.rows[0]);

  const { nombres, apellidos } = separarNombreCompleto(nombre);
  const creado = await conexion.query(
    `INSERT INTO cliente (nombres, apellidos, celular, correo, direccion)
     VALUES ($1, $2, $3, $4, 'Lima')
     RETURNING *`,
    [nombres, apellidos, celular, correoNormalizado]
  );
  return mapearCliente(creado.rows[0]);
}

module.exports = { listar, obtenerPorId, crear, actualizar, obtenerOCrearPorReserva, mapearCliente };
