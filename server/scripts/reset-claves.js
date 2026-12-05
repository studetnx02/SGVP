// Pone la misma contraseña de demo (DEMO_PASSWORD en .env) a los 5 usuarios
// semilla de la base de datos. Se ejecuta una sola vez, a mano:
//   npm run reset-claves
//
// Las claves que trae el script sgvp_bd.sql son un hash de ejemplo, no una
// contraseña real utilizable; este script las reemplaza por una que sí se
// puede usar para entrar al sistema durante la demo.

require('dotenv').config();
const bcrypt = require('bcrypt');
const pool = require('../src/config/db');

async function main() {
  const clave = process.env.DEMO_PASSWORD;
  if (!clave) {
    console.error('Define DEMO_PASSWORD en server/.env antes de ejecutar este script.');
    process.exit(1);
  }

  const hash = await bcrypt.hash(clave, 10);
  const { rowCount } = await pool.query('UPDATE usuario SET clave_hash = $1', [hash]);

  console.log(`Listo: se actualizó la contraseña de ${rowCount} usuario(s) a la clave de DEMO_PASSWORD.`);
  await pool.end();
}

main().catch((error) => {
  console.error('No se pudo actualizar las claves:', error.message);
  process.exit(1);
});
