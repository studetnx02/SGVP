const pool = require('../config/db');
const ErrorHttp = require('../utils/ErrorHttp');
const clientesService = require('./clientes.service');
const mascotasService = require('./mascotas.service');
const correosService = require('./correos.service');
const { reglaDelServicio, rolesDelServicio } = require('../config/reglasPorServicio');
const { dentroDelHorario, calcularHorariosLibres, profesionalesLibres, textoAMinutos } = require('../utils/horarios');
const { hoyEnLima, minutoMinimoDelDia } = require('../utils/fechas');
const { validarCelular, validarCorreo, exigirFecha, exigirHora, exigirId } = require('../utils/validaciones');

const ESTADOS_VALIDOS = ['PENDIENTE', 'CONFIRMADA', 'EN_ATENCION', 'ATENDIDA', 'CANCELADA'];

const MENSAJE_HORARIO_TOMADO = 'El horario ya no está disponible.';

const SELECT_CON_DETALLE = `
  SELECT ci.id_cita, ci.fecha, ci.hora, ci.estado, ci.origen,
         ci.id_mascota, ci.id_servicio, ci.id_veterinario,
         m.nombre AS mascota_nombre,
         cl.nombres AS cliente_nombres, cl.apellidos AS cliente_apellidos,
         s.nombre AS servicio_nombre, s.precio AS servicio_precio, s.duracion_min,
         v.nombres AS veterinario_nombre,
         a.id_atencion, a.fecha AS atencion_fecha, p.id_pago
  FROM cita ci
  JOIN mascota m ON m.id_mascota = ci.id_mascota
  JOIN cliente cl ON cl.id_cliente = m.id_cliente
  JOIN servicio s ON s.id_servicio = ci.id_servicio
  LEFT JOIN usuario v ON v.id_usuario = ci.id_veterinario
  LEFT JOIN atencion a ON a.id_cita = ci.id_cita
  LEFT JOIN pago p ON p.id_atencion = a.id_atencion
`;

function mapearCita(fila) {
  return {
    id: fila.id_cita,
    fecha: fila.fecha,
    hora: fila.hora.slice(0, 5),
    estado: fila.estado,
    origen: fila.origen,
    mascotaId: fila.id_mascota,
    servicioId: fila.id_servicio,
    veterinarioId: fila.id_veterinario,
    mascota: fila.mascota_nombre,
    cliente: `${fila.cliente_nombres} ${fila.cliente_apellidos}`.trim(),
    servicio: fila.servicio_nombre,
    precio: Number(fila.servicio_precio),
    veterinario: fila.veterinario_nombre || null,
    // Qué registro le toca (ver config/reglasPorServicio.js) y en qué punto del cierre está.
    ficha: reglaDelServicio(fila.servicio_nombre).ficha,
    tieneAtencion: fila.id_atencion != null,
    fechaAtencion: fila.atencion_fecha || null,
    pagada: fila.id_pago != null,
  };
}

// Filtra en SQL por fecha (o periodo) y estado, que es el índice idx_cita_fecha,
// y por profesional. El controlador exige siempre un día o un periodo acotado.
async function listar({ fecha, desde, hasta, estado, veterinarioId } = {}) {
  const condiciones = [];
  const parametros = [];

  if (fecha) {
    parametros.push(fecha);
    condiciones.push(`ci.fecha = $${parametros.length}`);
  }
  if (desde && hasta) {
    parametros.push(desde, hasta);
    condiciones.push(`ci.fecha BETWEEN $${parametros.length - 1} AND $${parametros.length}`);
  }
  if (estado) {
    parametros.push(estado);
    condiciones.push(`ci.estado = $${parametros.length}`);
  }
  if (veterinarioId) {
    parametros.push(veterinarioId);
    condiciones.push(`ci.id_veterinario = $${parametros.length}`);
  }

  const where = condiciones.length ? `WHERE ${condiciones.join(' AND ')}` : '';
  // Puede haber varias citas a la misma hora (una por profesional): se ordenan por profesional dentro de cada hora.
  const { rows } = await pool.query(
    `${SELECT_CON_DETALLE} ${where} ORDER BY ci.fecha, ci.hora, v.nombres NULLS LAST`,
    parametros
  );
  return rows.map(mapearCita);
}

