// Etiqueta de color según el estado de la cita.

const clases = {
  Confirmada: 'confirmada',
  Atendida: 'atendida',
  'En atención': 'en-atencion',
  Pendiente: 'pendiente',
  Libre: 'libre',
  Cancelada: 'cancelada'
}

export default function EtiquetaEstado({ estado }) {
  const clase = clases[estado] || 'libre'
  return <span className={`etiqueta-estado ${clase}`}>{estado}</span>
}
