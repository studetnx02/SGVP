// Ícono de cada servicio (iconografía de la marca, librería Lucide).
// Un servicio nuevo que no figure aquí usa la huella.

import { HeartPulse, PawPrint, Scissors, Stethoscope, Syringe, Worm } from 'lucide-react'

const ICONOS = {
  'Consulta general': Stethoscope,
  'Vacunación': Syringe,
  'Baño y corte': Scissors,
  'Desparasitación': Worm,
  'Control': HeartPulse
}

export function IconoServicio({ nombre, size = 26, ...props }) {
  const Icono = ICONOS[nombre] || PawPrint
  return <Icono size={size} strokeWidth={1.6} aria-hidden="true" {...props} />
}
