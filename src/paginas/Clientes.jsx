// Clientes (/clientes): búsqueda en el servidor, registro y edición (HU02) y
// registro de mascotas de cada cliente (HU03).

import { useCallback, useEffect, useState } from 'react'
import ModalCliente from '../componentes/ModalCliente.jsx'
import ModalMascota from '../componentes/ModalMascota.jsx'
import Tabla from '../componentes/Tabla.jsx'
import { listarClientes } from '../services/api.js'

export default function Clientes() {
  const [clientes, setClientes] = useState([])
  const [busqueda, setBusqueda] = useState('')
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState('')
  const [mensaje, setMensaje] = useState('')
  const [clienteEnEdicion, setClienteEnEdicion] = useState(null)
  const [modalCliente, setModalCliente] = useState(false)
  const [clienteParaMascota, setClienteParaMascota] = useState(null)

  // La búsqueda por nombre o celular la hace la API; se espera un momento
  // mientras se escribe para no consultar en cada tecla.
  const cargar = useCallback(async (texto) => {
    setCargando(true)
    setError('')
    try {
      setClientes(await listarClientes(texto.trim()))
    } catch (fallo) {
      setError(fallo.message)
    } finally {
      setCargando(false)
    }
  }, [])

  useEffect(() => {
    const espera = setTimeout(() => cargar(busqueda), 300)
    return () => clearTimeout(espera)
  }, [busqueda, cargar])

  const abrirNuevo = () => {
    setClienteEnEdicion(null)
    setModalCliente(true)
  }

  const abrirEdicion = (cliente) => {
    setClienteEnEdicion(cliente)
    setModalCliente(true)
  }

  const columnas = [
    { clave: 'nombre', titulo: 'Cliente' },
    { clave: 'celular', titulo: 'Celular' },
    { clave: 'correo', titulo: 'Correo', render: (cliente) => cliente.correo || '—' },
    { clave: 'distrito', titulo: 'Dirección' },
    {
      clave: 'mascotas',
      titulo: 'Mascotas',
      render: (cliente) => (cliente.mascotas.length ? cliente.mascotas.join(', ') : '—')
    },
    {
      clave: 'acciones',
      titulo: '',
      render: (cliente) => (
        <div className="acciones-fila">
          <button className="boton boton-claro boton-chico" onClick={() => abrirEdicion(cliente)}>
            Editar
          </button>
          <button className="boton boton-azul boton-chico" onClick={() => setClienteParaMascota(cliente)}>
            + Mascota
          </button>
        </div>
      )
    }
  ]

  return (
    <>
      <div className="encabezado-pagina">
        <h1>Clientes</h1>
        <div className="acciones">
          <button className="boton boton-rosa" onClick={abrirNuevo}>
            + Nuevo cliente
          </button>
        </div>
      </div>

      <div className="tarjeta">
        <div className="barra-busqueda">
          <input
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar por nombre o celular..."
          />
          {busqueda && (
            <button className="boton boton-claro" onClick={() => setBusqueda('')}>
              Limpiar
            </button>
          )}
        </div>

        {error && <div className="mensaje-error">{error}</div>}
        {mensaje && <div className="mensaje-exito">{mensaje}</div>}

        {cargando ? (
          <div className="mensaje-vacio">Cargando clientes...</div>
        ) : (
          !error && <Tabla columnas={columnas} filas={clientes} mensajeVacio="No se encontraron clientes." />
        )}
      </div>

      <ModalCliente
        abierto={modalCliente}
        cliente={clienteEnEdicion}
        onCerrar={() => setModalCliente(false)}
        onGuardado={(guardado) => {
          setModalCliente(false)
          setMensaje(clienteEnEdicion ? `Se actualizaron los datos de ${guardado.nombre}.` : `Cliente ${guardado.nombre} registrado.`)
          cargar(busqueda)
        }}
      />

      <ModalMascota
        abierto={Boolean(clienteParaMascota)}
        clienteInicial={clienteParaMascota}
        onCerrar={() => setClienteParaMascota(null)}
        onGuardado={(mascota) => {
          setClienteParaMascota(null)
          setMensaje(`Mascota ${mascota.nombre} registrada con la ficha ${mascota.ficha}.`)
          cargar(busqueda)
        }}
      />
    </>
  )
}
