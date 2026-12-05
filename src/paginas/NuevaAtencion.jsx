// Pantalla 5 – Registro clínico del veterinario (/atenciones/nueva?cita=:id).
// El formulario cambia según el servicio de la cita (consulta/control,
// vacunación o desparasitación). El veterinario no marca atendida ni cobra:
// eso lo hace recepción al cerrar la cita.

import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import Chip from '../componentes/Chip.jsx'
import { FECHA_HOY, obtenerAtencionDeCita, registrarAtencionClinica } from '../services/api.js'
import { fechaCorta, fechaLarga } from '../utilidades/formato.js'

const TITULOS = {
  CONSULTA: 'Consulta / control',
  VACUNACION: 'Vacunación',
  DESPARASITACION: 'Desparasitación'
}

export default function NuevaAtencion() {
  const navegar = useNavigate()
  const [parametros] = useSearchParams()
  const citaId = parametros.get('cita')

  const [datos, setDatos] = useState(null)
  const [cargando, setCargando] = useState(true)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')

  const [formulario, setFormulario] = useState({
    diagnostico: '',
    tratamiento: '',
    indicaciones: '',
    proximoControl: '',
    vacuna: '',
    proximaDosis: '',
    motivo: 'RUTINARIA',
    producto: '',
    dosis: ''
  })
  const cambiar = (campo, valor) => setFormulario((actual) => ({ ...actual, [campo]: valor }))

  useEffect(() => {
    if (!citaId) {
      setError('Entra desde tu agenda con "Registrar atención".')
      setCargando(false)
      return
    }
    obtenerAtencionDeCita(citaId)
      .then(setDatos)
      .catch((fallo) => setError(fallo.message))
      .finally(() => setCargando(false))
  }, [citaId])

  // Campos obligatorios según el tipo de atención (la API aplica las mismas reglas).
  const faltaDato = (ficha) => {
    if (ficha === 'VACUNACION') {
      if (!formulario.vacuna.trim()) return 'Indica la vacuna aplicada.'
      if (formulario.motivo === 'ENFERMEDAD' && !formulario.diagnostico.trim()) {
        return 'Si la vacuna es por enfermedad, escribe el diagnóstico.'
      }
      return ''
    }
    if (ficha === 'DESPARASITACION') {
      return formulario.producto.trim() ? '' : 'Indica el producto o medicamento antiparasitario.'
    }
    return formulario.diagnostico.trim() ? '' : 'El diagnóstico es obligatorio.'
  }

  const guardar = async () => {
    const aviso = faltaDato(datos.cita.ficha)
    if (aviso) {
      setError(aviso)
      return
    }
    setGuardando(true)
    setError('')
    try {
      await registrarAtencionClinica(citaId, formulario)
      navegar('/agenda')
    } catch (fallo) {
      setError(fallo.message)
    } finally {
      setGuardando(false)
    }
  }

  if (cargando) return <div className="mensaje-vacio">Cargando cita...</div>
  if (!datos) return <div className="mensaje-error">{error}</div>

  const { cita, mascota, atencion } = datos
  const ficha = cita.ficha
  const conAlergias = mascota.alergias && mascota.alergias !== 'Ninguna registrada'
  const esFutura = !atencion && cita.fecha > FECHA_HOY

  return (
    <>
      <div className="encabezado-pagina">
        <h1>
          {TITULOS[ficha] || 'Atención'} - {mascota.nombre}
        </h1>
        <div className="acciones">
          <span style={{ color: 'var(--texto-suave)', fontSize: 13 }}>
            Ficha {mascota.ficha} · {mascota.especie} · Dueño: {mascota.dueno ? mascota.dueno.nombre : '—'}
          </span>
        </div>
      </div>

      {conAlergias && <div className="aviso-alergias">⚠ Alergias: {mascota.alergias}</div>}
      {error && <div className="mensaje-error">{error}</div>}

      <div className="tarjeta">
        <div className="tarjeta-titulo">
          {cita.servicio} · {fechaLarga(cita.fecha)} · {cita.hora}
        </div>

        {esFutura && (
          <div className="mensaje-vacio">
            Esta cita es para el {fechaCorta(cita.fecha)}. Se registra el día de la cita; si la mascota llegó antes,
            pide a recepción que la reprograme para hoy.
          </div>
        )}

        {atencion ? (
          <RegistroHecho atencion={atencion} />
        ) : esFutura ? null : (
          <>
            {ficha === 'VACUNACION' && <CamposVacunacion formulario={formulario} cambiar={cambiar} />}
            {ficha === 'DESPARASITACION' && <CamposDesparasitacion formulario={formulario} cambiar={cambiar} />}
            {ficha === 'CONSULTA' && <CamposConsulta formulario={formulario} cambiar={cambiar} />}

            <CampoTexto
              id="indicaciones"
              etiqueta="Indicaciones para el dueño (opcional)"
              valor={formulario.indicaciones}
              onCambio={(v) => cambiar('indicaciones', v)}
              placeholder="Cuidados en casa, alimentación, signos de alarma..."
            />
          </>
        )}

        <div className="navegacion-pasos">
          <Link className="boton boton-claro" to="/agenda">
            {atencion ? '← Volver a la agenda' : 'Cancelar'}
          </Link>
          {!atencion && !esFutura && (
            <button className="boton boton-rosa" onClick={guardar} disabled={guardando}>
              {guardando ? 'GUARDANDO...' : 'GUARDAR ATENCIÓN'}
            </button>
          )}
        </div>
      </div>
    </>
  )
}

