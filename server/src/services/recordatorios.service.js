// Recordatorios por correo (HU13): citas CONFIRMADAS de mañana y vacunas cuya
// próxima dosis vence en los próximos 7 días (hora de Lima).
// Recepción los envía con el botón "Recordatorios" de la agenda (en Render
// gratuito no hay tareas programadas). Cada envío queda en la tabla recordatorio.

const pool = require('../config/db');
const ErrorHttp = require('../utils/ErrorHttp');
const correosService = require('./correos.service');
const { HOY_LIMA_SQL } = require('../utils/fechas');

// Evita que dos clics (o dos recepcionistas) envíen la misma tanda a la vez.
const LLAVE_BLOQUEO_ENVIO = 7341;

// Pendiente = todavía no tiene un recordatorio ENVIADO. Los PROGRAMADO o
// FALLIDO se vuelven a intentar (se actualiza esa misma fila, no se duplica).
async function citasPendientesDeRecordatorio(conexion = pool) {
  const { rows } = await conexion.query(
    `SELECT ci.id_cita, ci.fecha, to_char(ci.hora, 'HH24:MI') AS hora,
            cl.correo, cl.nombres || ' ' || cl.apellidos AS cliente,
            m.nombre AS mascota, s.nombre AS servicio, s.precio, u.nombres AS veterinario
     FROM cita ci
     JOIN mascota m ON m.id_mascota = ci.id_mascota
     JOIN cliente cl ON cl.id_cliente = m.id_cliente
     JOIN servicio s ON s.id_servicio = ci.id_servicio
     LEFT JOIN usuario u ON u.id_usuario = ci.id_veterinario
     WHERE ci.fecha = ${HOY_LIMA_SQL} + 1
       AND ci.estado = 'CONFIRMADA'
       AND cl.correo IS NOT NULL
       AND NOT EXISTS (
         SELECT 1 FROM recordatorio r WHERE r.id_cita = ci.id_cita AND r.estado = 'ENVIADO'
       )
     ORDER BY ci.hora`
  );
  return rows.map((f) => ({
    id: f.id_cita,
    fecha: f.fecha,
    hora: f.hora,
    correo: f.correo,
    cliente: f.cliente,
    mascota: f.mascota,
    servicio: f.servicio,
    precio: Number(f.precio),
    veterinario: f.veterinario,
  }));
}

async function vacunasPendientesDeRecordatorio(conexion = pool) {
  const { rows } = await conexion.query(
    `SELECT v.id_vacuna, v.nombre AS vacuna, v.proxima_dosis,
            cl.correo, cl.nombres || ' ' || cl.apellidos AS cliente, m.nombre AS mascota
     FROM vacuna v
     JOIN mascota m ON m.id_mascota = v.id_mascota
     JOIN cliente cl ON cl.id_cliente = m.id_cliente
     WHERE v.proxima_dosis BETWEEN ${HOY_LIMA_SQL} AND ${HOY_LIMA_SQL} + 7
       AND cl.correo IS NOT NULL
       AND NOT EXISTS (
         SELECT 1 FROM recordatorio r WHERE r.id_vacuna = v.id_vacuna AND r.estado = 'ENVIADO'
       )
     ORDER BY v.proxima_dosis`
  );
  return rows.map((f) => ({
    id: f.id_vacuna,
    vacuna: f.vacuna,
    proximaDosis: f.proxima_dosis,
    correo: f.correo,
    cliente: f.cliente,
    mascota: f.mascota,
  }));
}

async function listarPendientes(conexion = pool) {
  const [citas, vacunas] = await Promise.all([
    citasPendientesDeRecordatorio(conexion),
    vacunasPendientesDeRecordatorio(conexion),
  ]);
  return { citas, vacunas };
}

// Guarda el resultado del envío: completa la fila PROGRAMADO/FALLIDO que ya
// exista para esa cita o vacuna o, si no hay, crea una nueva.
async function registrarEnvio(conexion, { tipo, idCita = null, idVacuna = null, correo, enviado }) {
  const estado = enviado ? 'ENVIADO' : 'FALLIDO';
  const columna = tipo === 'CITA' ? 'id_cita' : 'id_vacuna';
  const id = tipo === 'CITA' ? idCita : idVacuna;

  const actualizado = await conexion.query(
    `UPDATE recordatorio
     SET estado = $2, correo_destino = $3, fecha_envio = CASE WHEN $4 THEN now() ELSE NULL END
     WHERE id_recordatorio = (
       SELECT id_recordatorio FROM recordatorio
       WHERE ${columna} = $1 AND estado IN ('PROGRAMADO', 'FALLIDO')
       ORDER BY id_recordatorio DESC
       LIMIT 1
     )
     RETURNING id_recordatorio`,
    [id, estado, correo, enviado]
  );
  if (actualizado.rows[0]) return;

  await conexion.query(
    `INSERT INTO recordatorio (id_cita, id_vacuna, tipo, correo_destino, fecha_envio, estado)
     VALUES ($1, $2, $3, $4, CASE WHEN $5 THEN now() ELSE NULL END, $6)`,
    [idCita, idVacuna, tipo, correo, enviado, estado]
  );
}

// Envía todos los recordatorios pendientes y registra cada envío.
async function enviarRecordatoriosPendientes() {
  const conexion = await pool.connect();
  try {
    await conexion.query('BEGIN');
    const bloqueo = await conexion.query('SELECT pg_try_advisory_xact_lock($1) AS libre', [LLAVE_BLOQUEO_ENVIO]);
    if (!bloqueo.rows[0].libre) {
      throw new ErrorHttp(409, 'Los recordatorios ya se están enviando. Espera unos segundos y vuelve a consultar.');
    }

    const { citas, vacunas } = await listarPendientes(conexion);
    const detalle = [];

    for (const cita of citas) {
      const { enviado } = await correosService.enviarRecordatorioDeCita(cita, cita.correo);
      await registrarEnvio(conexion, { tipo: 'CITA', idCita: cita.id, correo: cita.correo, enviado });
      detalle.push({ tipo: 'CITA', mascota: cita.mascota, correo: cita.correo, enviado });
    }
    for (const vacuna of vacunas) {
      const { enviado } = await correosService.enviarRecordatorioDeVacuna(vacuna, vacuna.correo);
      await registrarEnvio(conexion, { tipo: 'VACUNA', idVacuna: vacuna.id, correo: vacuna.correo, enviado });
      detalle.push({ tipo: 'VACUNA', mascota: vacuna.mascota, correo: vacuna.correo, enviado });
    }

    await conexion.query('COMMIT');
    return {
      enviados: detalle.filter((d) => d.enviado).length,
      fallidos: detalle.filter((d) => !d.enviado).length,
      detalle,
    };
  } catch (error) {
    await conexion.query('ROLLBACK');
    throw error;
  } finally {
    conexion.release();
  }
}

module.exports = { listarPendientes, enviarRecordatoriosPendientes };
