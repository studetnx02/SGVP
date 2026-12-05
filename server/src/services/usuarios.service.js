const pool = require('../config/db');

// El front llama "veterinarios" al personal que puede atender citas
// (veterinarios y groomers). En la base de datos son simplemente usuarios
// con ese rol, así que no existe una tabla aparte.
async function listarPersonalDeAtencion() {
  const { rows } = await pool.query(
    `SELECT id_usuario, nombres, rol
     FROM usuario
     WHERE rol IN ('VETERINARIO', 'GROOMER') AND activo = true
     ORDER BY nombres`
  );
  return rows.map((fila) => ({ id: fila.id_usuario, nombre: fila.nombres, rol: fila.rol }));
}

module.exports = { listarPersonalDeAtencion };
