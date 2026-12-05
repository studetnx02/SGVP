// Pool de conexiones a PostgreSQL (Neon). Todas las consultas del backend
// pasan por este pool, nunca se abre una conexión suelta en otro archivo.

const { Pool, types } = require('pg');

// Las columnas DATE llegan como texto 'YYYY-MM-DD': si se dejan en el parser
// por defecto, pg las convierte a Date y la zona horaria puede correr el día.
// El front además espera fechas como texto plano ('YYYY-MM-DD'), no ISO completo.
types.setTypeParser(types.builtins.DATE, (valor) => valor);

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false }, // Neon exige SSL
});

module.exports = pool;
