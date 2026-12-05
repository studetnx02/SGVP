// Historial general de atenciones (/historiales).

import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Tabla from '../componentes/Tabla.jsx'
import { FECHA_HOY, listarAtenciones } from '../services/api.js'
import { fechaCorta, soles, sumarDias } from '../utilidades/formato.js'

export default function Historiales() {
  const navegar = useNavigate()
  const [atenciones, setAtenciones] = useState([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState('')
  // Atenciones del periodo elegido (por defecto, los últimos 30 días); la API filtra por fecha.
  const [periodo, setPeriodo] = useState({ desde: sumarDias(FECHA_HOY, -30), hasta: FECHA_HOY })

  useEffect(() => {
    setCargando(true)
    setError('')
    listarAtenciones(periodo)
      .then(setAtenciones)
      .catch((fallo) => setError(fallo.message))
      .finally(() => setCargando(false))
  }, [periodo])

  const columnas = [
    { clave: 'fecha', titulo: 'Fecha', render: (a) => fechaCorta(a.fecha) },
    { clave: 'mascota', titulo: 'Mascota' },
    { clave: 'motivo', titulo: 'Motivo' },
    { clave: 'diagnostico', titulo: 'Diagnóstico', render: (a) => a.diagnostico || a.indicaciones || '—' },
    { clave: 'veterinario', titulo: 'Veterinario' },
    { clave: 'total', titulo: 'Total', render: (a) => soles(a.total) }
  ]

  return (
    <>
      <div className="encabezado-pagina">
        <h1>Historiales</h1>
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

      <div className="tarjeta">
        {error && <div className="mensaje-error">{error}</div>}

        {cargando ? (
          <div className="mensaje-vacio">Cargando historiales...</div>
        ) : (
          !error && <Tabla
            columnas={columnas}
            filas={atenciones}
            onClicFila={(atencion) => navegar(`/mascotas/${atencion.mascotaId}`)}
            mensajeVacio="No hay atenciones registradas en ese periodo."
          />
        )}
      </div>
    </>
  )
}
