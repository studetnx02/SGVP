// Fechas del negocio. La veterinaria trabaja en hora de Lima, pero la base de
// datos (Neon) está en GMT y el servidor puede correr en cualquier zona: si se
// usara CURRENT_DATE o new Date() sin más, desde las 19:00 de Lima ya sería
// "mañana" y las atenciones o pagos quedarían con la fecha del día siguiente.

const ErrorHttp = require('./ErrorHttp');

const ZONA_HORARIA = 'America/Lima';

// Fecha de hoy en Lima como 'YYYY-MM-DD' (el mismo formato que las columnas DATE).
function hoyEnLima() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: ZONA_HORARIA }).format(new Date());
}

// Primer minuto del día (desde medianoche) en que todavía se puede empezar una
// cita: hoy, la hora actual de Lima; un día futuro, 0; un día pasado, nunca.
function minutoMinimoDelDia(fechaIso) {
  const hoy = hoyEnLima();
  if (fechaIso > hoy) return 0;
  if (fechaIso < hoy) return Infinity;
  const [hora, minuto] = new Intl.DateTimeFormat('en-GB', {
    timeZone: ZONA_HORARIA,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23'
  })
    .format(new Date())
    .split(':')
    .map(Number);
  return hora * 60 + minuto;
}

// Expresión SQL que pasa a hora de Lima un timestamp guardado por now() en GMT
// (por ejemplo pago.fecha_pago o cita.creado_en).
function enHoraLima(columna) {
  return `(${columna} AT TIME ZONE 'GMT' AT TIME ZONE '${ZONA_HORARIA}')`;
}

// Expresión SQL de la fecha de hoy en Lima (reemplaza a CURRENT_DATE).
const HOY_LIMA_SQL = `(now() AT TIME ZONE '${ZONA_HORARIA}')::date`;

// Una cita no se atiende antes de su fecha. Si la mascota llegó antes, la cita
// se reprograma para hoy desde recepción y recién entonces se registra.
// Devuelve la fecha de hoy, que es la fecha real de la atención.
function exigirQueYaSeaElDia(fechaCita) {
  const hoy = hoyEnLima();
  if (fechaCita > hoy) {
    const [anio, mes, dia] = fechaCita.split('-');
    throw new ErrorHttp(409, `La cita es para el ${dia}/${mes}/${anio}. Si la mascota llegó antes, recepción debe reprogramarla para hoy.`);
  }
  return hoy;
}

module.exports = { hoyEnLima, minutoMinimoDelDia, enHoraLima, exigirQueYaSeaElDia, HOY_LIMA_SQL };
