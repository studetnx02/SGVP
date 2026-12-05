// Chip seleccionable (métodos de pago, filtros, etiquetas).

export default function Chip({ texto, activo = false, onClic, deshabilitado = false, children }) {
  const clases = ['chip', activo ? 'activo' : '', onClic ? '' : 'solo-lectura'].join(' ').trim()

  return (
    <button type="button" className={clases} onClick={onClic} disabled={deshabilitado}>
      {texto || children}
    </button>
  )
}
