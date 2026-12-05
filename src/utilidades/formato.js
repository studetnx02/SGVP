// Formatos comunes de la interfaz: soles y fechas en español.

export const soles = (monto) =>
  `S/ ${Number(monto || 0).toLocaleString('es-PE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })}`

// '2026-09-03' -> '03/09/2026'
export const fechaCorta = (iso) => {
  if (!iso) return '—'
  const [anio, mes, dia] = iso.split('-')
  return `${dia}/${mes}/${anio}`
}

// '2026-09-03' -> 'jueves 3 de setiembre de 2026'
export const fechaLarga = (iso) => {
  if (!iso) return ''
  const fecha = new Date(`${iso}T12:00:00`)
  return fecha.toLocaleDateString('es-PE', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  })
}

// "Noviembre de 2026": solo la primera letra en mayúscula (un capitalize de CSS daría "Noviembre De 2026").
export const nombreMes = (fecha) => {
  const texto = fecha.toLocaleDateString('es-PE', { month: 'long', year: 'numeric' })
  return texto.charAt(0).toUpperCase() + texto.slice(1)
}

// Convierte un objeto Date a 'AAAA-MM-DD' sin depender de la zona horaria.
// Suma (o resta) días a una fecha 'AAAA-MM-DD' sin pasar por la zona horaria.
export const sumarDias = (iso, dias) => {
  const fecha = new Date(`${iso}T12:00:00Z`)
  fecha.setUTCDate(fecha.getUTCDate() + dias)
  return fecha.toISOString().slice(0, 10)
}

export const aIso = (fecha) => {
  const mes = String(fecha.getMonth() + 1).padStart(2, '0')
  const dia = String(fecha.getDate()).padStart(2, '0')
  return `${fecha.getFullYear()}-${mes}-${dia}`
}
