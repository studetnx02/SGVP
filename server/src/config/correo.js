// Transporte de correo (nodemailer).
//
// Si en el .env hay datos SMTP (SMTP_HOST, SMTP_USER, SMTP_PASS) se usan esos:
// así se pasa a Gmail o a cualquier otro servidor sin tocar una línea de código.
// Si no hay nada configurado, se crea al vuelo una cuenta de prueba en Ethereal:
// el correo no llega a nadie, pero queda guardado en un buzón web y la consola
// imprime el enlace para verlo tal cual quedó. Ideal para la demo.

const nodemailer = require('nodemailer');
const { emailsSentTotal } = require('../metrics');

let transportePrometido = null;

function haySmtpConfigurado() {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
}

async function crearTransporte() {
  if (haySmtpConfigurado()) {
    return nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT) || 587,
      secure: Number(process.env.SMTP_PORT) === 465,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    });
  }

  const cuenta = await nodemailer.createTestAccount();
  console.log('Correo: usando buzón de pruebas Ethereal (no se envía nada real).');
  return nodemailer.createTransport({
    host: cuenta.smtp.host,
    port: cuenta.smtp.port,
    secure: cuenta.smtp.secure,
    auth: { user: cuenta.user, pass: cuenta.pass },
  });
}

// El transporte se crea una sola vez y se reutiliza.
function obtenerTransporte() {
  if (!transportePrometido) transportePrometido = crearTransporte();
  return transportePrometido;
}

// Envía un correo. Devuelve { enviado, urlPrevisualizacion } y nunca lanza:
// que falle el correo no debe tumbar la operación que lo disparó (una reserva
// ya guardada no se pierde porque el servidor de correo esté caído).
async function enviarCorreo({ para, asunto, html }) {
  try {
    const transporte = await obtenerTransporte();
    const info = await transporte.sendMail({
      from: process.env.CORREO_REMITENTE || 'Veterinaria Paraíso <no-responder@veterinariaparaiso.pe>',
      to: para,
      subject: asunto,
      html,
    });

    const urlPrevisualizacion = nodemailer.getTestMessageUrl(info) || null;
    if (urlPrevisualizacion) {
      console.log(`Correo de prueba para ${para}: ${urlPrevisualizacion}`);
    } else {
      console.log(`Correo enviado a ${para}`);
    }
    emailsSentTotal.inc({ status: 'success' });
    return { enviado: true, urlPrevisualizacion };
  } catch (error) {
    emailsSentTotal.inc({ status: 'error' });
    console.error(`No se pudo enviar el correo a ${para}:`, error.message);
    return { enviado: false, urlPrevisualizacion: null };
  }
}

module.exports = { enviarCorreo, obtenerTransporte, haySmtpConfigurado };
