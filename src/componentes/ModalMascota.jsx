// Formulario de mascota (HU03): registrar una nueva o completar/editar su ficha.
// - Nueva desde un cliente: llega `clienteInicial` y no se pregunta el dueño.
// - Nueva desde la lista de mascotas: se busca al dueño (la búsqueda la hace la API).
// - Edición: llega `mascota`; la edad solo se envía si se cambió.

import { useEffect, useState } from 'react'
import Modal from './Modal.jsx'
import { actualizarMascota, crearMascota, listarClientes } from '../services/api.js'
import { ESPECIES, SEXOS } from '../utilidades/catalogos.js'
import { REGEX_EDAD } from '../utilidades/validaciones.js'

const vacio = { nombre: '', especie: 'Perro', raza: '', sexo: '', pesoKg: '', edad: '', alergias: '' }

export default function ModalMascota({ abierto, mascota, clienteInicial, onCerrar, onGuardado }) {
  const [formulario, setFormulario] = useState(vacio)
  const [cliente, setCliente] = useState(null)
  const [busquedaCliente, setBusquedaCliente] = useState('')
  const [resultados, setResultados] = useState([])
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')

  const edadOriginal = mascota && mascota.edad !== 'No registrada' ? mascota.edad : ''

  useEffect(() => {
    if (!abierto) return
    setError('')
    setBusquedaCliente('')
    setResultados([])
    setCliente(clienteInicial || null)
    setFormulario(
      mascota
        ? {
            nombre: mascota.nombre,
            especie: mascota.especie,
            raza: mascota.razaRegistrada || '',
            sexo: mascota.sexo || '',
            pesoKg: mascota.pesoKg ?? '',
            edad: mascota.edad !== 'No registrada' ? mascota.edad : '',
            alergias: mascota.alergiasRegistradas || ''
          }
        : vacio
    )
  }, [abierto, mascota, clienteInicial])

  // Búsqueda del dueño en el servidor, con una pausa corta mientras se escribe.
  useEffect(() => {
    if (!abierto || mascota || clienteInicial || busquedaCliente.trim().length < 2) {
      setResultados([])
      return
    }
    const espera = setTimeout(() => {
      listarClientes(busquedaCliente.trim())
        .then(setResultados)
        .catch((fallo) => setError(fallo.message))
    }, 300)
    return () => clearTimeout(espera)
  }, [abierto, mascota, clienteInicial, busquedaCliente])

  const cambiar = (campo, valor) => setFormulario((actual) => ({ ...actual, [campo]: valor }))

  const guardar = async () => {
    if (!mascota && !cliente) {
      setError('Busca y elige al dueño de la mascota.')
      return
    }
    if (!formulario.nombre.trim()) {
      setError('Escribe el nombre de la mascota.')
      return
    }
    if (formulario.pesoKg !== '' && !(Number(String(formulario.pesoKg).replace(',', '.')) > 0)) {
      setError('El peso debe ser un número mayor que 0, en kilos.')
      return
    }
    if (formulario.edad.trim() && !REGEX_EDAD.test(formulario.edad.trim())) {
      setError('Escribe la edad como "3 años" o "6 meses".')
      return
    }

    const datos = { ...formulario }
    // Si la edad no cambió, no se envía: así no se recalcula la fecha de nacimiento.
    if (mascota && formulario.edad.trim() === edadOriginal) delete datos.edad

    setGuardando(true)
    setError('')
    try {
      const guardada = mascota
        ? await actualizarMascota(mascota.id, datos)
        : await crearMascota({ ...datos, clienteId: cliente.id })
      onGuardado(guardada)
    } catch (fallo) {
      setError(fallo.message)
    } finally {
      setGuardando(false)
    }
  }

  return (
    <Modal
      abierto={abierto}
      titulo={mascota ? `Editar ficha de ${mascota.nombre}` : 'Nueva mascota'}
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

      {!mascota && (
        <div className="campo">
          <label htmlFor="mascota-dueno">Dueño</label>
          {cliente ? (
            <div className="dueno-elegido">
              <span>
                <strong>{cliente.nombre}</strong> · {cliente.celular}
              </span>
              {!clienteInicial && (
                <button className="boton-texto" onClick={() => setCliente(null)}>
                  Cambiar
                </button>
              )}
            </div>
          ) : (
            <>
              <input
                id="mascota-dueno"
                value={busquedaCliente}
                onChange={(e) => setBusquedaCliente(e.target.value)}
                placeholder="Busca por nombre o celular (mínimo 2 letras)"
              />
              {resultados.length > 0 && (
                <div className="lista-resultados">
                  {resultados.map((encontrado) => (
                    <button key={encontrado.id} className="resultado" onClick={() => setCliente(encontrado)}>
                      {encontrado.nombre} · {encontrado.celular}
                    </button>
                  ))}
                </div>
              )}
              {busquedaCliente.trim().length >= 2 && resultados.length === 0 && (
                <div className="ayuda">Sin resultados. Si es un cliente nuevo, regístralo primero en Clientes.</div>
              )}
            </>
          )}
        </div>
      )}

      <div className="fila-campos">
        <div className="campo">
          <label htmlFor="mascota-nombre">Nombre</label>
          <input id="mascota-nombre" value={formulario.nombre} onChange={(e) => cambiar('nombre', e.target.value)} placeholder="Ej. Rocky" />
        </div>
        <div className="campo">
          <label htmlFor="mascota-especie">Especie</label>
          <select id="mascota-especie" value={formulario.especie} onChange={(e) => cambiar('especie', e.target.value)}>
            {/* Conserva especies que no estén en la lista (ej. registradas antes). */}
            {[...new Set([...ESPECIES, formulario.especie])].filter(Boolean).map((especie) => (
              <option key={especie} value={especie}>
                {especie}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="fila-campos">
        <div className="campo">
          <label htmlFor="mascota-raza">Raza (opcional)</label>
          <input id="mascota-raza" value={formulario.raza} onChange={(e) => cambiar('raza', e.target.value)} placeholder="Ej. Schnauzer" />
        </div>
        <div className="campo">
          <label htmlFor="mascota-sexo">Sexo (opcional)</label>
          <select id="mascota-sexo" value={formulario.sexo} onChange={(e) => cambiar('sexo', e.target.value)}>
            <option value="">Sin registrar</option>
            {SEXOS.map((sexo) => (
              <option key={sexo.valor} value={sexo.valor}>
                {sexo.texto}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="fila-campos">
        <div className="campo">
          <label htmlFor="mascota-edad">Edad (opcional)</label>
          <input id="mascota-edad" value={formulario.edad} onChange={(e) => cambiar('edad', e.target.value)} placeholder='Ej. "3 años" o "6 meses"' />
        </div>
        <div className="campo">
          <label htmlFor="mascota-peso">Peso en kg (opcional)</label>
          <input
            id="mascota-peso"
            inputMode="decimal"
            value={formulario.pesoKg}
            onChange={(e) => cambiar('pesoKg', e.target.value)}
            placeholder="Ej. 12.5"
          />
        </div>
      </div>

      <div className="campo">
        <label htmlFor="mascota-alergias">Alergias (opcional)</label>
        <textarea
          id="mascota-alergias"
          value={formulario.alergias}
          onChange={(e) => cambiar('alergias', e.target.value)}
          placeholder="Medicamentos o alimentos a los que es alérgica. Se muestran resaltadas en la ficha y en la atención."
        />
      </div>
    </Modal>
  )
}
