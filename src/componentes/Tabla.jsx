// Tabla reutilizable.
// columnas: [{ clave, titulo, render? }]  ->  render(fila) permite celdas personalizadas.

export default function Tabla({ columnas, filas, onClicFila, mensajeVacio = 'No hay registros.' }) {
  if (!filas || filas.length === 0) {
    return <div className="mensaje-vacio">{mensajeVacio}</div>
  }

  return (
    <div className="tabla-envoltura">
      <table className="tabla">
        <thead>
          <tr>
            {columnas.map((columna) => (
              <th key={columna.clave}>{columna.titulo}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {filas.map((fila, indice) => (
            <tr
              key={fila.id ?? indice}
              className={onClicFila ? 'clicable' : ''}
              onClick={onClicFila ? () => onClicFila(fila) : undefined}
            >
              {columnas.map((columna) => (
                <td key={columna.clave}>
                  {columna.render ? columna.render(fila) : fila[columna.clave]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
