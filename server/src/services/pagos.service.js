// Cierre de citas en recepción: es el único lugar donde se cobra y donde una
// cita pasa a ATENDIDA. El veterinario y el groomer no tocan ni el estado ni el pago.
//
// - Servicios del veterinario: se cobra después de que el veterinario registra
//   la atención; al cobrar la cita queda ATENDIDA.
// - Baño y corte: el groomer no usa el sistema. Recepción anota sus observaciones
//   y cobra al final, o cobra por adelantado y marca atendida cuando termina el baño.

const pool = require('../config/db');
const ErrorHttp = require('../utils/ErrorHttp');
const { reglaDelServicio, serviciosConFicha, PROMO_2X1 } = require('../config/reglasPorServicio');
const { enHoraLima, exigirQueYaSeaElDia, hoyEnLima } = require('../utils/fechas');

const METODOS_VALIDOS = ['EFECTIVO', 'YAPE_PLIN', 'TARJETA'];

// Comprobantes de un periodo (fecha del pago en hora de Lima).
async function listar({ desde, hasta }) {
  const { rows } = await pool.query(
    `SELECT p.id_pago, p.total, p.metodo,
            to_char(${enHoraLima('p.fecha_pago')}, 'YYYY-MM-DD') AS fecha_pago,
            m.nombre AS mascota_nombre,
            cl.nombres AS cliente_nombres, cl.apellidos AS cliente_apellidos,
            -- La primera línea del detalle es el servicio de la cita (con "(promo 2x1)" si aplicó).
            COALESCE(
              (SELECT descripcion FROM detalle_atencion d WHERE d.id_atencion = a.id_atencion ORDER BY d.id_detalle LIMIT 1),
              s.nombre
            ) AS concepto
     FROM pago p
     JOIN atencion a ON a.id_atencion = p.id_atencion
     JOIN cita ci ON ci.id_cita = a.id_cita
     JOIN servicio s ON s.id_servicio = ci.id_servicio
     JOIN mascota m ON m.id_mascota = ci.id_mascota
     JOIN cliente cl ON cl.id_cliente = m.id_cliente
     WHERE ${enHoraLima('p.fecha_pago')}::date BETWEEN $1 AND $2
     ORDER BY p.fecha_pago DESC`,
    [desde, hasta]
  );

  return rows.map((fila) => ({
    id: fila.id_pago,
    fecha: fila.fecha_pago,
    mascota: fila.mascota_nombre,
    cliente: `${fila.cliente_nombres} ${fila.cliente_apellidos}`.trim(),
    concepto: fila.concepto,
    metodoPago: fila.metodo,
    total: Number(fila.total),
  }));
}

// Citas listas para cobrar hasta una fecha: las del veterinario que ya tienen
// su atención registrada y los baños (que no esperan registro de nadie).
async function listarPendientes(hasta) {
  const { rows } = await pool.query(
    `SELECT ci.id_cita, ci.fecha, ci.hora, ci.estado,
            s.nombre AS servicio, s.precio,
            m.nombre AS mascota,
            cl.nombres AS cliente_nombres, cl.apellidos AS cliente_apellidos,
            v.nombres AS profesional
     FROM cita ci
     JOIN servicio s ON s.id_servicio = ci.id_servicio
     JOIN mascota m ON m.id_mascota = ci.id_mascota
     JOIN cliente cl ON cl.id_cliente = m.id_cliente
     LEFT JOIN usuario v ON v.id_usuario = ci.id_veterinario
     LEFT JOIN atencion a ON a.id_cita = ci.id_cita
     LEFT JOIN pago p ON p.id_atencion = a.id_atencion
     WHERE ci.fecha <= $1
       AND ci.estado <> 'CANCELADA'
       AND p.id_pago IS NULL
       AND (a.id_atencion IS NOT NULL OR s.nombre = ANY($2::text[]))
     ORDER BY ci.fecha, ci.hora`,
    [hasta, serviciosConFicha('GROOMING')]
  );

  return rows.map((fila) => ({
    id: fila.id_cita,
    fecha: fila.fecha,
    hora: fila.hora.slice(0, 5),
    estado: fila.estado,
    servicio: fila.servicio,
    precio: Number(fila.precio),
    mascota: fila.mascota,
    cliente: `${fila.cliente_nombres} ${fila.cliente_apellidos}`.trim(),
    profesional: fila.profesional,
  }));
}

