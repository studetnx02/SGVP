// Pagos (/pagos): citas pendientes de cobro y comprobantes ya cobrados.

import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import EtiquetaEstado from '../componentes/EtiquetaEstado.jsx'
import Tabla from '../componentes/Tabla.jsx'
import TarjetaIndicador from '../componentes/TarjetaIndicador.jsx'
import { FECHA_HOY, listarPagos, listarPendientesDeCobro } from '../services/api.js'
import { fechaCorta, soles } from '../utilidades/formato.js'

const INICIO_DE_MES = `${FECHA_HOY.slice(0, 8)}01`

export default function Pagos() {
  const navegar = useNavigate()
  const [pagos, setPagos] = useState([])
  const [pendientes, setPendientes] = useState([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState('')
  // Comprobantes del periodo elegido (por defecto, el mes en curso).
  const [periodo, setPeriodo] = useState({ desde: INICIO_DE_MES, hasta: FECHA_HOY })

  useEffect(() => {
    setCargando(true)
    setError('')
    Promise.all([listarPagos(periodo), listarPendientesDeCobro(FECHA_HOY)])
      .then(([listaPagos, listaPendientes]) => {
        setPagos(listaPagos)
        setPendientes(listaPendientes)
      })
      .catch((fallo) => setError(fallo.message))
      .finally(() => setCargando(false))
  }, [periodo])

  const columnasPendientes = [
    { clave: 'fecha', titulo: 'Fecha', render: (p) => `${fechaCorta(p.fecha)} · ${p.hora}` },
    { clave: 'cliente', titulo: 'Cliente' },
    { clave: 'mascota', titulo: 'Mascota' },
    { clave: 'servicio', titulo: 'Servicio' },
    { clave: 'profesional', titulo: 'Profesional' },
    { clave: 'estado', titulo: 'Estado', render: (p) => <EtiquetaEstado estado={p.estado} /> },
    { clave: 'precio', titulo: 'Precio', render: (p) => soles(p.precio) }
  ]

  const total = pagos.reduce((suma, pago) => suma + pago.total, 0)

  const columnas = [
    { clave: 'fecha', titulo: 'Fecha', render: (p) => fechaCorta(p.fecha) },
    { clave: 'cliente', titulo: 'Cliente' },
    { clave: 'mascota', titulo: 'Mascota' },
    { clave: 'concepto', titulo: 'Concepto' },
    { clave: 'metodoPago', titulo: 'Método de pago' },
    { clave: 'total', titulo: 'Total', render: (p) => soles(p.total) }
  ]

  return (
    <>
      <div className="encabezado-pagina">
        <h1>Pagos</h1>
      </div>

      <div className="filtro-periodo">
        <label>
          Desde
          <input type="date" value={periodo.desde} onChange={(e) => e.target.value && setPeriodo((p) => ({ ...p, desde: e.target.value }))} />
        </label>
        <label>
          Hasta
          <input type="date" value={periodo.hasta} onChange={(e) => e.target.value && setPeriodo((p) => ({ ...p, hasta: e.target.value }))} />
        </label>
      </div>

      <div className="rejilla-indicadores" style={{ marginTop: 0, marginBottom: 18 }}>
        <TarjetaIndicador
          etiqueta="Total cobrado en el periodo"
          valor={soles(total)}
          detalle={`${pagos.length} comprobantes`}
          color="verde"
        />
      </div>

      <div className="tarjeta">
        <div className="tarjeta-titulo">Pendientes de cobro</div>
        {!cargando && !error && (
          <Tabla
            columnas={columnasPendientes}
            filas={pendientes}
            onClicFila={(cita) => navegar(`/citas/${cita.id}/cierre`)}
            mensajeVacio="No hay citas pendientes de cobro."
          />
        )}
      </div>

      <div className="tarjeta">
        <div className="tarjeta-titulo">Comprobantes</div>
        {error && <div className="mensaje-error">{error}</div>}

        {cargando ? (
          <div className="mensaje-vacio">Cargando pagos...</div>
        ) : (
          !error && <Tabla columnas={columnas} filas={pagos} mensajeVacio="No hay pagos registrados." />
        )}
      </div>
    </>
  )
}
