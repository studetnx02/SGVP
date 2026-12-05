// Pantalla 3 – Agenda del día (/agenda).

import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import EtiquetaEstado from '../componentes/EtiquetaEstado.jsx'
import ModalRecordatorios from '../componentes/ModalRecordatorios.jsx'
import Modal from '../componentes/Modal.jsx'
import Tabla from '../componentes/Tabla.jsx'
import TarjetaIndicador from '../componentes/TarjetaIndicador.jsx'
import {
  FECHA_HOY,
  listarCitas,
  listarHorariosLibres,
  listarMascotas,
  listarProfesionalesDelServicio,
  listarServicios,
  listarVeterinarios,
  obtenerResumenDia,
  registrarCitaMostrador
} from '../services/api.js'
import { fechaLarga, soles } from '../utilidades/formato.js'
import { esRecepcion } from '../utilidades/roles.js'
import { useSesion } from '../contexto/SesionContexto.jsx'

export default function Agenda() {
  const navegar = useNavigate()
  const { usuario } = useSesion()
  const recepcion = esRecepcion(usuario.rol)

  const [fecha, setFecha] = useState(FECHA_HOY)
  const [filtroVeterinario, setFiltroVeterinario] = useState('')
  const [citas, setCitas] = useState([])
  const [resumen, setResumen] = useState({ total: 0, pendientes: 0, atendidas: 0 })
  const [veterinarios, setVeterinarios] = useState([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState('')
  const [modalAbierto, setModalAbierto] = useState(false)
  const [modalRecordatorios, setModalRecordatorios] = useState(false)

  const cargar = useCallback(async () => {
    setCargando(true)
    setError('')
    try {
      const [lista, indicadores] = await Promise.all([
        listarCitas({ fecha, veterinarioId: filtroVeterinario || undefined }),
        obtenerResumenDia(fecha)
      ])
      setCitas(lista)
      setResumen(indicadores)
    } catch (fallo) {
      setError(fallo.message)
    } finally {
      setCargando(false)
    }
  }, [fecha, filtroVeterinario])

  useEffect(() => {
    // El veterinario solo ve su agenda: no necesita el filtro por profesional.
    if (recepcion) listarVeterinarios().then(setVeterinarios)
  }, [recepcion])

  useEffect(() => {
    cargar()
  }, [cargar])

  const columnas = [
    { clave: 'hora', titulo: 'Hora' },
    { clave: 'mascota', titulo: 'Mascota' },
    { clave: 'cliente', titulo: 'Cliente' },
    {
      clave: 'servicio',
      titulo: 'Servicio',
      render: (cita) => (
        <>
          {cita.servicio}
          {/* El veterinario no maneja cobros: solo recepción ve el precio. */}
          {recepcion && <div style={{ fontSize: 12, color: 'var(--texto-suave)' }}>{soles(cita.precio)}</div>}
        </>
      )
    },
    { clave: 'veterinario', titulo: 'Veterinario' },
    {
      clave: 'estado',
      titulo: 'Estado',
      render: (cita) => <EtiquetaEstado estado={cita.estado} />
    },
    {
      clave: 'accion',
      titulo: recepcion ? 'Cierre' : 'Atención',
      render: (cita) =>
        recepcion ? (
          <AccionRecepcion cita={cita} onIr={(ruta) => navegar(ruta)} />
        ) : (
          <AccionVeterinario cita={cita} onIr={(ruta) => navegar(ruta)} />
        )
    }
  ]

  return (
    <>
      <div className="encabezado-pagina">
        <h1>Agenda — {fechaLarga(fecha)}</h1>

        <div className="acciones">
          <input
            type="date"
            className="entrada-fecha"
            value={fecha}
            onChange={(e) => setFecha(e.target.value)}
            style={{
              padding: '9px 12px',
              border: '1px solid var(--borde)',
              borderRadius: 'var(--radio-chico)',
              fontFamily: 'inherit'
            }}
          />

          {recepcion && (
            <select
              value={filtroVeterinario}
              onChange={(e) => setFiltroVeterinario(e.target.value)}
              style={{
                padding: '9px 12px',
                border: '1px solid var(--borde)',
                borderRadius: 'var(--radio-chico)',
                fontFamily: 'inherit',
                background: 'var(--blanco)'
              }}
            >
              <option value="">Todos los veterinarios</option>
              {veterinarios.map((vet) => (
                <option key={vet.id} value={vet.id}>
                  {vet.nombre}
                </option>
              ))}
            </select>
          )}

          {recepcion && (
            <button className="boton boton-claro" onClick={() => setModalRecordatorios(true)}>
              ✉ Recordatorios
            </button>
          )}

          {recepcion && (
            <button className="boton boton-rosa" onClick={() => setModalAbierto(true)}>
              + Nueva cita
            </button>
          )}
        </div>
      </div>

      <div className="tarjeta">
        {error && <div className="mensaje-error">{error}</div>}

        {cargando ? (
          <div className="mensaje-vacio">Cargando agenda...</div>
        ) : (
          !error && <Tabla
            columnas={columnas}
            filas={citas}
            onClicFila={(cita) => navegar(`/mascotas/${cita.mascotaId}`)}
            mensajeVacio="No hay citas registradas para este día."
          />
        )}
      </div>

      <div className="rejilla-indicadores">
        <TarjetaIndicador etiqueta="Citas de hoy" valor={resumen.total} detalle="Programadas en el día" />
        <TarjetaIndicador
          etiqueta="Pendientes de confirmar"
          valor={resumen.pendientes}
          detalle="Requieren llamada al cliente"
          color="ambar"
        />
        <TarjetaIndicador
          etiqueta="Atendidas"
          valor={resumen.atendidas}
          detalle="Ya pasaron por consultorio"
          color="verde"
        />
      </div>

      <ModalRecordatorios abierto={modalRecordatorios} onCerrar={() => setModalRecordatorios(false)} />

      <ModalNuevaCita
        abierto={modalAbierto}
        fecha={fecha}
        onCerrar={() => setModalAbierto(false)}
        onGuardado={() => {
          setModalAbierto(false)
          cargar()
        }}
      />
    </>
  )
}

/* --------------------------------------------- Acciones por rol en cada cita */

// Botón dentro de una fila clicable: no debe abrir la ficha de la mascota.
function BotonFila({ texto, onClic, clase = 'boton-rosa' }) {
  return (
    <button
      className={`boton ${clase} boton-chico`}
      onClick={(evento) => {
        evento.stopPropagation()
        onClic()
      }}
    >
      {texto}
    </button>
  )
}

// El veterinario registra lo clínico de sus citas, recién el día de la cita.
function AccionVeterinario({ cita, onIr }) {
  if (cita.estado === 'Cancelada') return <span className="nota-tabla">—</span>
  if (cita.tieneAtencion) return <span className="nota-tabla">✓ Registrada</span>
  if (cita.fecha > FECHA_HOY) return <span className="nota-tabla">Programada</span>
  return <BotonFila texto="Registrar atención" onClic={() => onIr(`/atenciones/nueva?cita=${cita.id}`)} />
}

// Recepción cierra la cita: cobra y marca atendida.
function AccionRecepcion({ cita, onIr }) {
  const irAlCierre = () => onIr(`/citas/${cita.id}/cierre`)
  if (cita.estado === 'Cancelada') return <span className="nota-tabla">—</span>
  if (cita.pagada && cita.estado === 'Atendida') {
    return <BotonFila texto="Ver comprobante" clase="boton-claro" onClic={irAlCierre} />
  }
  // Baño cobrado por adelantado: se marca atendido recién el día de la cita.
  if (cita.pagada && cita.fecha > FECHA_HOY) return <span className="nota-tabla">Pagada por adelantado</span>
  if (cita.pagada) return <BotonFila texto="Marcar atendida" clase="boton-azul" onClic={irAlCierre} />
  if (cita.ficha !== 'GROOMING' && !cita.tieneAtencion) {
    return <span className="nota-tabla">Esperando veterinario</span>
  }
  return <BotonFila texto="Cobrar" onClic={irAlCierre} />
}

/* --------------------------------------------- Registro de cita en mostrador */

function ModalNuevaCita({ abierto, fecha, onCerrar, onGuardado }) {
  // La mascota se busca en la API (nombre de la mascota o del dueño): no se descarga la lista completa.
  const [busquedaMascota, setBusquedaMascota] = useState('')
  const [mascotas, setMascotas] = useState([])
  const [mascotaElegida, setMascotaElegida] = useState(null)
  const [servicios, setServicios] = useState([])
  const [veterinarios, setVeterinarios] = useState([])
  const [horarios, setHorarios] = useState([])
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')

  const [formulario, setFormulario] = useState({
    mascotaId: '',
    servicioId: '',
    veterinarioId: '',
    fecha,
    hora: '',
    estado: 'Confirmada'
  })

  const cambiar = (campo, valor) => setFormulario((actual) => ({ ...actual, [campo]: valor }))

  useEffect(() => {
    if (!abierto) return
    setError('')
    setFormulario({
      mascotaId: '',
      servicioId: '',
      veterinarioId: '',
      fecha,
      hora: '',
      estado: 'Confirmada'
    })
    setBusquedaMascota('')
    setMascotas([])
    setMascotaElegida(null)
    listarServicios().then(setServicios).catch((fallo) => setError(fallo.message))
  }, [abierto, fecha])

  useEffect(() => {
    if (!abierto || mascotaElegida || busquedaMascota.trim().length < 2) {
      setMascotas([])
      return
    }
    const espera = setTimeout(() => {
      listarMascotas(busquedaMascota.trim())
        .then(setMascotas)
        .catch((fallo) => setError(fallo.message))
    }, 300)
    return () => clearTimeout(espera)
  }, [abierto, mascotaElegida, busquedaMascota])

  const elegirMascota = (mascota) => {
    setMascotaElegida(mascota)
    cambiar('mascotaId', mascota ? String(mascota.id) : '')
  }

  // Solo se ofrecen los profesionales que atienden el servicio elegido.
  useEffect(() => {
    if (!abierto) return
    listarProfesionalesDelServicio(formulario.servicioId)
      .then(setVeterinarios)
      .catch((fallo) => setError(fallo.message))
  }, [abierto, formulario.servicioId])

  // Los cupos dependen del servicio (duración y grupo que lo atiende) y, si se
  // elige, de la agenda de ese profesional.
  useEffect(() => {
    if (!abierto || !formulario.fecha) return
    listarHorariosLibres(formulario.fecha, formulario.servicioId, formulario.veterinarioId)
      .then(setHorarios)
      .catch((fallo) => setError(fallo.message))
  }, [abierto, formulario.fecha, formulario.servicioId, formulario.veterinarioId])

  const guardar = async () => {
    if (!formulario.mascotaId || !formulario.servicioId || !formulario.hora) {
      setError('Elige la mascota, el servicio y la hora.')
      return
    }
    setGuardando(true)
    try {
      await registrarCitaMostrador(formulario)
      onGuardado()
    } catch (fallo) {
      setError(fallo.message)
    } finally {
      setGuardando(false)
    }
  }

  return (
    <Modal
      abierto={abierto}
      titulo="Nueva cita"
      onCerrar={onCerrar}
      pie={
        <>
          <button className="boton boton-claro" onClick={onCerrar}>
            Cancelar
          </button>
          <button className="boton boton-rosa" onClick={guardar} disabled={guardando}>
            {guardando ? 'GUARDANDO...' : 'REGISTRAR CITA'}
          </button>
        </>
      }
    >
      {error && <div className="mensaje-error">{error}</div>}

      <div className="campo">
        <label htmlFor="buscar-mascota">Mascota</label>
        {mascotaElegida ? (
          <div className="dueno-elegido">
            <span>
              <strong>{mascotaElegida.nombre}</strong> · {mascotaElegida.dueno ? mascotaElegida.dueno.nombre : 'Sin dueño'}
            </span>
            <button className="boton-texto" onClick={() => elegirMascota(null)}>
              Cambiar
            </button>
          </div>
        ) : (
          <>
            <input
              id="buscar-mascota"
              value={busquedaMascota}
              onChange={(e) => setBusquedaMascota(e.target.value)}
              placeholder="Busca por nombre de la mascota o del dueño (mínimo 2 letras)"
            />
            {mascotas.length > 0 && (
              <div className="lista-resultados">
                {mascotas.map((mascota) => (
                  <button key={mascota.id} className="resultado" onClick={() => elegirMascota(mascota)}>
                    {mascota.nombre} ({mascota.especie}) · {mascota.dueno ? mascota.dueno.nombre : 'Sin dueño'}
                  </button>
                ))}
              </div>
            )}
          </>
        )}
      </div>

      <div className="campo">
        <label>Servicio</label>
        <select
          value={formulario.servicioId}
          onChange={(e) => {
            cambiar('servicioId', e.target.value)
            cambiar('veterinarioId', '')
            cambiar('hora', '')
          }}
        >
          <option value="">Selecciona un servicio</option>
          {servicios.map((servicio) => (
            <option key={servicio.id} value={servicio.id}>
              {servicio.nombre} — {soles(servicio.precio)}
            </option>
          ))}
        </select>
      </div>

      <div className="campo">
        <label>Veterinario</label>
        <select
          value={formulario.veterinarioId}
          onChange={(e) => {
            cambiar('veterinarioId', e.target.value)
            cambiar('hora', '')
          }}
        >
          <option value="">Asignación automática</option>
          {veterinarios.map((vet) => (
            <option key={vet.id} value={vet.id}>
              {vet.nombre}
            </option>
          ))}
        </select>
      </div>

      <div className="fila-campos">
        <div className="campo">
          <label>Fecha</label>
          <input
            type="date"
            value={formulario.fecha}
            onChange={(e) => {
              cambiar('fecha', e.target.value)
              cambiar('hora', '')
            }}
          />
        </div>
        <div className="campo">
          <label>Hora</label>
          <select value={formulario.hora} onChange={(e) => cambiar('hora', e.target.value)}>
            <option value="">Selecciona la hora</option>
            {horarios.map((horario) => (
              <option key={horario.hora} value={horario.hora} disabled={!horario.libre}>
                {horario.hora} {horario.libre ? '' : '(ocupado)'}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="campo">
        <label>Estado</label>
        <select value={formulario.estado} onChange={(e) => cambiar('estado', e.target.value)}>
          <option value="Confirmada">Confirmada</option>
          <option value="Pendiente">Pendiente</option>
        </select>
      </div>
    </Modal>
  )
}