// ¿Esta cita puede llevar la promo 2x1? Cuenta los baños del mismo cliente ese
// día (no cancelados) y cuántos ya se registraron gratis con la promo: se
// permite un baño gratis por cada dos. Con `bloquear`, toma la fila del cliente
// para que dos cobros simultáneos no apliquen la promo dos veces.
async function estadoPromo2x1(conexion, { citaId, fecha, ficha }, { bloquear = false } = {}) {
  const dia = new Date(`${fecha}T12:00:00`).getDay();
  if (ficha !== PROMO_2X1.ficha || !PROMO_2X1.dias.includes(dia)) {
    return { disponible: false, motivo: 'La promo 2x1 aplica solo a baño y corte los lunes y miércoles.' };
  }

  const clienteRes = await conexion.query(
    `SELECT m.id_cliente FROM cita ci JOIN mascota m ON m.id_mascota = ci.id_mascota WHERE ci.id_cita = $1`,
    [citaId]
  );
  const idCliente = clienteRes.rows[0].id_cliente;
  if (bloquear) {
    await conexion.query('SELECT 1 FROM cliente WHERE id_cliente = $1 FOR NO KEY UPDATE', [idCliente]);
  }

  const { rows } = await conexion.query(
    `SELECT count(*) AS banos,
            count(*) FILTER (WHERE EXISTS (
              SELECT 1 FROM detalle_atencion d
              WHERE d.id_atencion = a.id_atencion AND d.descripcion LIKE '%' || $4
            )) AS gratis
     FROM cita ci
     JOIN mascota m ON m.id_mascota = ci.id_mascota
     JOIN servicio s ON s.id_servicio = ci.id_servicio
     LEFT JOIN atencion a ON a.id_cita = ci.id_cita
     WHERE ci.fecha = $1
       AND ci.estado <> 'CANCELADA'
       AND m.id_cliente = $2
       AND s.nombre = ANY($3::text[])`,
    [fecha, idCliente, serviciosConFicha(PROMO_2X1.ficha), PROMO_2X1.etiqueta]
  );
  const banos = Number(rows[0].banos);
  const gratis = Number(rows[0].gratis);

  if (Math.floor(banos / 2) > gratis) {
    return { disponible: true, motivo: `El cliente tiene ${banos} baños hoy: uno de cada dos no se cobra.` };
  }
  return {
    disponible: false,
    motivo: banos < 2
      ? 'La promo 2x1 necesita dos baños del mismo cliente el mismo día.'
      : 'La promo 2x1 de este cliente ya se aplicó hoy.',
  };
}

// Lo que necesita la pantalla de cierre: la línea del servicio, el pago (si ya
// se cobró) y si la promo 2x1 está disponible.
async function datosDeCobro(cita, idAtencion) {
  let pago = null;
  if (idAtencion) {
    const pagoRes = await pool.query(
      `SELECT total, metodo, to_char(${enHoraLima('fecha_pago')}, 'YYYY-MM-DD HH24:MI') AS fecha FROM pago WHERE id_atencion = $1`,
      [idAtencion]
    );
    if (pagoRes.rows[0]) {
      const detalle = await pool.query(
        `SELECT descripcion, cantidad, precio_unitario FROM detalle_atencion WHERE id_atencion = $1 ORDER BY id_detalle`,
        [idAtencion]
      );
      pago = {
        total: Number(pagoRes.rows[0].total),
        metodoPago: pagoRes.rows[0].metodo,
        fecha: pagoRes.rows[0].fecha,
        items: detalle.rows.map((d) => ({
          descripcion: d.descripcion,
          cantidad: d.cantidad,
          precio: Number(d.precio_unitario),
        })),
      };
    }
  }

  return {
    servicio: { descripcion: cita.servicio, precio: cita.precio },
    pago,
    promo2x1: pago ? { disponible: false, motivo: '' } : await estadoPromo2x1(pool, { citaId: cita.id, fecha: cita.fecha, ficha: cita.ficha }),
  };
}

function leerExtras(extras) {
  return (extras || [])
    .filter((item) => item.descripcion && String(item.descripcion).trim() !== '')
    .map((item) => {
      const cantidad = Number(item.cantidad);
      const precio = Number(item.precio);
      if (!Number.isInteger(cantidad) || cantidad <= 0) throw new ErrorHttp(400, 'La cantidad de cada ítem debe ser un entero mayor que cero.');
      if (!Number.isFinite(precio) || precio < 0) throw new ErrorHttp(400, 'El precio de cada ítem no puede ser negativo.');
      return { descripcion: String(item.descripcion).trim(), cantidad, precio };
    });
}

// Bloquea la cita y trae lo necesario para cerrarla.
async function citaParaCerrar(conexion, citaId) {
  const { rows } = await conexion.query(
    `SELECT ci.id_cita, ci.id_servicio, ci.id_veterinario, ci.fecha, ci.estado,
            s.nombre AS servicio, s.precio,
            a.id_atencion, p.id_pago
     FROM cita ci
     JOIN servicio s ON s.id_servicio = ci.id_servicio
     LEFT JOIN atencion a ON a.id_cita = ci.id_cita
     LEFT JOIN pago p ON p.id_atencion = a.id_atencion
     WHERE ci.id_cita = $1
     FOR UPDATE OF ci`,
    [citaId]
  );
  const cita = rows[0];
  if (!cita) throw new ErrorHttp(404, 'La cita no existe.');
  if (cita.estado === 'CANCELADA') throw new ErrorHttp(409, 'La cita está cancelada.');
  return { ...cita, ficha: reglaDelServicio(cita.servicio).ficha };
}

