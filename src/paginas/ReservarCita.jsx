// Pantalla 2 – Reserva de cita del cliente (/reservar).
// Asistente público de 3 etapas con 2 decisiones del cliente:
//   1. Elige el servicio y horario (servicio + calendario + horas libres)
//   2. Tus datos (titular y mascota) con el resumen de la cita al costado
//   3. Confirmación (la reserva ya quedó registrada)
// Solo se muestran los horarios libres (HU06). Si otra reserva gana el cupo
// mientras el cliente llena sus datos (409), vuelve al paso 1 sin perder lo escrito.

import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Check,
  Clock,
  Heart,
  PawPrint,
  Stethoscope,
  UserRound
} from 'lucide-react'
import logo from '../assets/logo.jpeg'
import Calendario from '../componentes/Calendario.jsx'
import {
  listarHorariosLibres,
  listarProfesionalesDelServicio,
  listarServicios,
  registrarReserva
} from '../services/api.js'
import { aIso, fechaLarga, soles } from '../utilidades/formato.js'
import { ESPECIES, SEXOS } from '../utilidades/catalogos.js'
import { IconoServicio } from '../utilidades/iconosServicio.jsx'
import {
  MENSAJE_CELULAR,
  MENSAJE_CORREO,
  REGEX_EDAD,
  celularValido,
  correoValido
} from '../utilidades/validaciones.js'

const PASOS = ['Elige el servicio y horario', 'Tus datos', 'Confirmación']

const formularioVacio = {
  nombre: '',
  celular: '',
  correo: '',
  mascota: '',
  especie: 'Perro',
  raza: '',
  edad: '',
  sexo: '',
  servicioId: null,
  veterinarioId: '',
  fecha: '',
  hora: ''
}

const mayusculaInicial = (texto) => texto.charAt(0).toUpperCase() + texto.slice(1)

// En celular las tarjetas del paso 1 van una debajo de otra: al elegir algo,
// la página baja sola a lo siguiente (servicio -> calendario -> horarios -> Continuar).
const ES_PANTALLA_ANGOSTA = '(max-width: 860px)'
function bajarA(ref) {
  if (!ref.current || !window.matchMedia(ES_PANTALLA_ANGOSTA).matches) return
  const suave = !window.matchMedia('(prefers-reduced-motion: reduce)').matches
  // Espera a que React pinte la elección (los horarios aparecen después de elegir el día).
  setTimeout(() => ref.current?.scrollIntoView({ behavior: suave ? 'smooth' : 'auto', block: 'start' }), 120)
}

// "jue., 16 de enero" para el título de los horarios.
const fechaCortaConDia = (iso) => {
  const texto = new Date(`${iso}T12:00:00`).toLocaleDateString('es-PE', { weekday: 'short', day: 'numeric', month: 'long' })
  return texto.charAt(0).toUpperCase() + texto.slice(1)
}

