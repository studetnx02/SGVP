// Registro de atenciones. Cada rol hace su parte:
// - El veterinario registra lo clínico de SUS citas (diagnóstico, vacuna,
//   desparasitación, tratamiento). No marca atendida ni toca el cobro.
// - El groomer no usa el sistema: recepción anota sus observaciones al cerrar
//   la cita (ver pagos.service.js), que es donde también se cobra y se marca ATENDIDA.

const pool = require('../config/db');
const ErrorHttp = require('../utils/ErrorHttp');
const { reglaDelServicio } = require('../config/reglasPorServicio');
const { exigirQueYaSeaElDia } = require('../utils/fechas');
const citasService = require('./citas.service');
const mascotasService = require('./mascotas.service');
const pagosService = require('./pagos.service');

const MOTIVOS_VACUNA = ['RUTINARIA', 'ENFERMEDAD'];

const texto = (valor) => (valor && String(valor).trim()) || null;

// Arma las columnas de la tabla atencion (y la vacuna, si corresponde) según la ficha del servicio.
function armarRegistro(ficha, datos) {
  if (ficha === 'VACUNACION') {
    const vacuna = texto(datos.vacuna);
    if (!vacuna) throw new ErrorHttp(400, 'Indica la vacuna aplicada.');
    if (!MOTIVOS_VACUNA.includes(datos.motivo)) throw new ErrorHttp(400, 'Indica si la vacunación es rutinaria o por enfermedad.');
    const diagnostico = texto(datos.diagnostico);
    if (datos.motivo === 'ENFERMEDAD' && !diagnostico) {
      throw new ErrorHttp(400, 'Si la vacuna es por enfermedad, escribe el diagnóstico.');
    }
    return {
      diagnostico: datos.motivo === 'RUTINARIA' ? 'Vacunación preventiva (rutinaria)' : diagnostico,
      tratamiento: texto(datos.tratamiento),
      indicaciones: texto(datos.indicaciones),
      proximoControl: datos.proximoControl || null,
      vacuna: { nombre: vacuna, proximaDosis: datos.proximaDosis || null },
    };
  }

  if (ficha === 'DESPARASITACION') {
    const producto = texto(datos.producto);
    if (!producto) throw new ErrorHttp(400, 'Indica el producto o medicamento antiparasitario.');
    const dosis = texto(datos.dosis);
    return {
      diagnostico: texto(datos.diagnostico),
      tratamiento: dosis ? `${producto} — ${dosis}` : producto,
      indicaciones: texto(datos.indicaciones),
      proximoControl: datos.proximoControl || null,
      vacuna: null,
    };
  }

  // CONSULTA (consulta general, control y cualquier servicio nuevo del veterinario).
  const diagnostico = texto(datos.diagnostico);
  if (!diagnostico) throw new ErrorHttp(400, 'El diagnóstico es obligatorio.');
  return {
    diagnostico,
    tratamiento: texto(datos.tratamiento),
    indicaciones: texto(datos.indicaciones),
    proximoControl: datos.proximoControl || null,
    vacuna: null,
  };
}

// El veterinario registra lo clínico de una de sus citas.
async function registrarClinica(citaId, usuario, datos) {
  const conexion = await pool.connect();
  try {
    await conexion.query('BEGIN');

    const { rows } = await conexion.query(
      `SELECT ci.id_cita, ci.id_mascota, ci.id_veterinario, ci.fecha, ci.estado, s.nombre AS servicio
       FROM cita ci
       JOIN servicio s ON s.id_servicio = ci.id_servicio
       WHERE ci.id_cita = $1
       FOR UPDATE OF ci`,
      [citaId]
    );
    const cita = rows[0];
    if (!cita) throw new ErrorHttp(404, 'La cita no existe.');
    if (cita.id_veterinario !== usuario.id) throw new ErrorHttp(403, 'Esta cita está asignada a otro profesional.');
    if (cita.estado === 'CANCELADA') throw new ErrorHttp(409, 'La cita está cancelada.');

    const { ficha } = reglaDelServicio(cita.servicio);
    if (ficha === 'GROOMING') throw new ErrorHttp(400, 'El baño y corte lo registra recepción.');

    // La atención lleva la fecha en que el veterinario la guarda (hoy en Lima),
    // no la de la cita, y no se puede registrar una cita de un día futuro.
    const fechaAtencion = exigirQueYaSeaElDia(cita.fecha);
    const registro = armarRegistro(ficha, datos);

    const atencion = await conexion.query(
      `INSERT INTO atencion (id_cita, id_veterinario, fecha, diagnostico, tratamiento, indicaciones, proximo_control)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id_atencion`,
      [cita.id_cita, usuario.id, fechaAtencion, registro.diagnostico, registro.tratamiento, registro.indicaciones, registro.proximoControl]
    );

    if (registro.vacuna) {
      await conexion.query(
        `INSERT INTO vacuna (id_mascota, nombre, fecha_aplicacion, proxima_dosis) VALUES ($1, $2, $3, $4)`,
        [cita.id_mascota, registro.vacuna.nombre, fechaAtencion, registro.vacuna.proximaDosis]
      );
    }

    await conexion.query('COMMIT');
    return { id: atencion.rows[0].id_atencion, citaId: cita.id_cita };
  } catch (error) {
    await conexion.query('ROLLBACK');
    if (error.code === '23505') throw new ErrorHttp(409, 'Esta cita ya tiene una atención registrada.');
    throw error;
  } finally {
    conexion.release();
  }
}

