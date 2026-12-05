// Reportes del negocio (/reportes), solo administrador. Los calcula la API
// (GET /api/reportes/resumen) para el periodo elegido o para todo el historial.

import { useEffect, useState } from 'react'
import Tabla from '../componentes/Tabla.jsx'
import TarjetaIndicador from '../componentes/TarjetaIndicador.jsx'
import { FECHA_HOY, obtenerReportes } from '../services/api.js'
import { fechaCorta, soles } from '../utilidades/formato.js'

const INICIO_DE_MES = `${FECHA_HOY.slice(0, 8)}01`

export default function Reportes() {
  const [datos, setDatos] = useState(null)
  const [error, setError] = useState('')
  // Por defecto, el mes en curso. "Todo el historial" deja las fechas vacías.
  const [periodo, setPeriodo] = useState({ desde: INICIO_DE_MES, hasta: FECHA_HOY })
  const [borrador, setBorrador] = useState({ desde: INICIO_DE_MES, hasta: FECHA_HOY })

  useEffect(() => {
    setError('')
    obtenerReportes(periodo)
      .then(setDatos)
      .catch((fallo) => setError(fallo.message))
  }, [periodo])

  const aplicar = () => {
    if (!borrador.desde || !borrador.hasta) {
      setError('Elige las dos fechas del periodo.')
      return
    }
    if (borrador.desde > borrador.hasta) {
      setError('La fecha de inicio no puede ser posterior a la fecha de fin.')
      return
    }
    setPeriodo({ ...borrador })
  }

  const elegir = (nuevo) => {
    setBorrador(nuevo)
    setPeriodo(nuevo)
  }

  if (!datos) {
    return error ? <div className="mensaje-error">{error}</div> : <div className="mensaje-vacio">Calculando reportes...</div>
  }

  const maximoServicio = Math.max(...datos.porServicio.map((s) => s.cantidad), 1)
  const textoPeriodo = datos.periodo
    ? `del ${fechaCorta(datos.periodo.desde)} al ${fechaCorta(datos.periodo.hasta)}`
    : 'de todo el historial'

  return (
    <>
      <div className="encabezado-pagina">
        <h1>Reportes</h1>
        <span style={{ color: 'var(--texto-suave)', fontSize: 14 }}>Mostrando {textoPeriodo}</span>
      </div>

      <div className="filtro-periodo">
        <label>
          Desde
          <input type="date" value={borrador.desde} onChange={(e) => setBorrador((p) => ({ ...p, desde: e.target.value }))} />
        </label>
        <label>
          Hasta
          <input type="date" value={borrador.hasta} onChange={(e) => setBorrador((p) => ({ ...p, hasta: e.target.value }))} />
        </label>
        <button className="boton boton-azul" onClick={aplicar}>
          Aplicar
        </button>
        <button className="boton boton-claro" onClick={() => elegir({ desde: INICIO_DE_MES, hasta: FECHA_HOY })}>
          Este mes
        </button>
        <button className="boton boton-claro" onClick={() => elegir({ desde: '', hasta: '' })}>
          Todo el historial
        </button>
      </div>

      {error && <div className="mensaje-error">{error}</div>}

      <div className="rejilla-indicadores" style={{ marginTop: 0 }}>
        <TarjetaIndicador
          etiqueta="Ingresos registrados"
          valor={soles(datos.ingresos)}
          detalle={`${datos.totalPagos} ${datos.totalPagos === 1 ? 'atención cobrada' : 'atenciones cobradas'}`}
          color="verde"
        />
        <TarjetaIndicador
          etiqueta="Ticket promedio"
          valor={soles(datos.ticketPromedio)}
          detalle="Por atención cobrada"
          color="rosa"
        />
        <TarjetaIndicador
          etiqueta="Citas del periodo"
          valor={datos.totalCitas}
          detalle={`${datos.totalAtenciones} con atención registrada`}
        />
        <TarjetaIndicador
          etiqueta="Clientes y mascotas"
          valor={`${datos.totalClientes} / ${datos.totalMascotas}`}
          detalle="Registrados en el sistema"
          color="ambar"
        />
      </div>

      <div className="rejilla-dos" style={{ marginTop: 18 }}>
        <div className="tarjeta">
          <div className="tarjeta-titulo">Servicios más solicitados</div>
          {datos.porServicio.map((servicio) => (
            <div key={servicio.nombre} style={{ marginBottom: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14 }}>
                <span>{servicio.nombre}</span>
                <strong>{servicio.cantidad}</strong>
              </div>
              <div className="barra-progreso">
                <div
                  className="relleno"
                  style={{ width: `${(servicio.cantidad / maximoServicio) * 100}%` }}
                />
              </div>
            </div>
          ))}
        </div>

        <div className="tarjeta">
          <div className="tarjeta-titulo">Ingresos por método de pago</div>
          <Tabla
            columnas={[
              { clave: 'nombre', titulo: 'Método' },
              { clave: 'monto', titulo: 'Monto', render: (fila) => soles(fila.monto) }
            ]}
            filas={datos.porMetodoPago.map((m, i) => ({ ...m, id: i }))}
          />
        </div>
      </div>

      <div className="tarjeta">
        <div className="tarjeta-titulo">Producción por veterinario</div>
        <Tabla
          columnas={[
            { clave: 'nombre', titulo: 'Veterinario' },
            { clave: 'atenciones', titulo: 'Atenciones' },
            { clave: 'ingresos', titulo: 'Ingresos', render: (fila) => soles(fila.ingresos) }
          ]}
          filas={datos.porVeterinario.map((v, i) => ({ ...v, id: i }))}
        />
      </div>
    </>
  )
}