// Manda al dueño la confirmación de una cita (nueva de mostrador o reprogramada)
// después del COMMIT y sin esperar: si el correo falla o el cliente no tiene
// correo, la operación ya quedó guardada y el error solo se registra en consola.
function avisarPorCorreo(idCita, opciones = {}) {
  (async () => {
    const { rows } = await pool.query(
      `SELECT cl.correo
       FROM cita ci
       JOIN mascota m ON m.id_mascota = ci.id_mascota
       JOIN cliente cl ON cl.id_cliente = m.id_cliente
       WHERE ci.id_cita = $1`,
      [idCita]
    );
    const correo = rows[0]?.correo;
    if (!correo) return;
    const cita = await obtenerPorId(idCita);
    await correosService.enviarConfirmacionDeCita(cita, correo, opciones);
  })().catch((error) => console.error(`No se pudo enviar el correo de la cita ${idCita}:`, error.message));
}

async function obtenerPorId(id) {
  const { rows } = await pool.query(`${SELECT_CON_DETALLE} WHERE ci.id_cita = $1`, [id]);
  return rows[0] ? mapearCita(rows[0]) : null;
}

// Con veterinarioId cuenta solo las citas de ese profesional (agenda del veterinario).
async function obtenerResumenDia(fecha, veterinarioId = null) {
  const { rows } = await pool.query(
    `SELECT
       count(*) AS total,
       count(*) FILTER (WHERE estado = 'PENDIENTE') AS pendientes,
       count(*) FILTER (WHERE estado = 'ATENDIDA') AS atendidas
     FROM cita
     WHERE fecha = $1 AND ($2::int IS NULL OR id_veterinario = $2)`,
    [fecha, veterinarioId]
  );
  const fila = rows[0];
  return {
    total: Number(fila.total),
    pendientes: Number(fila.pendientes),
    atendidas: Number(fila.atendidas),
  };
}

async function obtenerServicio(conexion, servicioId, { soloActivos = false, statusSiNoExiste = 404 } = {}) {
  const { rows } = await conexion.query(
    `SELECT id_servicio, nombre, duracion_min FROM servicio
     WHERE id_servicio = $1 ${soloActivos ? 'AND activo = true' : ''}`,
    [servicioId]
  );
  if (!rows[0]) {
    throw new ErrorHttp(statusSiNoExiste, soloActivos ? 'El servicio elegido no existe o ya no se ofrece.' : 'El servicio elegido no existe.');
  }
  return rows[0];
}

// Grupo de profesionales activos con los roles indicados (ver config/rolesPorServicio.js).
// Con `bloquear`, sus filas quedan tomadas hasta el fin de la transacción: dos
// reservas para el mismo grupo se ejecutan una detrás de otra, y la segunda ya
// ve la cita que guardó la primera. El orden por id evita bloqueos cruzados.
async function profesionalesDelGrupo(conexion, roles, { bloquear = false } = {}) {
  const { rows } = await conexion.query(
    `SELECT id_usuario, nombres, rol
     FROM usuario
     WHERE rol = ANY($1::text[]) AND activo = true
     ORDER BY id_usuario
     ${bloquear ? 'FOR NO KEY UPDATE' : ''}`,
    [roles]
  );
  return rows.map((fila) => ({ id: fila.id_usuario, nombre: fila.nombres, rol: fila.rol }));
}

// Citas activas (no canceladas) de un día, solo de los profesionales indicados.
// Filtra por id_veterinario + fecha, que es el índice de uq_cita_horario.
// Al reprogramar se excluye la propia cita para que no choque consigo misma.
async function citasActivasDeProfesionales(conexion, fecha, idsProfesionales, idCitaExcluida = null) {
  const { rows } = await conexion.query(
    `SELECT ci.id_veterinario, ci.hora, s.duracion_min
     FROM cita ci
     JOIN servicio s ON s.id_servicio = ci.id_servicio
     WHERE ci.id_veterinario = ANY($1::int[])
       AND ci.fecha = $2
       AND ci.estado <> 'CANCELADA'
       AND ($3::int IS NULL OR ci.id_cita <> $3)`,
    [idsProfesionales, fecha, idCitaExcluida]
  );
  return rows.map((fila) => ({
    veterinarioId: fila.id_veterinario,
    hora: fila.hora.slice(0, 5),
    duracionMin: fila.duracion_min,
  }));
}