export default function ReservarCita() {
  const [paso, setPaso] = useState(1)
  const [servicios, setServicios] = useState([])
  const [profesionales, setProfesionales] = useState([])
  const [horarios, setHorarios] = useState([])
  const [cargandoHorarios, setCargandoHorarios] = useState(false)
  // Se incrementa para volver a pedir los horarios (por ejemplo, tras un 409).
  const [recargaHorarios, setRecargaHorarios] = useState(0)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')
  const [reservaHecha, setReservaHecha] = useState(null)
  const [formulario, setFormulario] = useState(formularioVacio)

  const cambiar = (campo, valor) => setFormulario((actual) => ({ ...actual, [campo]: valor }))

  useEffect(() => {
    listarServicios()
      .then(setServicios)
      .catch((fallo) => setError(fallo.message))
  }, [])

  // Profesionales que atienden el servicio elegido, para el selector opcional.
  useEffect(() => {
    if (!formulario.servicioId) {
      setProfesionales([])
      return
    }
    listarProfesionalesDelServicio(formulario.servicioId)
      .then(setProfesionales)
      .catch((fallo) => setError(fallo.message))
  }, [formulario.servicioId])

  // Los horarios se recalculan al cambiar la fecha, el servicio (cada uno dura
  // distinto y lo atiende otro grupo) o el profesional preferido.
  useEffect(() => {
    if (!formulario.fecha) {
      setHorarios([])
      return
    }
    setCargandoHorarios(true)
    listarHorariosLibres(formulario.fecha, formulario.servicioId, formulario.veterinarioId)
      .then(setHorarios)
      .catch((fallo) => setError(fallo.message))
      .finally(() => setCargandoHorarios(false))
  }, [formulario.fecha, formulario.servicioId, formulario.veterinarioId, recargaHorarios])

  const servicioElegido = servicios.find((s) => s.id === formulario.servicioId)
  const profesionalElegido = profesionales.find((p) => p.id === Number(formulario.veterinarioId))

  // Al cambiar de servicio cambia la duración y el grupo de profesionales,
  // así que la hora y la preferencia se limpian para que las vuelva a elegir.
  const refCalendario = useRef(null)
  const refHorarios = useRef(null)
  const refAcciones = useRef(null)

  const elegirServicio = (id) => {
    setFormulario((actual) => ({ ...actual, servicioId: id, veterinarioId: '', hora: '' }))
    // Si ya había elegido el día, lo siguiente es la hora; si no, el calendario.
    bajarA(formulario.fecha ? refHorarios : refCalendario)
  }
  const elegirFecha = (iso) => {
    setFormulario((actual) => ({ ...actual, fecha: iso, hora: '' }))
    bajarA(refHorarios)
  }
  const elegirHora = (hora) => {
    cambiar('hora', hora)
    bajarA(refAcciones)
  }
  const elegirProfesional = (id) => setFormulario((actual) => ({ ...actual, veterinarioId: id, hora: '' }))

  const irAlPaso = (numero) => {
    setError('')
    setPaso(numero)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const continuarAlPaso2 = () => {
    if (!formulario.servicioId) return setError('Elige el servicio para tu mascota.')
    if (!formulario.fecha || !formulario.hora) return setError('Elige la fecha y la hora de tu cita.')
    irAlPaso(2)
  }

  const reiniciar = () => {
    setFormulario(formularioVacio)
    setError('')
  }

  const datosCompletos = () => {
    if (!formulario.nombre.trim() || !formulario.correo.trim() || !formulario.celular.trim()) {
      return 'Completa tu nombre, correo y celular.'
    }
    if (!correoValido(formulario.correo)) return MENSAJE_CORREO
    if (!celularValido(formulario.celular)) return MENSAJE_CELULAR
    if (!formulario.mascota.trim() || !formulario.edad.trim()) return 'Completa el nombre y la edad de tu mascota.'
    if (!REGEX_EDAD.test(formulario.edad.trim())) return 'Escribe la edad como "3 años" o "6 meses".'
    return ''
  }

  const confirmar = async () => {
    const aviso = datosCompletos()
    if (aviso) return setError(aviso)
    setGuardando(true)
    setError('')
    try {
      const cita = await registrarReserva({
        cliente: { nombre: formulario.nombre, celular: formulario.celular, correo: formulario.correo },
        mascota: {
          nombre: formulario.mascota,
          especie: formulario.especie,
          raza: formulario.raza,
          edad: formulario.edad,
          sexo: formulario.sexo
        },
        servicioId: formulario.servicioId,
        veterinarioId: formulario.veterinarioId ? Number(formulario.veterinarioId) : undefined,
        fecha: formulario.fecha,
        hora: formulario.hora
      })
      setReservaHecha(cita)
      irAlPaso(3)
    } catch (fallo) {
      // Otra reserva ganó el cupo mientras el cliente llenaba sus datos: vuelve
      // a elegir hora con los horarios actualizados, sin perder lo escrito.
      if (fallo.status === 409) {
        cambiar('hora', '')
        setRecargaHorarios((n) => n + 1)
        setPaso(1)
        setError(`${fallo.message} Elige otra hora: tus datos se conservan.`)
      } else {
        setError(fallo.message)
      }
    } finally {
      setGuardando(false)
    }
  }

  return (
    <div className="pagina-publica reserva">
      <header className="rv-cabecera">
        <Link to="/reservar" className="rv-marca" aria-label="Veterinaria Paraíso – Pet Shop">
          <img src={logo} alt="" />
          <span>
            <strong>PARAÍSO</strong>
            <small>PET SHOP</small>
          </span>
        </Link>
        <Link className="boton boton-secundario" to="/login">
          <UserRound size={16} /> Soy del personal
        </Link>
      </header>

      <section className="rv-hero">
        <div className="rv-hero-texto">
          <h1>Reserva una cita</h1>
          <p>
            Cuida la salud y el bienestar de tu mejor amigo <Heart size={18} className="rv-corazon" aria-hidden="true" />
          </p>
        </div>
        <div className="rv-hero-decoracion" aria-hidden="true">
          <span className="huella h1"><PawPrint size={26} /></span>
          <span className="huella h2"><PawPrint size={18} /></span>
          <span className="circulo"><Stethoscope size={40} strokeWidth={1.5} /></span>
          <span className="huella h3"><Heart size={20} /></span>
        </div>
      </section>

      <main className="rv-contenido">
        <Pasos paso={paso} />

        {error && <div className="mensaje-error rv-error">{error}</div>}

        {paso === 1 && (
          // Tres tarjetas: servicio | calendario | horarios. En pantallas anchas van
          // lado a lado para que el paso entre completo sin desplazarse.
          <div className="rv-paso1">
            <section className="tarjeta rv-tarjeta rv-area-servicio">
              <h2 className="rv-titulo">Elige el servicio</h2>
              <p className="rv-subtitulo">Selecciona el servicio para tu mascota.</p>
              <div className="rv-servicios" role="radiogroup" aria-label="Servicios">
                {servicios.map((servicio) => {
                  const activo = formulario.servicioId === servicio.id
                  return (
                    <button
                      key={servicio.id}
                      type="button"
                      role="radio"
                      aria-checked={activo}
                      className={`rv-servicio ${activo ? 'activo' : ''}`}
                      onClick={() => elegirServicio(servicio.id)}
                    >
                      <span className="rv-servicio-icono">
                        <IconoServicio nombre={servicio.nombre} />
                      </span>
                      <span className="rv-servicio-texto">
                        <strong>{servicio.nombre}</strong>
                        <small>{servicio.descripcion}</small>
                      </span>
                      <span className="rv-servicio-datos">
                        <span>{servicio.duracion} min</span>
                        <strong>{soles(servicio.precio)}</strong>
                      </span>
                      <span className="rv-radio" aria-hidden="true" />
                    </button>
                  )
                })}
              </div>
            </section>

            <section className="tarjeta rv-tarjeta rv-area-calendario" ref={refCalendario}>
              <h2 className="rv-titulo">Disponibilidad</h2>
              <p className="rv-subtitulo">Elige la fecha de tu cita.</p>
              <Calendario fechaElegida={formulario.fecha} minimo={aIso(new Date())} onElegir={elegirFecha} />
            </section>

            <section className="tarjeta rv-tarjeta rv-area-horarios" ref={refHorarios}>
              <h2 className="rv-titulo">Horarios</h2>
              <p className="rv-subtitulo">
                {formulario.fecha ? fechaCortaConDia(formulario.fecha) : 'Elige primero el día'}
                {servicioElegido && ` · ${servicioElegido.nombre} (${servicioElegido.duracion} min)`}
              </p>

              {servicioElegido && profesionales.length > 1 && (
                <div className="campo rv-profesional">
                  <label htmlFor="profesional">¿Prefieres un profesional?</label>
                  <select id="profesional" value={formulario.veterinarioId} onChange={(e) => elegirProfesional(e.target.value)}>
                    <option value="">Sin preferencia (asignación automática)</option>
                    {profesionales.map((profesional) => (
                      <option key={profesional.id} value={profesional.id}>
                        {profesional.nombre}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <Horarios
                formulario={formulario}
                servicio={servicioElegido}
                horarios={horarios}
                cargando={cargandoHorarios}
                onElegir={elegirHora}
              />

              <div className="rv-acciones" ref={refAcciones}>
                <button className="boton boton-secundario" onClick={reiniciar}>
                  Cancelar
                </button>
                <button className="boton boton-primario" onClick={continuarAlPaso2}>
                  Continuar <ArrowRight size={18} />
                </button>
              </div>
            </section>
          </div>
        )}

        {paso === 2 && (
          <div className="rv-columnas rv-columnas-datos">
            <section className="tarjeta rv-tarjeta">
              <h2 className="rv-titulo">Tus datos</h2>
              <p className="rv-subtitulo">Completa la información del titular y de tu mascota.</p>
              <DatosTitular formulario={formulario} cambiar={cambiar} />
              <DatosMascota formulario={formulario} cambiar={cambiar} />
            </section>

            <aside className="rv-lateral">
              <Resumen formulario={formulario} servicio={servicioElegido} profesional={profesionalElegido} />
              <div className="rv-acciones">
                <button className="boton boton-secundario" onClick={() => irAlPaso(1)}>
                  <ArrowLeft size={18} /> Volver
                </button>
                <button className="boton boton-primario" onClick={confirmar} disabled={guardando}>
                  {guardando ? 'Reservando...' : (
                    <>
                      Confirmar reserva <ArrowRight size={18} />
                    </>
                  )}
                </button>
              </div>
            </aside>
          </div>
        )}

        {paso === 3 && reservaHecha && <Confirmacion reserva={reservaHecha} />}
      </main>

      <footer className="rv-pie">Veterinaria Paraíso – Pet Shop · Lima · Atención de lunes a sábado, de 9:00 a 19:00</footer>
    </div>
  )
}

/* ------------------------------------------------------------------ Indicador de pasos */

function Pasos({ paso }) {
  return (
    <ol className="rv-pasos">
      {PASOS.map((texto, indice) => {
        const numero = indice + 1
        const estado = numero < paso ? 'completado' : numero === paso ? 'activo' : ''
        return (
          <li key={texto} className={`rv-paso ${estado}`} aria-current={numero === paso ? 'step' : undefined}>
            <span className="rv-paso-numero">{numero < paso ? <Check size={14} strokeWidth={3} /> : numero}</span>
            <span>{texto}</span>
          </li>
        )
      })}
    </ol>
  )
}

/* ------------------------------------------------------------------ Paso 1: horarios */

// Solo se muestran las franjas libres (HU06); las ocupadas o ya pasadas no se ofrecen.
function Horarios({ formulario, servicio, horarios, cargando, onElegir }) {
  if (!formulario.fecha) return <p className="rv-aviso">Selecciona un día en el calendario.</p>
  if (cargando) return <p className="rv-aviso">Buscando horarios...</p>

  const libres = horarios.filter((h) => h.libre)
  return (
    <div className="rv-horarios">
      {!servicio && <p className="rv-ayuda rv-ayuda-horarios">Elige el servicio para ver los horarios según su duración.</p>}
      {libres.length === 0 ? (
        <p className="rv-aviso">No quedan horarios libres este día. Prueba con otro.</p>
      ) : (
        <div className="rv-horas">
          {libres.map((horario) => (
            <button
              key={horario.hora}
              className={`rv-hora ${formulario.hora === horario.hora ? 'seleccionada' : ''}`}
              onClick={() => onElegir(horario.hora)}
              title={`${horario.cupos} ${horario.cupos === 1 ? 'cupo libre' : 'cupos libres'}`}
            >
              {horario.hora}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

/* ------------------------------------------------------------------ Paso 2: datos */

function Campo({ id, etiqueta, obligatorio, children }) {
  return (
    <div className="campo">
      <label htmlFor={id}>
        {etiqueta}
        {obligatorio && <span className="rv-obligatorio"> *</span>}
      </label>
      {children}
    </div>
  )
}

function DatosTitular({ formulario, cambiar }) {
  return (
    <fieldset className="rv-grupo">
      <legend>
        <UserRound size={20} /> Datos del titular
      </legend>
      <Campo id="nombre" etiqueta="Nombre completo" obligatorio>
        <input id="nombre" value={formulario.nombre} onChange={(e) => cambiar('nombre', e.target.value)} placeholder="Ej. Ana Torres Rivera" autoComplete="name" />
      </Campo>
      <div className="fila-campos">
        <Campo id="correo" etiqueta="Correo electrónico" obligatorio>
          <input id="correo" type="email" value={formulario.correo} onChange={(e) => cambiar('correo', e.target.value)} placeholder="ana.torres@email.com" autoComplete="email" />
        </Campo>
        <Campo id="celular" etiqueta="Celular" obligatorio>
          <input id="celular" inputMode="numeric" value={formulario.celular} onChange={(e) => cambiar('celular', e.target.value)} placeholder="987 654 321" autoComplete="tel" />
        </Campo>
      </div>
      <p className="rv-ayuda">Te enviaremos la confirmación de la cita a tu correo.</p>
    </fieldset>
  )
}

function DatosMascota({ formulario, cambiar }) {
  return (
    <fieldset className="rv-grupo">
      <legend>
        <PawPrint size={20} /> Datos de tu mascota
      </legend>
      <div className="fila-campos">
        <Campo id="mascota" etiqueta="Nombre de la mascota" obligatorio>
          <input id="mascota" value={formulario.mascota} onChange={(e) => cambiar('mascota', e.target.value)} placeholder="Ej. Max" />
        </Campo>
        <Campo id="especie" etiqueta="Especie" obligatorio>
          <select id="especie" value={formulario.especie} onChange={(e) => cambiar('especie', e.target.value)}>
            {ESPECIES.map((especie) => (
              <option key={especie} value={especie}>
                {especie}
              </option>
            ))}
          </select>
        </Campo>
      </div>
      <div className="fila-campos">
        <Campo id="raza" etiqueta="Raza">
          <input id="raza" value={formulario.raza} onChange={(e) => cambiar('raza', e.target.value)} placeholder="Ej. Beagle" />
        </Campo>
        <Campo id="edad" etiqueta="Edad" obligatorio>
          <input id="edad" value={formulario.edad} onChange={(e) => cambiar('edad', e.target.value)} placeholder='Ej. "3 años" o "6 meses"' />
        </Campo>
      </div>
      <div className="campo">
        <span className="rv-etiqueta">Sexo</span>
        <div className="rv-opciones" role="radiogroup" aria-label="Sexo de la mascota">
          {SEXOS.map((sexo) => (
            <label key={sexo.valor} className="rv-opcion">
              <input type="radio" name="sexo" value={sexo.valor} checked={formulario.sexo === sexo.valor} onChange={() => cambiar('sexo', sexo.valor)} />
              {sexo.texto}
            </label>
          ))}
        </div>
      </div>
    </fieldset>
  )
}

function Resumen({ formulario, servicio, profesional }) {
  const mascota = formulario.mascota.trim()
    ? `${formulario.mascota.trim()} (${[formulario.especie, formulario.edad.trim()].filter(Boolean).join(', ')})`
    : 'Completa sus datos'
  return (
    <section className="tarjeta rv-resumen">
      <h2 className="rv-titulo">
        <CalendarDays size={22} /> Resumen de tu cita
      </h2>
      {servicio && (
        <div className="rv-resumen-servicio">
          <IconoServicio nombre={servicio.nombre} size={30} />
          <div>
            <strong>{servicio.nombre}</strong>
            <small>{servicio.descripcion}</small>
          </div>
        </div>
      )}
      <Dato icono={<CalendarDays size={20} />} clave="Fecha" valor={formulario.fecha ? mayusculaInicial(fechaLarga(formulario.fecha)) : '—'} />
      <Dato icono={<Clock size={20} />} clave="Hora" valor={formulario.hora || '—'} />
      <Dato icono={<UserRound size={20} />} clave="Te atiende" valor={profesional ? profesional.nombre : 'Se asigna al confirmar'} />
      <Dato icono={<PawPrint size={20} />} clave="Mascota" valor={mascota} />
      {servicio && (
        <div className="rv-total">
          <span>Total a pagar en la veterinaria</span>
          <strong>{soles(servicio.precio)}</strong>
        </div>
      )}
    </section>
  )
}

function Dato({ icono, clave, valor }) {
  return (
    <div className="rv-dato">
      <span className="rv-dato-icono">{icono}</span>
      <div>
        <small>{clave}</small>
        <strong>{valor}</strong>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ Paso 3: confirmación */

function Confirmacion({ reserva }) {
  return (
    <section className="tarjeta rv-confirmacion">
      <span className="rv-check" aria-hidden="true">
        <Check size={34} strokeWidth={3} />
      </span>
      <h2>¡Reserva registrada!</h2>
      <p>
        <strong>{reserva.mascota}</strong> tiene cita el <strong>{fechaLarga(reserva.fecha)}</strong> a las{' '}
        <strong>{reserva.hora}</strong> para <strong>{reserva.servicio}</strong>.
      </p>
      <p>
        Te atenderá <strong>{reserva.veterinario}</strong>.
      </p>
      <p className="rv-codigo">
        Código de reserva <strong>R-{String(reserva.id).padStart(4, '0')}</strong>
      </p>
      <p className="rv-ayuda">Te enviamos la confirmación por correo. Si no puedes asistir, escríbenos para reprogramar.</p>
      <Link className="boton boton-primario" to="/reservar" onClick={() => window.location.reload()}>
        Reservar otra cita
      </Link>
    </section>
  )
}
