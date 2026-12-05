// Tarjeta de indicador usada en la agenda y en reportes.

export default function TarjetaIndicador({ etiqueta, valor, detalle, color = 'azul' }) {
  return (
    <div className={`tarjeta-indicador ${color}`}>
      <div className="etiqueta">{etiqueta}</div>
      <div className="valor">{valor}</div>
      {detalle && <div className="detalle">{detalle}</div>}
    </div>
  )
}
