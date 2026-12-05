// Ventana modal genérica. El pie se pasa como prop para reutilizarla.

export default function Modal({ titulo, abierto, onCerrar, children, pie }) {
  if (!abierto) return null

  return (
    <div className="fondo-modal" onClick={onCerrar}>
      <div className="caja-modal" onClick={(evento) => evento.stopPropagation()}>
        <div className="cabecera-modal">
          <h3>{titulo}</h3>
          <button className="cerrar-modal" onClick={onCerrar} aria-label="Cerrar">
            ×
          </button>
        </div>
        <div className="cuerpo-modal">{children}</div>
        {pie && <div className="pie-modal">{pie}</div>}
      </div>
    </div>
  )
}