// Cobro de una cita. El servicio de la cita se cobra siempre a precio de
// catálogo (o 0 con la promo 2x1); `extras` son los productos o medicamentos
// adicionales. El total se calcula aquí, nunca se toma del navegador.
// `marcarAtendida: false` solo se acepta en baño y corte (cobro por adelantado).
async function cobrarCita(citaId, { extras, metodoPago, observaciones, aplicarPromo, marcarAtendida }) {
  if (!METODOS_VALIDOS.includes(metodoPago)) throw new ErrorHttp(400, 'El método de pago no es válido.');
  const lineasExtra = leerExtras(extras);

  const conexion = await pool.connect();
  try {
    await conexion.query('BEGIN');

    const cita = await citaParaCerrar(conexion, citaId);
    if (cita.id_pago) throw new ErrorHttp(409, 'Esta cita ya está pagada.');

    const esGrooming = cita.ficha === 'GROOMING';
    if (!esGrooming && marcarAtendida === false) {
      throw new ErrorHttp(400, 'Solo el baño y corte se puede cobrar por adelantado.');
    }
    const cerrar = !esGrooming || marcarAtendida !== false;
    // Una cita futura solo se puede cobrar por adelantado (baño), nunca marcar atendida.
    const hoy = cerrar ? exigirQueYaSeaElDia(cita.fecha) : hoyEnLima();

    let idAtencion = cita.id_atencion;
    if (!esGrooming && !idAtencion) {
      throw new ErrorHttp(409, 'El veterinario todavía no registra la atención de esta cita.');
    }
    if (esGrooming && !idAtencion) {
      // El baño queda registrado a nombre del groomer asignado a la cita, sin
      // diagnóstico. Si se cobra por adelantado, la fecha se corrige al marcarlo atendido.
      const creada = await conexion.query(
        `INSERT INTO atencion (id_cita, id_veterinario, fecha, indicaciones)
         VALUES ($1, $2, $3, $4)
         RETURNING id_atencion`,
        [cita.id_cita, cita.id_veterinario, hoy, (observaciones && observaciones.trim()) || null]
      );
      idAtencion = creada.rows[0].id_atencion;
    }

    let conPromo = false;
    if (aplicarPromo) {
      const promo = await estadoPromo2x1(conexion, { citaId: cita.id_cita, fecha: cita.fecha, ficha: cita.ficha }, { bloquear: true });
      if (!promo.disponible) throw new ErrorHttp(400, promo.motivo);
      conPromo = true;
    }

    const lineas = [
      {
        idServicio: cita.id_servicio,
        descripcion: conPromo ? `${cita.servicio} ${PROMO_2X1.etiqueta}` : cita.servicio,
        cantidad: 1,
        precio: conPromo ? 0 : Number(cita.precio),
      },
      ...lineasExtra.map((item) => ({ ...item, idServicio: null })),
    ];

    let total = 0;
    for (const linea of lineas) {
      await conexion.query(
        `INSERT INTO detalle_atencion (id_atencion, id_servicio, descripcion, cantidad, precio_unitario)
         VALUES ($1, $2, $3, $4, $5)`,
        [idAtencion, linea.idServicio, linea.descripcion, linea.cantidad, linea.precio]
      );
      total += linea.cantidad * linea.precio;
    }

    await conexion.query(`INSERT INTO pago (id_atencion, total, metodo) VALUES ($1, $2, $3)`, [idAtencion, total, metodoPago]);

    if (cerrar) {
      await conexion.query(`UPDATE cita SET estado = 'ATENDIDA' WHERE id_cita = $1`, [cita.id_cita]);
    }

    await conexion.query('COMMIT');
    return { citaId: cita.id_cita, total, metodoPago, conPromo, atendida: cerrar };
  } catch (error) {
    await conexion.query('ROLLBACK');
    if (error.code === '23505') throw new ErrorHttp(409, 'Esta cita ya está pagada.');
    throw error;
  } finally {
    conexion.release();
  }
}

// Baño cobrado por adelantado: cuando el groomer termina, recepción marca la
// cita como atendida y anota lo que el groomer le comentó.
async function marcarAtendida(citaId, { observaciones }) {
  const conexion = await pool.connect();
  try {
    await conexion.query('BEGIN');

    const cita = await citaParaCerrar(conexion, citaId);
    if (cita.estado === 'ATENDIDA') throw new ErrorHttp(409, 'La cita ya fue atendida.');
    if (!cita.id_pago) throw new ErrorHttp(409, 'Esta cita todavía no tiene cobro: usa "Marcar atendida y cobrar".');
    const hoy = exigirQueYaSeaElDia(cita.fecha);

    // La atención toma la fecha real del baño (hoy), no la del cobro adelantado.
    await conexion.query(
      'UPDATE atencion SET fecha = $1, indicaciones = COALESCE($2, indicaciones) WHERE id_atencion = $3',
      [hoy, (observaciones && observaciones.trim()) || null, cita.id_atencion]
    );
    await conexion.query(`UPDATE cita SET estado = 'ATENDIDA' WHERE id_cita = $1`, [cita.id_cita]);

    await conexion.query('COMMIT');
    return { citaId: cita.id_cita, atendida: true };
  } catch (error) {
    await conexion.query('ROLLBACK');
    throw error;
  } finally {
    conexion.release();
  }
}

module.exports = { listar, listarPendientes, datosDeCobro, cobrarCita, marcarAtendida };
