// Prueba la configuración de correo sin tener que hacer una reserva completa:
//   npm run probar-correo                  -> se envía a la misma cuenta SMTP
//   npm run probar-correo otro@correo.com  -> se envía a quien le indiques
//
// Dice en qué modo está (buzón de pruebas o Gmail real), valida que el servidor
// acepte las credenciales y manda un correo de ejemplo.

require('dotenv').config();
const { enviarCorreo, obtenerTransporte, haySmtpConfigurado } = require('../src/config/correo');

async function main() {
  const destino = process.argv[2] || process.env.SMTP_USER;

  console.log('--- Configuración de correo ---');
  if (haySmtpConfigurado()) {
    console.log(`Modo: SMTP real (${process.env.SMTP_HOST}:${process.env.SMTP_PORT || 587})`);
    console.log(`Cuenta: ${process.env.SMTP_USER}`);
  } else {
    console.log('Modo: buzón de pruebas (Ethereal). NO se envía nada real.');
    console.log('Falta completar SMTP_HOST, SMTP_USER y SMTP_PASS en server/.env');
  }

  if (!destino) {
    console.error('\nIndica a qué correo enviar: npm run probar-correo tucorreo@gmail.com');
    process.exit(1);
  }

  console.log(`Destinatario: ${destino}\n`);

  // verify() avisa si el servidor rechaza el usuario o la contraseña,
  // con un mensaje más claro que el que daría el envío.
  try {
    const transporte = await obtenerTransporte();
    await transporte.verify();
    console.log('Conexión con el servidor de correo: OK');
  } catch (error) {
    console.error('Conexión con el servidor de correo: FALLÓ');
    console.error(`  ${error.message}`);
    if (/invalid login|username and password/i.test(error.message)) {
      console.error('\n  Revisa que SMTP_PASS sea una "contraseña de aplicación" de 16');
      console.error('  caracteres (no la contraseña normal de Gmail) y que la cuenta');
      console.error('  tenga activada la verificación en 2 pasos.');
    }
    process.exit(1);
  }

  const resultado = await enviarCorreo({
    para: destino,
    asunto: 'Prueba de correo · SGVP Veterinaria Paraíso',
    html: `
      <div style="font-family: Arial, sans-serif; color: #1f3345;">
        <h2 style="color: #016ca5;">El correo está funcionando</h2>
        <p>Si estás leyendo esto, el sistema SGVP ya puede enviar correos a los clientes.</p>
        <p style="font-size: 13px; color: #6b8290;">Mensaje de prueba generado el ${new Date().toLocaleString('es-PE')}.</p>
      </div>`,
  });

  if (resultado.enviado) {
    console.log('\nCorreo enviado.');
    if (resultado.urlPrevisualizacion) {
      console.log(`Es un correo de prueba, ábrelo acá: ${resultado.urlPrevisualizacion}`);
    } else {
      console.log(`Revisa la bandeja de ${destino} (mira también la carpeta de spam).`);
    }
  } else {
    console.error('\nNo se pudo enviar. Revisa el detalle del error de arriba.');
    process.exit(1);
  }
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error('Error inesperado:', error.message);
    process.exit(1);
  });
