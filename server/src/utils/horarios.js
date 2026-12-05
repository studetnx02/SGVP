// Cálculo de horarios disponibles para agendar citas.
// Regla del negocio: la veterinaria atiende de lunes a sábado, de 9:00 a 19:00.
//
// La capacidad de cada franja es el número de profesionales del grupo que
// atiende el servicio: una franja se ofrece mientras al menos uno de ellos
// siga libre, y cada cita ocupa solo la agenda de su profesional.

const HORA_APERTURA_MIN = 9 * 60; // 09:00 en minutos desde medianoche
const HORA_CIERRE_MIN = 19 * 60; // 19:00
const PASO_MIN = 30; // se ofrecen franjas cada 30 minutos
const DURACION_POR_DEFECTO_MIN = 30; // cuando no se indica el servicio

function horaATexto(minutos) {
  const h = String(Math.floor(minutos / 60)).padStart(2, '0');
  const m = String(minutos % 60).padStart(2, '0');
  return `${h}:${m}`;
}

function textoAMinutos(hora) {
  const [h, m] = hora.split(':').map(Number);
  return h * 60 + m;
}

// La veterinaria abre de lunes a sábado (domingo cerrado).
function esDiaLaborable(fechaIso) {
  const dia = new Date(`${fechaIso}T12:00:00`).getDay();
  return dia !== 0;
}

// La cita completa (inicio + duración del servicio) debe caer dentro del horario del local.
function dentroDelHorario(fechaIso, hora, duracionServicioMin) {
  if (!esDiaLaborable(fechaIso) || !/^\d{2}:\d{2}/.test(hora)) return false;
  const inicio = textoAMinutos(hora);
  const fin = inicio + (duracionServicioMin || DURACION_POR_DEFECTO_MIN);
  return inicio >= HORA_APERTURA_MIN && fin <= HORA_CIERRE_MIN;
}

// Profesionales del grupo que siguen libres en [inicio, inicio + duración).
// `citasDelDia` trae { veterinarioId, hora: 'HH:MM', duracionMin } de las citas
// activas (no canceladas) de esos profesionales.
function profesionalesLibresEn(inicio, duracionServicioMin, profesionales, citasDelDia) {
  const fin = inicio + (duracionServicioMin || DURACION_POR_DEFECTO_MIN);
  return profesionales.filter(
    (profesional) =>
      !citasDelDia.some((cita) => {
        if (cita.veterinarioId !== profesional.id) return false;
        const inicioCita = textoAMinutos(cita.hora);
        const finCita = inicioCita + (cita.duracionMin || DURACION_POR_DEFECTO_MIN);
        return inicio < finCita && fin > inicioCita;
      })
  );
}

// Arma la lista de franjas del día con los cupos que le quedan a cada una.
// `minutoMinimo` cierra las franjas que ya empezaron (hoy) o todo el día (un día pasado).
function calcularHorariosLibres(fechaIso, duracionServicioMin, profesionales, citasDelDia, minutoMinimo = 0) {
  if (!fechaIso || !esDiaLaborable(fechaIso)) return [];

  const duracion = duracionServicioMin || DURACION_POR_DEFECTO_MIN;
  const franjas = [];
  for (let inicio = HORA_APERTURA_MIN; inicio + duracion <= HORA_CIERRE_MIN; inicio += PASO_MIN) {
    const cupos = inicio < minutoMinimo ? 0 : profesionalesLibresEn(inicio, duracion, profesionales, citasDelDia).length;
    franjas.push({ hora: horaATexto(inicio), libre: cupos > 0, cupos });
  }
  return franjas;
}

// Confirma justo antes de guardar qué profesionales siguen libres a esa hora.
function profesionalesLibres(hora, duracionServicioMin, profesionales, citasDelDia) {
  return profesionalesLibresEn(textoAMinutos(hora), duracionServicioMin, profesionales, citasDelDia);
}

module.exports = { esDiaLaborable, dentroDelHorario, calcularHorariosLibres, profesionalesLibres, textoAMinutos };
