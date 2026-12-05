// Recordatorios por correo (HU13): recepción ve qué está pendiente y lo envía.
// Pendientes = citas CONFIRMADAS de mañana y vacunas que vencen en 7 días que
// todavía no tienen un recordatorio enviado.

import { useEffect, useState } from 'react'
import Modal from './Modal.jsx'
import { enviarRecordatorios, listarRecordatoriosPendientes } from '../services/api.js'
import { fechaCorta } from '../utilidades/formato.js'

export default function ModalRecordatorios({ abierto, onCerrar }) {
  const [pendientes, setPendientes] = useState(null)
  const [resultado, setResultado] = useState(null)
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!abierto) return
    setPendientes(null)
    setResultado(null)
    setError('')
    listarRecordatoriosPendientes()
      .then(setPendientes)
      .catch((fallo) => setError(fallo.message))
  }, [abierto])

  const total = pendientes ? pendientes.citas.length + pendientes.vacunas.length : 0

  const enviarTodo = async () => {
    setEnviando(true)
    setError('')
    try {
      setResultado(await enviarRecordatorios())
      setPendientes(await listarRecordatoriosPendientes())
    } catch (fallo) {
      setError(fallo.message)
    } finally {
      setEnviando(false)
    }
  }

  return (
    <Modal
      abierto={abierto}
      titulo="Recordatorios por correo"
      onCerrar={onCerrar}
      pie={
        <>
          <button className="boton boton-claro" onClick={onCerrar}>
            Cerrar
          </button>
          <button className="boton boton-rosa" onClick={enviarTodo} disabled={enviando || total === 0}>
            {enviando ? 'ENVIANDO...' : `ENVIAR RECORDATORIOS (${total})`}
          </button>
        </>
      }
    >
      {error && <div className="mensaje-error">{error}</div>}

      {resultado && (
        <div className={resultado.fallidos ? 'mensaje-error' : 'mensaje-exito'}>
          Se enviaron {resultado.enviados} {resultado.enviados === 1 ? 'recordatorio' : 'recordatorios'}
          {resultado.fallidos ? ` y fallaron ${resultado.fallidos} (quedan pendientes para reintentar)` : ''}.
        </div>
      )}

      {!pendientes && !error && <div className="mensaje-vacio">Buscando pendientes...</div>}

      {pendientes && (
        <>
          <div className="tarjeta-titulo">Citas confirmadas de mañana ({pendientes.citas.length})</div>
          {pendientes.citas.length === 0 && <div className="nota-tabla">No hay citas pendientes de recordatorio.</div>}
          {pendientes.citas.map((cita) => (
            <div key={`c${cita.id}`} className="linea-vacuna">
              <strong>{cita.mascota}</strong> · {cita.servicio} a las {cita.hora}
              <span className="nota-tabla"> · {cita.cliente} ({cita.correo})</span>
            </div>
          ))}

          <div className="tarjeta-titulo" style={{ marginTop: 16 }}>
            Vacunas que vencen en los próximos 7 días ({pendientes.vacunas.length})
          </div>
          {pendientes.vacunas.length === 0 && <div className="nota-tabla">No hay vacunas pendientes de recordatorio.</div>}
          {pendientes.vacunas.map((vacuna) => (
            <div key={`v${vacuna.id}`} className="linea-vacuna">
              <strong>{vacuna.mascota}</strong> · {vacuna.vacuna}, próxima dosis el {fechaCorta(vacuna.proximaDosis)}
              <span className="nota-tabla"> · {vacuna.cliente} ({vacuna.correo})</span>
            </div>
          ))}

          <p className="nota-tabla" style={{ marginTop: 16 }}>
            Solo se recuerdan las citas en estado Confirmada. Cada envío queda registrado; los que fallen se pueden
            reintentar.
          </p>
        </>
      )}
    </Modal>
  )
}
