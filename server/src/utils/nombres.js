// La tabla cliente guarda nombres y apellidos por separado, pero el formulario
// público de reserva solo pide "nombre completo". Partimos la última palabra
// como apellido; si solo escriben una palabra, se usa también como apellido.
function separarNombreCompleto(nombreCompleto) {
  const partes = String(nombreCompleto).trim().split(/\s+/);
  if (partes.length === 1) {
    return { nombres: partes[0], apellidos: partes[0] };
  }
  const apellidos = partes.pop();
  return { nombres: partes.join(' '), apellidos };
}

module.exports = { separarNombreCompleto };
