// Listado completo de citas (/citas). Permite cambiar el estado y reprogramar
// (por ejemplo, si la mascota llegó antes del día de su cita).

import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import EtiquetaEstado from '../componentes/EtiquetaEstado.jsx'
import Modal from '../componentes/Modal.jsx'
import Tabla from '../componentes/Tabla.jsx'
import {
  ESTADOS_CITA,
  FECHA_HOY,
  cambiarEstadoCita,
  listarCitas,
  listarHorariosLibres,
  reprogramarCita
} from '../services/api.js'
import { fechaCorta, fechaLarga, sumarDias } from '../utilidades/formato.js'

export default function Citas() {
  const navegar = useNavigate()
  const [citas, setCitas] = useState([])
  // Periodo y estado los filtra la API (por defecto: la semana pasada y el próximo mes).
  const [filtros, setFiltros] = useState({ desde: sumarDias(FECHA_HOY, -7), hasta: sumarDias(FECHA_HOY, 30), estado: '' })
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState('')
  const [citaAReprogramar, setCitaAReprogramar] = useState(null)

  const cargar = useCallback(async () => {
    setCargando(true)
    setError('')
    try {
      setCitas(await listarCitas(filtros))
    } catch (fallo) {
      setError(fallo.message)
    } finally {
      setCargando(false)
    }
  }, [filtros])

  useEffect(() => {
    cargar()
  }, [cargar])

  const actualizarEstado = async (id, estado) => {
    try {
      await cambiarEstadoCita(id, estado)
      cargar()
    } catch (fallo) {
      setError(fallo.message)
    }
  }


  const columnas = [
    { clave: 'fecha', titulo: 'Fecha', render: (c) => fechaCorta(c.fecha) },
    { clave: 'hora', titulo: 'Hora' },
    { clave: 'mascota', titulo: 'Mascota' },
    { clave: 'cliente', titulo: 'Cliente' },
    { clave: 'servicio', titulo: 'Servicio' },
    { clave: 'veterinario', titulo: 'Veterinario' },
    { clave: 'estado', titulo: 'Estado', render: (c) => <EtiquetaEstado estado={c.estado} /> },
    {
      clave: 'fechaAtencion',
      titulo: 'Atendida el',
      // Fecha real de la atención (solo si ya se cerró: un baño pagado por adelantado
      // todavía no está atendido). Se marca si no coincide con la fecha de la cita.
      render: (c) =>
        c.estado === 'Atendida' && c.fechaAtencion ? (
          <>
            {fechaCorta(c.fechaAtencion)}
            {c.fechaAtencion !== c.fecha && <div className="nota-tabla">distinta a la cita</div>}
          </>
        ) : (
          '—'
        )
    },
    {
      clave: 'acciones',
      titulo: 'Cambiar estado',
      render: (cita) => (
        <select
          value={cita.estado}
          disabled={cita.estado === 'Atendida'}
          title={cita.estado === 'Atendida' ? 'La cita ya fue cerrada en recepción.' : undefined}
          onClick={(evento) => evento.stopPropagation()}
          onChange={(evento) => {
            evento.stopPropagation()
            actualizarEstado(cita.id, evento.target.value)
          }}
          style={{
            padding: '5px 8px',
            border: '1px solid var(--borde)',
            borderRadius: 6,
            fontFamily: 'inherit',
            fontSize: 13
          }}
        >
          {/* Atendida se marca desde "Cobrar" en la agenda, no desde aquí. */}
          {ESTADOS_CITA.map((estado) => (
            <option key={estado} value={estado} disabled={estado === 'Atendida'}>
              {estado}
            </option>
          ))}
        </select>
      )
    },
    {
      clave: 'reprogramar',
      titulo: '',
      render: (cita) =>
        cita.estado === 'Atendida' || cita.estado === 'Cancelada' ? null : (
          <button
            className="boton boton-claro boton-chico"
            onClick={(evento) => {
              evento.stopPropagation()
              setCitaAReprogramar(cita)
            }}
          >
            Reprogramar
          </button>
        )
    }
  ]

  return (
    <>
      <div className="encabezado-pagina">
        <h1>Citas</h1>
      </div>

      <div className="filtro-periodo">
        <label>
          Desde
          <input type="date" value={filtros.desde} onChange={(e) => e.target.value && setFiltros((f) => ({ ...f, desde: e.target.value }))} />
        </label>
        <label>
          Hasta
          <input type="date" value={filtros.hasta} onChange={(e) => e.target.value && setFiltros((f) => ({ ...f, hasta: e.target.value }))} />
        </label>
        <label>
          Estado
          <select value={filtros.estado} onChange={(e) => setFiltros((f) => ({ ...f, estado: e.target.value }))}>
            <option value="">Todos los estados</option>
            {ESTADOS_CITA.map((estado) => (
              <option key={estado} value={estado}>
                {estado}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="tarjeta">
        {error && <div className="mensaje-error">{error}</div>}

        {cargando ? (
          <div className="mensaje-vacio">Cargando citas...</div>
        ) : (
          !error && <Tabla
            columnas={columnas}
            filas={citas}
            onClicFila={(cita) => navegar(`/mascotas/${cita.mascotaId}`)}
            mensajeVacio="No hay citas en ese periodo con ese estado."
          />
        )}
      </div>

      <ModalReprogramar
        cita={citaAReprogramar}
        onCerrar={() => setCitaAReprogramar(null)}
        onGuardado={() => {
          setCitaAReprogramar(null)
          cargar()
        }}
      />
    </>
  )
}

/* --------------------------------------------- Reprogramar una cita */

// Por defecto propone hoy: el caso típico es una mascota que llegó antes de su cita.
function ModalReprogramar({ cita, onCerrar, onGuardado }) {
  const [fecha, setFecha] = useState(FECHA_HOY)
  const [hora, setHora] = useState('')
  const [horarios, setHorarios] = useState([])
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!cita) return
    setFecha(FECHA_HOY)
    setHora('')
    setError('')
  }, [cita])

  // Horarios del grupo que atiende el servicio de la cita (cualquier profesional libre).
  useEffect(() => {
    if (!cita || !fecha) return
    listarHorariosLibres(fecha, cita.servicioId)
      .then(setHorarios)
      .catch((fallo) => setError(fallo.message))
  }, [cita, fecha])

  const guardar = async () => {
    if (!fecha || !hora) {
      setError('Elige la nueva fecha y hora.')
      return
    }
    setGuardando(true)
    setError('')
    try {
      await reprogramarCita(cita.id, fecha, hora)
      onGuardado()
    } catch (fallo) {
      setError(fallo.message)
    } finally {
      setGuardando(false)
    }
  }

  return (
    <Modal
      abierto={Boolean(cita)}
      titulo="Reprogramar cita"
      onCerrar={onCerrar}
      pie={
        <>
          <button className="boton boton-claro" onClick={onCerrar}>
            Cancelar
          </button>
          <button className="boton boton-rosa" onClick={guardar} disabled={guardando}>
            {guardando ? 'GUARDANDO...' : 'REPROGRAMAR'}
          </button>
        </>
      }
    >
      {error && <div className="mensaje-error">{error}</div>}
      {cita && (
        <p className="nota-tabla" style={{ marginTop: 0 }}>
          {cita.mascota} · {cita.servicio} · hoy está para el {fechaLarga(cita.fecha)} a las {cita.hora} con{' '}
          {cita.veterinario}. Si esa persona no está libre en el nuevo horario, se asigna a otra del mismo servicio.
        </p>
      )}
      <div className="fila-campos">
        <div className="campo">
          <label htmlFor="nueva-fecha">Nueva fecha</label>
          <input
            id="nueva-fecha"
            type="date"
            value={fecha}
            min={FECHA_HOY}
            onChange={(e) => {
              setFecha(e.target.value)
              setHora('')
            }}
          />
        </div>
        <div className="campo">
          <label htmlFor="nueva-hora">Nueva hora</label>
          <select id="nueva-hora" value={hora} onChange={(e) => setHora(e.target.value)}>
            <option value="">Selecciona la hora</option>
            {horarios.map((horario) => (
              <option key={horario.hora} value={horario.hora} disabled={!horario.libre}>
                {horario.hora} {horario.libre ? '' : '(ocupado)'}
              </option>
            ))}
          </select>
        </div>
      </div>
    </Modal>
  )
}
