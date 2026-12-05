// La tabla mascota guarda fecha_nacimiento, pero el formulario público de
// reserva solo pide una "edad" en texto libre (ej. "3 años", "6 meses").
// Estas dos funciones hacen de puente en ambos sentidos.

// Convierte un texto de edad en una fecha de nacimiento aproximada.
// Si no se puede interpretar, devuelve null (queda sin registrar).
function edadTextoAFechaNacimiento(edadTexto) {
  if (!edadTexto) return null;
  const texto = edadTexto.toLowerCase();
  const numero = parseFloat(texto.replace(',', '.'));
  if (Number.isNaN(numero)) return null;

  const hoy = new Date();
  const fecha = new Date(hoy);
  if (texto.includes('mes')) {
    fecha.setMonth(fecha.getMonth() - Math.round(numero));
  } else {
    fecha.setFullYear(fecha.getFullYear() - Math.round(numero));
  }
  return fecha.toISOString().slice(0, 10);
}

// Convierte fecha_nacimiento en un texto de edad legible para la ficha de la mascota.
function fechaNacimientoAEdadTexto(fechaNacimiento) {
  if (!fechaNacimiento) return 'No registrada';

  const nacimiento = new Date(`${fechaNacimiento}`);
  const hoy = new Date();
  let meses = (hoy.getFullYear() - nacimiento.getFullYear()) * 12 + (hoy.getMonth() - nacimiento.getMonth());
  if (hoy.getDate() < nacimiento.getDate()) meses -= 1;
  if (meses < 0) meses = 0;

  if (meses < 12) return `${meses} ${meses === 1 ? 'mes' : 'meses'}`;
  const anios = Math.floor(meses / 12);
  return `${anios} ${anios === 1 ? 'año' : 'años'}`;
}

module.exports = { edadTextoAFechaNacimiento, fechaNacimientoAEdadTexto };