// Profesionales activos que atienden un servicio (para el selector de la reserva web).
async function listarProfesionales(servicioId) {
  const servicio = servicioId ? await obtenerServicio(pool, servicioId, { statusSiNoExiste: 400 }) : null;
  const grupo = await profesionalesDelGrupo(pool, rolesDelServicio(servicio?.nombre));
  return grupo.map(({ id, nombre }) => ({ id, nombre }));
}

// Sin profesional: los cupos de cada franja son los profesionales del grupo que siguen libres.
// Con profesional: se calcula solo contra la agenda de esa persona.
async function disponibilidad(fecha, servicioId, profesionalId) {
  // Un servicio que no existe es un pedido inválido: antes se ignoraba y se
  // devolvía la disponibilidad general sin avisar.
  const servicio = servicioId ? await obtenerServicio(pool, servicioId, { statusSiNoExiste: 400 }) : null;
  let profesionales = await profesionalesDelGrupo(pool, rolesDelServicio(servicio?.nombre));
  if (profesionalId) {
    profesionales = profesionales.filter((p) => p.id === profesionalId);
    if (!profesionales.length) throw new ErrorHttp(400, 'Ese profesional no atiende el servicio elegido.');
  }
  const citas = await citasActivasDeProfesionales(pool, fecha, profesionales.map((p) => p.id));
  // Hoy no se ofrecen las franjas que ya empezaron (hora de Lima).
  return calcularHorariosLibres(fecha, servicio?.duracion_min, profesionales, citas, minutoMinimoDelDia(fecha));
}

// Decide quién atiende la cita, dentro de la transacción abierta en `conexion`
// y justo antes de guardarla (el asistente mostró los horarios hace un rato y
// otra reserva pudo ganar el cupo en el medio).
// - exigidoId: el cliente o la recepción eligió a alguien; solo vale si sigue libre.
// - preferidoId: al reprogramar se mantiene al profesional original si sigue libre.
// - Si no, de los libres se elige al que tenga menos citas ese día, para repartir la carga.
// Si nadie del grupo está libre, responde 409.
async function asignarProfesional(conexion, { servicio, fecha, hora, exigidoId = null, preferidoId = null, idCitaExcluida = null }) {
  exigirFecha(fecha);
  exigirHora(hora);
  // Vale para reservar, registrar en mostrador y reprogramar: nunca hacia un día que ya pasó.
  if (fecha < hoyEnLima()) {
    throw new ErrorHttp(400, 'No se pueden agendar citas en una fecha pasada.');
  }
  if (/^\d{2}:\d{2}/.test(hora) && textoAMinutos(hora) < minutoMinimoDelDia(fecha)) {
    throw new ErrorHttp(400, 'Esa hora ya pasó. Elige un horario posterior.');
  }
  if (!dentroDelHorario(fecha, hora, servicio.duracion_min)) {
    throw new ErrorHttp(400, 'La hora elegida está fuera del horario de atención (lunes a sábado, de 9:00 a 19:00).');
  }

  const grupo = await profesionalesDelGrupo(conexion, rolesDelServicio(servicio.nombre), { bloquear: true });
  const candidatos = exigidoId ? grupo.filter((p) => p.id === exigidoId) : grupo;
  if (exigidoId && !candidatos.length) throw new ErrorHttp(400, 'Ese profesional no atiende el servicio elegido.');

  const citas = await citasActivasDeProfesionales(conexion, fecha, grupo.map((p) => p.id), idCitaExcluida);
  const libres = profesionalesLibres(hora, servicio.duracion_min, candidatos, citas);
  if (!libres.length) throw new ErrorHttp(409, MENSAJE_HORARIO_TOMADO);

  const preferido = libres.find((p) => p.id === preferidoId);
  if (preferido) return preferido;

  const citasDelDia = (id) => citas.filter((c) => c.veterinarioId === id).length;
  libres.sort((a, b) => citasDelDia(a.id) - citasDelDia(b.id) || a.id - b.id);
  return libres[0];
}

// El body puede traer el profesional como veterinarioId (front) o id_veterinario.
function leerProfesional(valor) {
  if (valor === undefined || valor === null || valor === '') return null;
  const id = Number(valor);
  if (!Number.isInteger(id) || id <= 0) throw new ErrorHttp(400, 'El profesional indicado no es válido.');
  return id;
}