// Todo lo que muestra la pantalla de una cita: el formulario del veterinario y
// el cierre de recepción. El veterinario solo puede ver sus propias citas.
async function obtenerDeCita(citaId, usuario) {
  const cita = await citasService.obtenerPorId(citaId);
  if (!cita) throw new ErrorHttp(404, 'La cita no existe.');
  if (usuario.rol === 'VETERINARIO' && cita.veterinarioId !== usuario.id) {
    throw new ErrorHttp(403, 'Esta cita está asignada a otro profesional.');
  }

  const [mascota, atencionRes] = await Promise.all([
    mascotasService.obtenerPorId(cita.mascotaId),
    pool.query(
      `SELECT a.id_atencion, a.fecha, a.diagnostico, a.tratamiento, a.indicaciones, a.proximo_control, u.nombres AS profesional
       FROM atencion a
       JOIN usuario u ON u.id_usuario = a.id_veterinario
       WHERE a.id_cita = $1`,
      [citaId]
    ),
  ]);

  const fila = atencionRes.rows[0];
  // La tabla vacuna no guarda la cita: se ubica por mascota y fecha de aplicación (= fecha de la atención).
  const vacunaRes =
    fila && cita.ficha === 'VACUNACION'
      ? await pool.query(
          `SELECT nombre, proxima_dosis FROM vacuna
           WHERE id_mascota = $1 AND fecha_aplicacion = $2
           ORDER BY id_vacuna DESC LIMIT 1`,
          [cita.mascotaId, fila.fecha]
        )
      : { rows: [] };
  const atencion = fila
    ? {
        id: fila.id_atencion,
        fecha: fila.fecha,
        diagnostico: fila.diagnostico,
        tratamiento: fila.tratamiento,
        indicaciones: fila.indicaciones,
        proximoControl: fila.proximo_control,
        profesional: fila.profesional,
        vacuna:
          vacunaRes.rows[0]
            ? { nombre: vacunaRes.rows[0].nombre, proximaDosis: vacunaRes.rows[0].proxima_dosis }
            : null,
      }
    : null;

  // Lo del cobro (comprobante y promo) solo le interesa a recepción.
  const cobro = usuario.rol === 'VETERINARIO' ? null : await pagosService.datosDeCobro(cita, atencion?.id);

  return { cita, mascota, atencion, cobro };
}

// Historial general de atenciones de un periodo (todas las mascotas), para la pantalla de Historiales.
async function listar({ desde, hasta }) {
  const { rows } = await pool.query(
    `SELECT a.id_atencion, a.fecha, a.diagnostico, a.tratamiento, a.indicaciones,
            ci.id_mascota, m.nombre AS mascota_nombre,
            u.nombres AS veterinario_nombre,
            s.nombre AS motivo,
            COALESCE(
              (SELECT SUM(d.cantidad * d.precio_unitario) FROM detalle_atencion d WHERE d.id_atencion = a.id_atencion),
              0
            ) AS total
     FROM atencion a
     JOIN cita ci ON ci.id_cita = a.id_cita
     JOIN servicio s ON s.id_servicio = ci.id_servicio
     JOIN mascota m ON m.id_mascota = ci.id_mascota
     JOIN usuario u ON u.id_usuario = a.id_veterinario
     WHERE a.fecha BETWEEN $1 AND $2
     ORDER BY a.fecha DESC, a.id_atencion DESC`,
    [desde, hasta]
  );

  return rows.map((fila) => ({
    id: fila.id_atencion,
    fecha: fila.fecha,
    mascotaId: fila.id_mascota,
    mascota: fila.mascota_nombre,
    motivo: fila.motivo,
    diagnostico: fila.diagnostico,
    tratamiento: fila.tratamiento,
    indicaciones: fila.indicaciones,
    veterinario: fila.veterinario_nombre,
    total: Number(fila.total),
  }));
}

module.exports = { registrarClinica, obtenerDeCita, listar };
