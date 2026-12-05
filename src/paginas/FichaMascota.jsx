// Pantalla 4b – Ficha e historial de la mascota (/mascotas/:id).

import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import ModalMascota from '../componentes/ModalMascota.jsx'
import Tabla from '../componentes/Tabla.jsx'
import {
  listarAtencionesDeMascota,
  listarVacunasDeMascota,
  obtenerMascota
} from '../services/api.js'
import { fechaCorta, soles } from '../utilidades/formato.js'

const iconoEspecie = (especie) => {
  if (especie === 'Gato') return '🐱'
  if (especie === 'Ave') return '🐦'
  if (especie === 'Conejo') return '🐰'
  return '🐶'
}

export default function FichaMascota() {
  const { id } = useParams()
  const [mascota, setMascota] = useState(null)
  const [atenciones, setAtenciones] = useState([])
  const [vacunas, setVacunas] = useState([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState('')
  const [editando, setEditando] = useState(false)

  useEffect(() => {
    setCargando(true)
    setError('')
    Promise.all([obtenerMascota(id), listarAtencionesDeMascota(id), listarVacunasDeMascota(id)])
      .then(([datosMascota, listaAtenciones, listaVacunas]) => {
        setMascota(datosMascota)
        setAtenciones(listaAtenciones)
        setVacunas(listaVacunas)
      })
      .catch((fallo) => setError(fallo.message))
      .finally(() => setCargando(false))
  }, [id])

  if (cargando) return <div className="mensaje-vacio">Cargando ficha...</div>

  if (error) return <div className="mensaje-error">{error}</div>

  if (!mascota) {
    return (
      <div className="tarjeta">
        <div className="mensaje-vacio">No se encontró la mascota solicitada.</div>
        <Link className="boton boton-claro" to="/mascotas">
          Volver al listado
        </Link>
      </div>
    )
  }

  const columnasAtenciones = [
    { clave: 'fecha', titulo: 'Fecha', render: (a) => fechaCorta(a.fecha) },
    { clave: 'motivo', titulo: 'Motivo' },
    { clave: 'diagnostico', titulo: 'Diagnóstico', render: (a) => a.diagnostico || '—' },
    { clave: 'tratamiento', titulo: 'Tratamiento', render: (a) => a.tratamiento || '—' },
    { clave: 'indicaciones', titulo: 'Indicaciones / observaciones', render: (a) => a.indicaciones || '—' },
    { clave: 'veterinario', titulo: 'Veterinario' },
    { clave: 'total', titulo: 'Total', render: (a) => soles(a.total) }
  ]

  const columnasVacunas = [
    { clave: 'vacuna', titulo: 'Vacuna' },
    { clave: 'ultimaDosis', titulo: 'Última dosis', render: (v) => fechaCorta(v.ultimaDosis) },
    { clave: 'proximaDosis', titulo: 'Próxima dosis', render: (v) => fechaCorta(v.proximaDosis) },
    { clave: 'recordatorio', titulo: 'Recordatorio' }
  ]

  // La API ya marca qué vacunas tienen la próxima dosis en los próximos 7 días.
  const proximasAVencer = vacunas.filter((v) => v.proximaAVencer)

  return (
    <>
      <div className="encabezado-pagina">
        <h1>Ficha de {mascota.nombre}</h1>
        <div className="acciones">
          <Link className="boton boton-claro" to="/mascotas">
            ← Volver
          </Link>
          {/* Recepción y el veterinario pueden completar o corregir la ficha. */}
          <button className="boton boton-azul" onClick={() => setEditando(true)}>
            Editar ficha
          </button>
        </div>
      </div>

      <div className="tarjeta">
        <div className="cabecera-mascota">
          <div className="foto-mascota">{iconoEspecie(mascota.especie)}</div>

          <div className="datos-mascota">
            <h2 style={{ marginBottom: 2 }}>{mascota.nombre}</h2>
            <div style={{ color: 'var(--texto-suave)', fontSize: 13 }}>
              Ficha N.° {mascota.ficha}
            </div>

            {/* PF-04: las alergias se ven en la cabecera, sin hacer scroll. */}
            {mascota.alergiasRegistradas && (
              <div className="aviso-alergias" style={{ marginTop: 10, marginBottom: 0 }}>
                ⚠ Alergias: {mascota.alergiasRegistradas}
              </div>
            )}

            <div className="rejilla-datos">
              <Dato clave="Especie" valor={mascota.especie} />
              <Dato clave="Raza" valor={mascota.raza} />
              <Dato clave="Edad" valor={mascota.edad} />
              <Dato clave="Peso" valor={mascota.peso} />
              <Dato clave="Alergias" valor={mascota.alergias} />
              <Dato clave="Dueño" valor={mascota.dueno ? mascota.dueno.nombre : '-'} />
              <Dato clave="Celular" valor={mascota.dueno ? mascota.dueno.celular : '-'} />
              <Dato clave="Correo" valor={mascota.dueno ? mascota.dueno.correo : '-'} />
            </div>
          </div>
        </div>
      </div>

      <div className="tarjeta">
        <div className="tarjeta-titulo">Historial de atenciones</div>
        <Tabla
          columnas={columnasAtenciones}
          filas={atenciones}
          mensajeVacio="Esta mascota aún no tiene atenciones registradas."
        />
      </div>

      {proximasAVencer.length > 0 && (
        <div className="tarjeta aviso-vacunas">
          <div className="tarjeta-titulo">Vacunas próximas a vencer (próximos 7 días)</div>
          {proximasAVencer.map((v) => (
            <div key={v.id} className="linea-vacuna">
              <strong>{v.vacuna}</strong> · próxima dosis el {fechaCorta(v.proximaDosis)}
              {v.diasParaDosis === 0 ? ' (hoy)' : ` (en ${v.diasParaDosis} ${v.diasParaDosis === 1 ? 'día' : 'días'})`}
              <span className="nota-tabla"> · Recordatorio: {v.recordatorio}</span>
            </div>
          ))}
        </div>
      )}

      <div className="tarjeta">
        <div className="tarjeta-titulo">Vacunas y próximas dosis</div>
        <Tabla
          columnas={columnasVacunas}
          filas={vacunas}
          mensajeVacio="No hay vacunas registradas."
        />
      </div>

      <ModalMascota
        abierto={editando}
        mascota={mascota}
        onCerrar={() => setEditando(false)}
        onGuardado={(actualizada) => {
          setEditando(false)
          setMascota(actualizada)
        }}
      />
    </>
  )
}

function Dato({ clave, valor }) {
  return (
    <div className="dato">
      <div className="clave">{clave}</div>
      <div className="valor">{valor}</div>
    </div>
  )
}