// Reserva pública: crea al cliente y a la mascota si hacen falta, y registra
// la cita en un solo paso. Todo dentro de una transacción para no dejar
// datos a medio guardar si algo falla.
async function crearReservaPublica({ cliente: datosCliente, mascota, servicioId, fecha, hora, veterinarioId, id_veterinario }) {
  if (!datosCliente?.nombre || !datosCliente?.celular || !datosCliente?.correo) {
    throw new ErrorHttp(400, 'Completa los datos de contacto del cliente.');
  }
  const cliente = {
    nombre: String(datosCliente.nombre).trim(),
    celular: validarCelular(datosCliente.celular),
    correo: validarCorreo(datosCliente.correo, { obligatorio: true }),
  };
  if (!mascota?.nombre || !mascota?.especie) {
    throw new ErrorHttp(400, 'Completa los datos de la mascota.');
  }
  if (!servicioId || !fecha || !hora) {
    throw new ErrorHttp(400, 'Elige el servicio, la fecha y la hora.');
  }
  const exigidoId = leerProfesional(veterinarioId ?? id_veterinario);
  exigirId(servicioId, 'servicio');

  const conexion = await pool.connect();
  try {
    await conexion.query('BEGIN');

    const servicio = await obtenerServicio(conexion, servicioId, { soloActivos: true });
    const profesional = await asignarProfesional(conexion, { servicio, fecha, hora, exigidoId });

    const clienteGuardado = await clientesService.obtenerOCrearPorReserva(conexion, cliente);
    const idMascota = await mascotasService.obtenerOCrearPorReserva(conexion, clienteGuardado.id, mascota);

    const citaCreada = await conexion.query(
      `INSERT INTO cita (id_mascota, id_servicio, id_veterinario, fecha, hora, estado, origen)
       VALUES ($1, $2, $3, $4, $5, 'PENDIENTE', 'WEB')
       RETURNING id_cita`,
      [idMascota, servicio.id_servicio, profesional.id, fecha, hora]
    );

    await conexion.query('COMMIT');

    const citaGuardada = await obtenerPorId(citaCreada.rows[0].id_cita);

    // El correo se manda después del COMMIT y sin await bloqueante sobre la
    // respuesta: la cita ya está guardada, así que si el correo falla el
    // cliente igual tiene su cita (enviarCorreo nunca lanza, solo registra).
    correosService.enviarConfirmacionDeCita(citaGuardada, clienteGuardado.correo);

    return citaGuardada;
  } catch (error) {
    await conexion.query('ROLLBACK');
    // Última barrera: la restricción uq_cita_horario (id_veterinario, fecha, hora).
    if (error.code === '23505') throw new ErrorHttp(409, MENSAJE_HORARIO_TOMADO);
    throw error;
  } finally {
    conexion.release();
  }
}

// Cita registrada desde el mostrador por recepción (mascota y cliente ya existen).
// Si no se elige profesional, se asigna igual que en la reserva web.
async function crearCitaMostrador({ mascotaId, servicioId, veterinarioId, fecha, hora, estado }) {
  if (!mascotaId || !servicioId || !fecha || !hora) {
    throw new ErrorHttp(400, 'Elige la mascota, el servicio y la hora.');
  }
  const estadoFinal = estado && ESTADOS_VALIDOS.includes(estado) ? estado : 'CONFIRMADA';
  const exigidoId = leerProfesional(veterinarioId);

  const conexion = await pool.connect();
  try {
    await conexion.query('BEGIN');

    // Un servicio desactivado ya no se ofrece, tampoco en el mostrador.
    const servicio = await obtenerServicio(conexion, servicioId, { soloActivos: true });
    const profesional = await asignarProfesional(conexion, { servicio, fecha, hora, exigidoId });

    const { rows } = await conexion.query(
      `INSERT INTO cita (id_mascota, id_servicio, id_veterinario, fecha, hora, estado, origen)
       VALUES ($1, $2, $3, $4, $5, $6, 'MOSTRADOR')
       RETURNING id_cita`,
      [mascotaId, servicioId, profesional.id, fecha, hora, estadoFinal]
    );

    await conexion.query('COMMIT');
    avisarPorCorreo(rows[0].id_cita);
    return obtenerPorId(rows[0].id_cita);
  } catch (error) {
    await conexion.query('ROLLBACK');
    if (error.code === '23505') throw new ErrorHttp(409, MENSAJE_HORARIO_TOMADO);
    throw error;
  } finally {
    conexion.release();
  }
}

