// Reglas de negocio de cada servicio, en un solo lugar:
// - rol: qué profesional lo atiende. La capacidad de un horario es el número
//   de usuarios activos con ese rol, así que si el personal rota la capacidad
//   se ajusta sola, sin tocar este archivo.
// - ficha: qué registro de atención le corresponde.
//     CONSULTA        → el veterinario registra diagnóstico, tratamiento y control.
//     VACUNACION      → el veterinario registra la vacuna aplicada y la próxima dosis.
//     DESPARASITACION → el veterinario registra el producto, la dosis y la próxima toma.
//     GROOMING        → el groomer no usa el sistema: recepción anota sus observaciones al cerrar.
//
// Las claves son el nombre del servicio tal como está en la tabla servicio.
// Un servicio que no figure aquí (por ejemplo, uno nuevo creado por el
// administrador) se trata como una consulta del veterinario.

const REGLAS_POR_SERVICIO = {
  'Consulta general': { rol: 'VETERINARIO', ficha: 'CONSULTA' },
  'Control': { rol: 'VETERINARIO', ficha: 'CONSULTA' },
  'Vacunación': { rol: 'VETERINARIO', ficha: 'VACUNACION' },
  'Desparasitación': { rol: 'VETERINARIO', ficha: 'DESPARASITACION' },
  'Baño y corte': { rol: 'GROOMER', ficha: 'GROOMING' },
};

const REGLA_POR_DEFECTO = { rol: 'VETERINARIO', ficha: 'CONSULTA' };

// Sin servicio elegido (el panel de reserva antes del paso 1) se considera
// a todo el personal que atiende citas.
const ROLES_DE_ATENCION = ['VETERINARIO', 'GROOMER'];

// Promoción 2x1 en baño y corte los lunes y miércoles: por cada dos baños del
// mismo cliente ese día, uno no se cobra. La línea gratuita se guarda en el
// detalle con precio 0 y esta etiqueta, que es la que permite contarlas.
const PROMO_2X1 = {
  ficha: 'GROOMING',
  dias: [1, 3], // getDay(): 1 = lunes, 3 = miércoles
  etiqueta: '(promo 2x1)',
};

function reglaDelServicio(nombreServicio) {
  return REGLAS_POR_SERVICIO[String(nombreServicio || '').trim()] || REGLA_POR_DEFECTO;
}

function rolesDelServicio(nombreServicio) {
  if (!nombreServicio) return ROLES_DE_ATENCION;
  return [reglaDelServicio(nombreServicio).rol];
}

// ¿El servicio tiene una regla propia en este archivo? Esos servicios no se
// pueden renombrar desde la pantalla de servicios: el nombre es la llave de la regla.
function tieneReglaPropia(nombreServicio) {
  return Object.prototype.hasOwnProperty.call(REGLAS_POR_SERVICIO, String(nombreServicio || '').trim());
}

// Nombres de los servicios con una ficha dada (para filtrar en SQL por servicio).
function serviciosConFicha(ficha) {
  return Object.keys(REGLAS_POR_SERVICIO).filter((nombre) => REGLAS_POR_SERVICIO[nombre].ficha === ficha);
}

module.exports = { reglaDelServicio, rolesDelServicio, serviciosConFicha, tieneReglaPropia, ROLES_DE_ATENCION, PROMO_2X1 };