function CamposConsulta({ formulario, cambiar }) {
  return (
    <>
      <CampoTexto
        id="diagnostico"
        etiqueta="Diagnóstico"
        valor={formulario.diagnostico}
        onCambio={(v) => cambiar('diagnostico', v)}
        placeholder="Describe los hallazgos de la revisión..."
      />
      <CampoTexto
        id="tratamiento"
        etiqueta="Tratamiento y medicamentos"
        valor={formulario.tratamiento}
        onCambio={(v) => cambiar('tratamiento', v)}
        placeholder="Medicamento, dosis, frecuencia y duración..."
      />
      <CampoFecha
        id="control"
        etiqueta="Próximo control (opcional)"
        valor={formulario.proximoControl}
        onCambio={(v) => cambiar('proximoControl', v)}
      />
    </>
  )
}

function CamposVacunacion({ formulario, cambiar }) {
  return (
    <>
      <div className="fila-campos">
        <div className="campo">
          <label htmlFor="vacuna">Vacuna aplicada</label>
          <input
            id="vacuna"
            value={formulario.vacuna}
            onChange={(e) => cambiar('vacuna', e.target.value)}
            placeholder="Ej. Séxtuple, antirrábica, triple felina..."
          />
        </div>
        <CampoFecha
          id="proxima-dosis"
          etiqueta="Próxima dosis (opcional)"
          valor={formulario.proximaDosis}
          onCambio={(v) => cambiar('proximaDosis', v)}
        />
      </div>

      <div className="campo">
        <label>Motivo</label>
        <div className="grupo-chips">
          <Chip texto="Rutinaria" activo={formulario.motivo === 'RUTINARIA'} onClic={() => cambiar('motivo', 'RUTINARIA')} />
          <Chip texto="Por enfermedad" activo={formulario.motivo === 'ENFERMEDAD'} onClic={() => cambiar('motivo', 'ENFERMEDAD')} />
        </div>
      </div>

      {formulario.motivo === 'ENFERMEDAD' && (
        <>
          <CampoTexto
            id="diagnostico"
            etiqueta="Diagnóstico"
            valor={formulario.diagnostico}
            onCambio={(v) => cambiar('diagnostico', v)}
            placeholder="Enfermedad o condición que motiva la vacuna..."
          />
          <CampoTexto
            id="tratamiento"
            etiqueta="Tratamiento y medicamentos (opcional)"
            valor={formulario.tratamiento}
            onCambio={(v) => cambiar('tratamiento', v)}
            placeholder="Medicamento, dosis, frecuencia y duración..."
          />
        </>
      )}
    </>
  )
}

function CamposDesparasitacion({ formulario, cambiar }) {
  return (
    <>
      <div className="fila-campos">
        <div className="campo">
          <label htmlFor="producto">Producto o medicamento</label>
          <input
            id="producto"
            value={formulario.producto}
            onChange={(e) => cambiar('producto', e.target.value)}
            placeholder="Ej. Drontal Plus, Bravecto..."
          />
        </div>
        <div className="campo">
          <label htmlFor="dosis">Dosis (opcional)</label>
          <input
            id="dosis"
            value={formulario.dosis}
            onChange={(e) => cambiar('dosis', e.target.value)}
            placeholder="Ej. 1 tableta de 10 kg"
          />
        </div>
      </div>
      <CampoFecha
        id="proxima-desparasitacion"
        etiqueta="Próxima desparasitación (opcional)"
        valor={formulario.proximoControl}
        onCambio={(v) => cambiar('proximoControl', v)}
      />
      <CampoTexto
        id="diagnostico"
        etiqueta="Hallazgos (opcional)"
        valor={formulario.diagnostico}
        onCambio={(v) => cambiar('diagnostico', v)}
        placeholder="Solo si encontraste parásitos u otra condición..."
      />
    </>
  )
}

// Vista de solo lectura cuando el veterinario ya registró la cita.
function RegistroHecho({ atencion }) {
  return (
    <div className="resumen-reserva">
      <div className="mensaje-exito">
        Atención registrada por {atencion.profesional} el {fechaCorta(atencion.fecha)}. Recepción se encarga del cierre y el cobro.
      </div>
      {atencion.vacuna && (
        <Linea
          clave="Vacuna"
          valor={`${atencion.vacuna.nombre}${atencion.vacuna.proximaDosis ? ` · próxima dosis ${fechaCorta(atencion.vacuna.proximaDosis)}` : ''}`}
        />
      )}
      {atencion.diagnostico && <Linea clave="Diagnóstico" valor={atencion.diagnostico} />}
      {atencion.tratamiento && <Linea clave="Tratamiento" valor={atencion.tratamiento} />}
      {atencion.indicaciones && <Linea clave="Indicaciones" valor={atencion.indicaciones} />}
      {atencion.proximoControl && <Linea clave="Próximo control" valor={fechaCorta(atencion.proximoControl)} />}
    </div>
  )
}

function CampoTexto({ id, etiqueta, valor, onCambio, placeholder }) {
  return (
    <div className="campo">
      <label htmlFor={id}>{etiqueta}</label>
      <textarea id={id} value={valor} onChange={(e) => onCambio(e.target.value)} placeholder={placeholder} />
    </div>
  )
}

function CampoFecha({ id, etiqueta, valor, onCambio }) {
  return (
    <div className="campo">
      <label htmlFor={id}>{etiqueta}</label>
      <input id={id} type="date" value={valor} onChange={(e) => onCambio(e.target.value)} />
    </div>
  )
}

function Linea({ clave, valor }) {
  return (
    <div className="linea">
      <span className="clave">{clave}</span>
      <span className="valor">{valor}</span>
    </div>
  )
}
