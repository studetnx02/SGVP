// Servicios y precios (/servicios), solo administrador (HU15).
// Los servicios no se borran: se desactivan, dejan de ofrecerse en la reserva
// web y en la agenda, y conservan su historial de citas y cobros.

import { useCallback, useEffect, useState } from 'react'
import Modal from '../componentes/Modal.jsx'
import Tabla from '../componentes/Tabla.jsx'
import {
  actualizarServicio,
  crearServicio,
  desactivarServicio,
  listarServiciosAdmin
} from '../services/api.js'
import { soles } from '../utilidades/formato.js'

const QUIEN_ATIENDE = { VETERINARIO: 'Veterinario', GROOMER: 'Groomer' }

export default function Servicios() {
  const [servicios, setServicios] = useState([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState('')
  const [mensaje, setMensaje] = useState('')
  const [enEdicion, setEnEdicion] = useState(null)
  const [modalAbierto, setModalAbierto] = useState(false)

  const cargar = useCallback(async () => {
    setCargando(true)
    try {
      setServicios(await listarServiciosAdmin())
    } catch (fallo) {
      setError(fallo.message)
    } finally {
      setCargando(false)
    }
  }, [])

  useEffect(() => {
    cargar()
  }, [cargar])

  const cambiarEstado = async (servicio) => {
    setError('')
    setMensaje('')
    try {
      if (servicio.activo) {
        await desactivarServicio(servicio.id)
        setMensaje(`"${servicio.nombre}" se desactivó: ya no se ofrece, pero conserva su historial.`)
      } else {
        await actualizarServicio(servicio.id, { activo: true })
        setMensaje(`"${servicio.nombre}" vuelve a ofrecerse.`)
      }
      cargar()
    } catch (fallo) {
      setError(fallo.message)
    }
  }

  const columnas = [
    {
      clave: 'nombre',
      titulo: 'Servicio',
      render: (s) => (
        <>
          {s.nombre}
          {s.descripcion && <div className="nota-tabla">{s.descripcion}</div>}
        </>
      )
    },
    { clave: 'precio', titulo: 'Precio', render: (s) => soles(s.precio) },
    { clave: 'duracion', titulo: 'Duración', render: (s) => `${s.duracion} min` },
    { clave: 'rol', titulo: 'Lo atiende', render: (s) => QUIEN_ATIENDE[s.rol] || s.rol },
    {
      clave: 'activo',
      titulo: 'Estado',
      render: (s) => (
        <span className={`etiqueta-estado ${s.activo ? 'atendida' : 'cancelada'}`}>{s.activo ? 'Activo' : 'Desactivado'}</span>
      )
    },
    {
      clave: 'acciones',
      titulo: '',
      render: (s) => (
        <div className="acciones-fila">
          <button
            className="boton boton-claro boton-chico"
            onClick={() => {
              setEnEdicion(s)
              setModalAbierto(true)
            }}
          >
            Editar
          </button>
          <button className={`boton boton-chico ${s.activo ? 'boton-claro' : 'boton-azul'}`} onClick={() => cambiarEstado(s)}>
            {s.activo ? 'Desactivar' : 'Reactivar'}
          </button>
        </div>
      )
    }
  ]

  return (
    <>
      <div className="encabezado-pagina">
        <h1>Servicios y precios</h1>
        <div className="acciones">
          <button
            className="boton boton-rosa"
            onClick={() => {
              setEnEdicion(null)
              setModalAbierto(true)
            }}
          >
            + Nuevo servicio
          </button>
        </div>
      </div>

      <div className="tarjeta">
        {error && <div className="mensaje-error">{error}</div>}
        {mensaje && <div className="mensaje-exito">{mensaje}</div>}
        {cargando ? (
          <div className="mensaje-vacio">Cargando servicios...</div>
        ) : (
          <Tabla columnas={columnas} filas={servicios} mensajeVacio="No hay servicios registrados." />
        )}
        <p className="nota-tabla" style={{ marginTop: 12 }}>
          Los servicios nuevos los atiende un veterinario con la ficha de consulta. Los servicios con reglas propias
          (como Baño y corte, que atiende el groomer) no se pueden renombrar.
        </p>
      </div>

      <ModalServicio
        abierto={modalAbierto}
        servicio={enEdicion}
        onCerrar={() => setModalAbierto(false)}
        onGuardado={(guardado) => {
          setModalAbierto(false)
          setMensaje(enEdicion ? `Se actualizó "${guardado.nombre}".` : `Servicio "${guardado.nombre}" creado.`)
          cargar()
        }}
      />
    </>
  )
}

function ModalServicio({ abierto, servicio, onCerrar, onGuardado }) {
  const [formulario, setFormulario] = useState({ nombre: '', descripcion: '', precio: '', duracion: '' })
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!abierto) return
    setError('')
    setFormulario(
      servicio
        ? { nombre: servicio.nombre, descripcion: servicio.descripcion || '', precio: servicio.precio, duracion: servicio.duracion }
        : { nombre: '', descripcion: '', precio: '', duracion: '30' }
    )
  }, [abierto, servicio])

  const cambiar = (campo, valor) => setFormulario((actual) => ({ ...actual, [campo]: valor }))

  const guardar = async () => {
    const precio = Number(formulario.precio)
    const duracion = Number(formulario.duracion)
    if (!formulario.nombre.trim()) {
      setError('Escribe el nombre del servicio.')
      return
    }
    if (!(precio > 0)) {
      setError('El precio debe ser un número mayor que 0.')
      return
    }
    if (!Number.isInteger(duracion) || duracion < 5 || duracion > 480) {
      setError('La duración debe ser un número entero de minutos, entre 5 y 480.')
      return
    }
    const datos = { nombre: formulario.nombre.trim(), descripcion: formulario.descripcion, precio, duracion }
    setGuardando(true)
    setError('')
    try {
      onGuardado(servicio ? await actualizarServicio(servicio.id, datos) : await crearServicio(datos))
    } catch (fallo) {
      setError(fallo.message)
    } finally {
      setGuardando(false)
    }
  }

  return (
    <Modal
      abierto={abierto}
      titulo={servicio ? 'Editar servicio' : 'Nuevo servicio'}
      onCerrar={onCerrar}
      pie={
        <>
          <button className="boton boton-claro" onClick={onCerrar}>
            Cancelar
          </button>
          <button className="boton boton-rosa" onClick={guardar} disabled={guardando}>
            {guardando ? 'GUARDANDO...' : 'GUARDAR'}
          </button>
        </>
      }
    >
      {error && <div className="mensaje-error">{error}</div>}
      <div className="campo">
        <label htmlFor="servicio-nombre">Nombre</label>
        <input
          id="servicio-nombre"
          value={formulario.nombre}
          onChange={(e) => cambiar('nombre', e.target.value)}
          disabled={Boolean(servicio?.reglaPropia)}
          placeholder="Ej. Corte de uñas"
        />
        {servicio?.reglaPropia && (
          <div className="ayuda">Este servicio tiene reglas propias (quién lo atiende y qué se registra): su nombre no se cambia.</div>
        )}
      </div>
      <div className="campo">
        <label htmlFor="servicio-descripcion">Descripción (opcional)</label>
        <input id="servicio-descripcion" value={formulario.descripcion} onChange={(e) => cambiar('descripcion', e.target.value)} />
      </div>
      <div className="fila-campos">
        <div className="campo">
          <label htmlFor="servicio-precio">Precio (S/)</label>
          <input id="servicio-precio" type="number" min="0.5" step="0.5" value={formulario.precio} onChange={(e) => cambiar('precio', e.target.value)} />
        </div>
        <div className="campo">
          <label htmlFor="servicio-duracion">Duración (minutos)</label>
          <input id="servicio-duracion" type="number" min="5" max="480" step="5" value={formulario.duracion} onChange={(e) => cambiar('duracion', e.target.value)} />
        </div>
      </div>
    </Modal>
  )
}
