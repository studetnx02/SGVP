const pool = require('../config/db');
const { enHoraLima } = require('../utils/fechas');

const METODOS = ['EFECTIVO', 'YAPE_PLIN', 'TARJETA'];

// desde/hasta son opcionales: sin ellos el resumen es de todo el historial. Con
// ellos, cada indicador se filtra por su propia fecha: citas por cita.fecha,
// atenciones por atencion.fecha y pagos por pago.fecha_pago (en hora de Lima).
// Clientes y mascotas son el total registrado.
async function resumen({ desde, hasta } = {}) {
  const hayPeriodo = Boolean(desde && hasta);
  const filtroCitaFecha = hayPeriodo ? 'WHERE fecha BETWEEN $1 AND $2' : '';
  const filtroAtencionFecha = hayPeriodo ? 'WHERE fecha BETWEEN $1 AND $2' : '';
  const filtroPagoFecha = hayPeriodo ? `WHERE ${enHoraLima('fecha_pago')}::date BETWEEN $1 AND $2` : '';
  const parametros = hayPeriodo ? [desde, hasta] : [];

  const [ingresosRes, totalesRes, porServicioRes, porVeterinarioRes, porMetodoRes] = await Promise.all([
    pool.query(`SELECT COALESCE(SUM(total), 0) AS ingresos, COUNT(*) AS pagos FROM pago ${filtroPagoFecha}`, parametros),
    pool.query(
      `SELECT
         (SELECT COUNT(*) FROM cita ${filtroCitaFecha}) AS total_citas,
         (SELECT COUNT(*) FROM atencion ${filtroAtencionFecha}) AS total_atenciones,
         (SELECT COUNT(*) FROM mascota) AS total_mascotas,
         (SELECT COUNT(*) FROM cliente) AS total_clientes`,
      parametros
    ),
    pool.query(
      `SELECT s.nombre, COUNT(ci.id_cita) AS cantidad
       FROM servicio s
       LEFT JOIN cita ci ON ci.id_servicio = s.id_servicio ${filtroCitaFecha ? 'AND ci.fecha BETWEEN $1 AND $2' : ''}
       GROUP BY s.id_servicio, s.nombre
       ORDER BY cantidad DESC, s.nombre`,
      parametros
    ),
    pool.query(
      `SELECT u.nombres AS nombre,
              COUNT(a.id_atencion) AS atenciones,
              COALESCE(SUM(p.total), 0) AS ingresos
       FROM usuario u
       LEFT JOIN atencion a ON a.id_veterinario = u.id_usuario ${hayPeriodo ? 'AND a.fecha BETWEEN $1 AND $2' : ''}
       LEFT JOIN pago p ON p.id_atencion = a.id_atencion
       WHERE u.rol IN ('VETERINARIO', 'GROOMER')
       GROUP BY u.id_usuario, u.nombres
       ORDER BY u.nombres`,
      parametros
    ),
    pool.query(
      `SELECT metodo, COALESCE(SUM(total), 0) AS monto
       FROM pago ${filtroPagoFecha}
       GROUP BY metodo`,
      parametros
    ),
  ]);

  const ingresos = Number(ingresosRes.rows[0].ingresos);
  const totalPagos = Number(ingresosRes.rows[0].pagos);
  const totalAtenciones = Number(totalesRes.rows[0].total_atenciones);
  const montosPorMetodo = Object.fromEntries(porMetodoRes.rows.map((f) => [f.metodo, Number(f.monto)]));

  return {
    periodo: hayPeriodo ? { desde, hasta } : null,
    ingresos,
    totalAtenciones,
    totalCitas: Number(totalesRes.rows[0].total_citas),
    totalMascotas: Number(totalesRes.rows[0].total_mascotas),
    totalClientes: Number(totalesRes.rows[0].total_clientes),
    totalPagos,
    // Ingreso promedio por atención cobrada (no se cuentan las aún sin cobrar).
    ticketPromedio: totalPagos ? ingresos / totalPagos : 0,
    porServicio: porServicioRes.rows.map((f) => ({ nombre: f.nombre, cantidad: Number(f.cantidad) })),
    porVeterinario: porVeterinarioRes.rows.map((f) => ({
      nombre: f.nombre,
      atenciones: Number(f.atenciones),
      ingresos: Number(f.ingresos),
    })),
    porMetodoPago: METODOS.map((metodo) => ({ nombre: metodo, monto: montosPorMetodo[metodo] || 0 })),
  };
}

module.exports = { resumen };
