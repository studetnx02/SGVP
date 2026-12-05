// Corrige las tildes y la "ñ" de los datos semilla que cargó sgvp_bd.sql
// (el script original los guardó sin acentos: "Banio y corte", "Vacunacion"...).
// Se ejecuta a mano las veces que haga falta, es idempotente:
//   npm run corregir-textos
//
// Los correos NO se tocan: son las credenciales de acceso.

require('dotenv').config();
const pool = require('../src/config/db');

// [tabla, columna donde está el id, id, { columna: 'texto corregido' }]
const CORRECCIONES = [
  ['servicio', 'id_servicio', 1, { descripcion: 'Evaluación clínica de la mascota' }],
  ['servicio', 'id_servicio', 2, { nombre: 'Vacunación', descripcion: 'Aplicación de vacuna según el carnet' }],
  ['servicio', 'id_servicio', 3, { nombre: 'Baño y corte' }],
  ['servicio', 'id_servicio', 4, { nombre: 'Desparasitación' }],

  ['usuario', 'id_usuario', 4, { nombres: 'Diego Ríos' }],
  ['usuario', 'id_usuario', 5, { nombres: 'Pedro Núñez' }],

  ['cliente', 'id_cliente', 1, { apellidos: 'Ramírez Soto' }],
  ['cliente', 'id_cliente', 2, { nombres: 'María' }],
  ['cliente', 'id_cliente', 3, { nombres: 'Rocío', apellidos: 'Quispe Huamán' }],

  ['mascota', 'id_mascota', 3, { raza: 'Común europeo' }],

  ['atencion', 'id_atencion', 1, {
    diagnostico: 'Otitis leve en oído izquierdo',
    tratamiento: 'Gotas óticas cada 12 horas por 7 días',
    indicaciones: 'Mantener el oído seco durante el tratamiento',
  }],

  ['detalle_atencion', 'id_detalle', 2, { descripcion: 'Gotas óticas 15 ml' }],

  ['vacuna', 'id_vacuna', 1, { nombre: 'Séxtuple' }],
  ['vacuna', 'id_vacuna', 2, { nombre: 'Antirrábica' }],
];

async function main() {
  let actualizados = 0;

  // Los nombres de tabla y columna salen de la lista de arriba (son fijos, no vienen
  // de fuera), y los textos siempre viajan como parámetros $1, $2… igual que en el resto
  // del backend: nunca se concatena un valor dentro del SQL.
  for (const [tabla, columnaId, id, campos] of CORRECCIONES) {
    const columnas = Object.keys(campos);
    const asignaciones = columnas.map((col, i) => `${col} = $${i + 1}`).join(', ');
    const valores = columnas.map((col) => campos[col]);

    const { rowCount } = await pool.query(
      `UPDATE ${tabla} SET ${asignaciones} WHERE ${columnaId} = $${valores.length + 1}`,
      [...valores, id]
    );
    if (rowCount) {
      actualizados += rowCount;
      console.log(`${tabla} #${id}: ${columnas.join(', ')}`);
    }
  }

  console.log(`\nListo: ${actualizados} fila(s) corregida(s).`);
  await pool.end();
}

main().catch((error) => {
  console.error('No se pudieron corregir los textos:', error.message);
  process.exit(1);
});
