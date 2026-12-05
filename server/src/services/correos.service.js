// Armado y envío de los correos que manda el sistema.
// Las plantillas viven acá para que las pantallas y los otros servicios
// no tengan que saber nada de HTML ni de nodemailer.
//
// Regla: enviarCorreo nunca lanza. Si un correo falla, la operación que lo
// disparó (reserva, cita de mostrador, reprogramación) sigue adelante y el
// error solo queda en la consola.

const { enviarCorreo } = require('../config/correo');

const COLOR_AZUL = '#016ca5';

// Fecha legible en español: "lunes 5 de octubre de 2026".
function fechaEnTexto(fechaIso) {
  const fecha = new Date(`${fechaIso}T12:00:00`);
  return fecha.toLocaleDateString('es-PE', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

// Los nombres los escriben los clientes en la reserva web: se escapan para que
// nadie pueda inyectar HTML (enlaces, imágenes) en los correos de la veterinaria.
function escaparHtml(valor) {
  return String(valor ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const fila = (clave, valor) =>
  `<tr><td style="padding: 6px 0; color: #6b8290;">${clave}</td><td style="text-align: right;"><strong>${escaparHtml(valor)}</strong></td></tr>`;

// Estructura común de todos los correos: cabecera, saludo, tabla de datos y pie.
function plantilla({ subtitulo, saludo, intro, filas, destacado, cierre }) {
  return `
  <div style="font-family: Arial, Helvetica, sans-serif; color: #1f3345; max-width: 520px;">
    <div style="background: ${COLOR_AZUL}; color: #fff; padding: 18px 20px; border-radius: 8px 8px 0 0;">
      <div style="font-size: 18px; font-weight: bold;">VETERINARIA PARAÍSO – PET SHOP</div>
      <div style="font-size: 13px;">${subtitulo}</div>
    </div>

    <div style="border: 1px solid #d6e2df; border-top: none; padding: 20px; border-radius: 0 0 8px 8px;">
      <p>Hola <strong>${escaparHtml(saludo)}</strong>, ${intro}</p>

      <table style="width: 100%; border-collapse: collapse; font-size: 14px;">
        ${filas.join('\n        ')}
      </table>

      ${destacado ? `<p style="background: #eaf4fa; padding: 12px; border-radius: 6px; font-size: 14px;">${destacado}</p>` : ''}

      <p style="font-size: 13px; color: #6b8290;">${cierre}</p>

      <p style="font-size: 12px; color: #6b8290; border-top: 1px solid #d6e2df; padding-top: 12px;">
        Veterinaria Paraíso – Pet Shop · Lima · Atención de lunes a sábado, 9:00 a 19:00
      </p>
    </div>
  </div>`;
}

const codigoReserva = (cita) => `R-${String(cita.id).padStart(4, '0')}`;

function filasDeCita(cita) {
  return [
    fila('Mascota', cita.mascota),
    fila('Servicio', cita.servicio),
    fila('Fecha', fechaEnTexto(cita.fecha)),
    fila('Hora', cita.hora),
    ...(cita.veterinario ? [fila('Te atiende', cita.veterinario)] : []),
    fila('Total a pagar', `S/ ${Number(cita.precio).toFixed(2)}`),
  ];
}

// Confirmación de una cita nueva (reserva web o mostrador) o reprogramada.
// `cita` es la cita enriquecida de citas.service (nombres, no solo ids).
async function enviarConfirmacionDeCita(cita, correoDestino, { reprogramada = false } = {}) {
  if (!correoDestino) return { enviado: false, urlPrevisualizacion: null };

  return enviarCorreo({
    para: correoDestino,
    asunto: reprogramada
      ? `Tu cita fue reprogramada · ${fechaEnTexto(cita.fecha)} ${cita.hora}`
      : `Tu cita en Veterinaria Paraíso · ${fechaEnTexto(cita.fecha)} ${cita.hora}`,
    html: plantilla({
      subtitulo: reprogramada ? 'Tu cita fue reprogramada' : 'Confirmación de tu cita',
      saludo: cita.cliente,
      intro: reprogramada ? 'cambiamos la fecha u hora de tu cita. Estos son los nuevos datos:' : 'tu cita quedó registrada.',
      filas: filasDeCita(cita),
      destacado: `Código de reserva: <strong>${codigoReserva(cita)}</strong>`,
      cierre: 'Te esperamos unos minutos antes de tu hora. Si no puedes asistir, escríbenos para reprogramar.',
    }),
  });
}

// Recordatorio de una cita de mañana.
async function enviarRecordatorioDeCita(cita, correoDestino) {
  return enviarCorreo({
    para: correoDestino,
    asunto: `Recordatorio: mañana es la cita de ${cita.mascota}`,
    html: plantilla({
      subtitulo: 'Recordatorio de tu cita',
      saludo: cita.cliente,
      intro: 'te recordamos que mañana tienes una cita con nosotros.',
      filas: filasDeCita(cita),
      destacado: `Código de reserva: <strong>${codigoReserva(cita)}</strong>`,
      cierre: 'Si no puedes asistir, escríbenos para reprogramar y liberar el horario para otra mascota.',
    }),
  });
}

// Recordatorio de una vacuna cuya próxima dosis vence en los próximos 7 días.
async function enviarRecordatorioDeVacuna(vacuna, correoDestino) {
  return enviarCorreo({
    para: correoDestino,
    asunto: `Se acerca la próxima dosis de ${vacuna.vacuna} de ${vacuna.mascota}`,
    html: plantilla({
      subtitulo: 'Recordatorio de vacunación',
      saludo: vacuna.cliente,
      intro: `se acerca la próxima dosis de una vacuna de <strong>${escaparHtml(vacuna.mascota)}</strong>.`,
      filas: [fila('Mascota', vacuna.mascota), fila('Vacuna', vacuna.vacuna), fila('Próxima dosis', fechaEnTexto(vacuna.proximaDosis))],
      destacado: 'Reserva su cita de <strong>Vacunación</strong> en nuestra web o acércate a la veterinaria.',
      cierre: 'Mantener al día sus vacunas lo protege de enfermedades graves.',
    }),
  });
}

module.exports = { enviarConfirmacionDeCita, enviarRecordatorioDeCita, enviarRecordatorioDeVacuna, escaparHtml };
