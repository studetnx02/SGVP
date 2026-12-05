// Formulario de cliente (HU02): registrar uno nuevo o editar uno existente.

import { useEffect, useState } from 'react'
import Modal from './Modal.jsx'
import { actualizarCliente, crearCliente } from '../services/api.js'
import { MENSAJE_CELULAR, MENSAJE_CORREO, celularValido, correoValido } from '../utilidades/validaciones.js'

const vacio = { nombres: '', apellidos: '', celular: '', correo: '', direccion: '' }

export default function ModalCliente({ abierto, cliente, onCerrar, onGuardado }) {
  const [formulario, setFormulario] = useState(vacio)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!abierto) return
    setError('')
    setFormulario(
      cliente
        ? {
            nombres: cliente.nombres || '',
            apellidos: cliente.apellidos || '',
            celular: cliente.celular || '',
            correo: cliente.correo || '',
            direccion: cliente.direccion || ''
          }
        : vacio
    )
  }, [abierto, cliente])

  const cambiar = (campo, valor) => setFormulario((actual) => ({ ...actual, [campo]: valor }))

  const guardar = async () => {
    if (!formulario.nombres.trim() || !formulario.apellidos.trim()) {
      setError('Escribe los nombres y los apellidos del cliente.')
      return
    }
    if (!celularValido(formulario.celular)) {
      setError(MENSAJE_CELULAR)
      return
    }
    if (formulario.correo.trim() && !correoValido(formulario.correo)) {
      setError(MENSAJE_CORREO)
      return
    }
    setGuardando(true)
    setError('')
    try {
      const guardado = cliente ? await actualizarCliente(cliente.id, formulario) : await crearCliente(formulario)
      onGuardado(guardado)
    } catch (fallo) {
      setError(fallo.message)
    } finally {
      setGuardando(false)
    }
  }

  return (
    <Modal
      abierto={abierto}
      titulo={cliente ? 'Editar cliente' : 'Nuevo cliente'}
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

      <div className="fila-campos">
        <div className="campo">
          <label htmlFor="cliente-nombres">Nombres</label>
          <input id="cliente-nombres" value={formulario.nombres} onChange={(e) => cambiar('nombres', e.target.value)} placeholder="Ej. María" />
        </div>
        <div className="campo">
          <label htmlFor="cliente-apellidos">Apellidos</label>
          <input id="cliente-apellidos" value={formulario.apellidos} onChange={(e) => cambiar('apellidos', e.target.value)} placeholder="Ej. Torres Quispe" />
        </div>
      </div>

      <div className="fila-campos">
        <div className="campo">
          <label htmlFor="cliente-celular">Celular</label>
          <input
            id="cliente-celular"
            inputMode="numeric"
            maxLength={11}
            value={formulario.celular}
            onChange={(e) => cambiar('celular', e.target.value)}
            placeholder="9 dígitos, ej. 987654321"
          />
        </div>
        <div className="campo">
          <label htmlFor="cliente-correo">Correo (opcional)</label>
          <input id="cliente-correo" type="email" value={formulario.correo} onChange={(e) => cambiar('correo', e.target.value)} placeholder="nombre@correo.com" />
        </div>
      </div>

      <div className="campo">
        <label htmlFor="cliente-direccion">Dirección o distrito (opcional)</label>
        <input id="cliente-direccion" value={formulario.direccion} onChange={(e) => cambiar('direccion', e.target.value)} placeholder="Ej. San Juan de Lurigancho" />
      </div>
    </Modal>
  )
}