// Confirmar, reprogramar, cancelar o pasar a atención: todo son cambios parciales sobre la cita.
// Si la cita va a ocupar un horario (cambia fecha, hora o profesional, o se
// reactiva una cancelada), se valida contra el grupo como una reserva nueva:
// se mantiene al profesional original si sigue libre y, si no, se reasigna.
// ATENDIDA no se pone desde aquí: solo al cerrar la cita en recepción (pagos.service.js).
async function actualizar(id, cambios) {
  if (cambios.estado !== undefined && !ESTADOS_VALIDOS.includes(cambios.estado)) {
    throw new ErrorHttp(400, 'El estado de la cita no es válido.');
  }
  if (cambios.estado === 'ATENDIDA') {
    throw new ErrorHttp(400, 'Para marcar la cita como atendida usa "Registrar atención y cobro".');
  }
  const cambiaHorario = ['fecha', 'hora', 'veterinarioId'].some((campo) => cambios[campo] !== undefined);
  if (cambios.estado === undefined && !cambiaHorario) {
    throw new ErrorHttp(400, 'No enviaste ningún cambio para la cita.');
  }
  const exigidoId = cambios.veterinarioId !== undefined ? leerProfesional(cambios.veterinarioId) : null;
  if (cambios.fecha !== undefined) cambios.fecha = exigirFecha(cambios.fecha);
  if (cambios.hora !== undefined) cambios.hora = exigirHora(cambios.hora);

  const conexion = await pool.connect();
  try {
    await conexion.query('BEGIN');

    const { rows } = await conexion.query(
      `SELECT ci.fecha, ci.hora, ci.estado, ci.id_veterinario, s.nombre, s.duracion_min
       FROM cita ci
       JOIN servicio s ON s.id_servicio = ci.id_servicio
       WHERE ci.id_cita = $1
       FOR UPDATE OF ci`,
      [id]
    );
    const actual = rows[0];
    if (!actual) throw new ErrorHttp(404, 'La cita no existe.');
    if (actual.estado === 'ATENDIDA') throw new ErrorHttp(409, 'La cita ya fue atendida y no se puede modificar.');

    const nueva = {
      fecha: cambios.fecha ?? actual.fecha,
      hora: (cambios.hora ?? actual.hora).slice(0, 5),
      estado: cambios.estado ?? actual.estado,
      veterinarioId: exigidoId ?? actual.id_veterinario,
    };

    const reactivaCancelada = actual.estado === 'CANCELADA' && nueva.estado !== 'CANCELADA';
    if (nueva.estado !== 'CANCELADA' && (cambiaHorario || reactivaCancelada)) {
      const profesional = await asignarProfesional(conexion, {
        servicio: actual,
        fecha: nueva.fecha,
        hora: nueva.hora,
        exigidoId,
        preferidoId: actual.id_veterinario,
        idCitaExcluida: id,
      });
      nueva.veterinarioId = profesional.id;
    }

    await conexion.query(
      `UPDATE cita SET fecha = $1, hora = $2, estado = $3, id_veterinario = $4 WHERE id_cita = $5`,
      [nueva.fecha, nueva.hora, nueva.estado, nueva.veterinarioId, id]
    );

    await conexion.query('COMMIT');

    // Si cambió el día o la hora (y la cita sigue activa), se avisa al cliente.
    const reprogramada = nueva.fecha !== actual.fecha || nueva.hora !== actual.hora.slice(0, 5);
    if (reprogramada && nueva.estado !== 'CANCELADA') avisarPorCorreo(id, { reprogramada: true });

    return obtenerPorId(id);
  } catch (error) {
    await conexion.query('ROLLBACK');
    if (error.code === '23505') throw new ErrorHttp(409, MENSAJE_HORARIO_TOMADO);
    throw error;
  } finally {
    conexion.release();
  }
}

module.exports = {
  listar,
  obtenerPorId,
  obtenerResumenDia,
  listarProfesionales,
  disponibilidad,
  crearReservaPublica,
  crearCitaMostrador,
  actualizar,
  mapearCita,
};
