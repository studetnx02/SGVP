// Pantalla 4a – Listado de mascotas con buscador (/mascotas).

import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import ModalMascota from '../componentes/ModalMascota.jsx'
import Tabla from '../componentes/Tabla.jsx'
import { useSesion } from '../contexto/SesionContexto.jsx'
import { listarMascotas } from '../services/api.js'
import { esRecepcion } from '../utilidades/roles.js'

export default function ListaMascotas() {
  const navegar = useNavigate()
  const { usuario } = useSesion()
  const [modalNueva, setModalNueva] = useState(false)
  const [busqueda, setBusqueda] = useState('')
  const [mascotas, setMascotas] = useState([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    setCargando(true)
    listarMascotas(busqueda)
      .then(setMascotas)
      .catch((fallo) => setError(fallo.message))
      .finally(() => setCargando(false))
  }, [busqueda])

  const columnas = [
    { clave: 'ficha', titulo: 'N.° de ficha' },
    { clave: 'nombre', titulo: 'Mascota' },
    { clave: 'especie', titulo: 'Especie' },
    { clave: 'raza', titulo: 'Raza' },
    { clave: 'edad', titulo: 'Edad' },
    { clave: 'dueno', titulo: 'Dueño', render: (m) => (m.dueno ? m.dueno.nombre : '—') },
    { clave: 'celular', titulo: 'Celular', render: (m) => (m.dueno ? m.dueno.celular : '—') }
  ]

  return (
    <>
      <div className="encabezado-pagina">
        <h1>Mascotas</h1>
        {/* Registrar mascotas es tarea de recepción; el veterinario completa la ficha. */}
        {esRecepcion(usuario.rol) && (
          <div className="acciones">
            <button className="boton boton-rosa" onClick={() => setModalNueva(true)}>
              + Nueva mascota
            </button>
          </div>
        )}
      </div>

      <div className="tarjeta">
        <div className="barra-busqueda">
          <input
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar por nombre de mascota o de dueño..."
          />
          {busqueda && (
            <button className="boton boton-claro" onClick={() => setBusqueda('')}>
              Limpiar
            </button>
          )}
        </div>

        {error && <div className="mensaje-error">{error}</div>}

        {cargando ? (
          <div className="mensaje-vacio">Cargando mascotas...</div>
        ) : (
          !error && <Tabla
            columnas={columnas}
            filas={mascotas}
            onClicFila={(mascota) => navegar(`/mascotas/${mascota.id}`)}
            mensajeVacio="No se encontraron mascotas con ese nombre."
          />
        )}
      </div>

      <ModalMascota
        abierto={modalNueva}
        onCerrar={() => setModalNueva(false)}
        onGuardado={(mascota) => {
          setModalNueva(false)
          navegar(`/mascotas/${mascota.id}`)
        }}
      />
    </>
  )
}
