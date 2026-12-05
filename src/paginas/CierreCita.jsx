// Cierre de una cita en recepción (/citas/:id/cierre): marcar atendida y cobrar.
// - Servicios del veterinario: muestra lo que registró y se cobra al final.
// - Baño y corte: el groomer no usa el sistema, así que recepción anota sus
//   observaciones. Se puede cobrar por adelantado y marcar atendida después.

import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import Chip from '../componentes/Chip.jsx'
import EtiquetaEstado from '../componentes/EtiquetaEstado.jsx'
import {
  FECHA_HOY,
  METODOS_PAGO,
  cobrarCita,
  listarProductos,
  marcarCitaAtendida,
  obtenerAtencionDeCita
} from '../services/api.js'
import { fechaCorta, fechaLarga, soles } from '../utilidades/formato.js'

const itemVacio = () => ({ descripcion: '', cantidad: 1, precio: 0 })

export default function CierreCita() {
  const { id } = useParams()
  const navegar = useNavigate()

  const [datos, setDatos] = useState(null)
  const [productos, setProductos] = useState([])
  const [cargando, setCargando] = useState(true)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')
  const [mensaje, setMensaje] = useState('')

  const [observaciones, setObservaciones] = useState('')
  const [extras, setExtras] = useState([])
  const [aplicarPromo, setAplicarPromo] = useState(false)
  const [metodoPago, setMetodoPago] = useState('Efectivo')

  const cargar = useCallback(async () => {
    try {
      const respuesta = await obtenerAtencionDeCita(id)
      setDatos(respuesta)
      setObservaciones(respuesta.atencion?.indicaciones || '')
    } catch (fallo) {
      setError(fallo.message)
    } finally {
      setCargando(false)
    }
  }, [id])

  // Al cambiar de cita (sin volver a la agenda) no deben verse los datos de la anterior.
  useEffect(() => {
    setDatos(null)
    setCargando(true)
    setError('')
    setMensaje('')
    setExtras([])
    setAplicarPromo(false)
    cargar()
  }, [cargar])

  useEffect(() => {
    listarProductos().then(setProductos).catch((fallo) => setError(fallo.message))
  }, [])

  if (cargando) return <div className="mensaje-vacio">Cargando cita...</div>
  if (!datos) return <div className="mensaje-error">{error}</div>

  const { cita, mascota, atencion, cobro } = datos
  const esGrooming = cita.ficha === 'GROOMING'
  const pago = cobro.pago
  const cerrada = cita.estado === 'Atendida'
  const esperandoVeterinario = !esGrooming && !atencion
  // Una cita de un día futuro no se marca atendida (solo se puede adelantar el pago del baño).
  const esFutura = cita.fecha > FECHA_HOY
  const conAlergias = mascota.alergias && mascota.alergias !== 'Ninguna registrada'

  const precioServicio = aplicarPromo ? 0 : cobro.servicio.precio
  const total =
    precioServicio + extras.reduce((suma, item) => suma + Number(item.cantidad || 0) * Number(item.precio || 0), 0)

  const cambiarExtra = (indice, campo, valor) =>
    setExtras((actuales) => actuales.map((item, i) => (i === indice ? { ...item, [campo]: valor } : item)))

  // Al elegir un ítem del catálogo se completa el precio automáticamente.
  const elegirDescripcion = (indice, texto) => {
    const producto = productos.find((p) => p.nombre === texto)
    setExtras((actuales) =>
      actuales.map((item, i) =>
        i === indice ? { ...item, descripcion: texto, precio: producto ? producto.precio : item.precio } : item
      )
    )
  }

  const ejecutar = async (accion, textoExito) => {
    setGuardando(true)
    setError('')
    setMensaje('')
    try {
      await accion()
      setMensaje(textoExito)
      setExtras([])
      setAplicarPromo(false)
      await cargar()
    } catch (fallo) {
      setError(fallo.message)
    } finally {
      setGuardando(false)
    }
  }

  const cobrar = (marcarAtendida) =>
    ejecutar(
      () =>
        cobrarCita(cita.id, {
          extras: extras.map((item) => ({ ...item, cantidad: Number(item.cantidad), precio: Number(item.precio) })),
          metodoPago,
          observaciones,
          aplicarPromo,
          marcarAtendida
        }),
      marcarAtendida ? 'Cobro registrado y cita marcada como atendida.' : 'Cobro por adelantado registrado.'
    )

  const marcarAtendida = () =>
    ejecutar(() => marcarCitaAtendida(cita.id, observaciones), 'Cita marcada como atendida.')

  return (
    <>
      <div className="encabezado-pagina">
        <h1>Atención y cobro - {mascota.nombre}</h1>
        <div className="acciones">
          <span style={{ color: 'var(--texto-suave)', fontSize: 13 }}>
            Ficha {mascota.ficha} · {mascota.especie} · Dueño: {mascota.dueno ? mascota.dueno.nombre : '—'}
          </span>
        </div>
      </div>

      {conAlergias && <div className="aviso-alergias">⚠ Alergias: {mascota.alergias}</div>}
      {error && <div className="mensaje-error">{error}</div>}
      {mensaje && <div className="mensaje-exito">{mensaje}</div>}
      {esFutura && !cerrada && (
        <div className="aviso-alergias">
          Esta cita es para el {fechaCorta(cita.fecha)}: todavía no se puede marcar como atendida.
          {esGrooming ? ' Puedes cobrar el baño por adelantado.' : ''} Si la mascota llegó antes, reprograma la cita para hoy.
        </div>
      )}

      <div className="columnas-atencion">
        {/* ------------------------------------------------ Lo que se hizo */}
        <div className="tarjeta">
          <div className="tarjeta-titulo">Atención</div>
          <div className="resumen-reserva">
            <Linea clave="Servicio" valor={cita.servicio} />
            <Linea clave="Fecha" valor={`${fechaLarga(cita.fecha)} · ${cita.hora}`} />
            <Linea clave={esGrooming ? 'Groomer' : 'Veterinario'} valor={cita.veterinario} />
            <Linea clave="Estado" valor={<EtiquetaEstado estado={cita.estado} />} />
          </div>

          {esGrooming && (
            <div className="campo" style={{ marginTop: 16 }}>
              <label htmlFor="observaciones">Observaciones del groomer (opcional)</label>
              <textarea
                id="observaciones"
                value={observaciones}
                onChange={(e) => setObservaciones(e.target.value)}
                placeholder="Lo que el groomer te comentó: piel, pulgas, nudos, comportamiento..."
                disabled={cerrada}
              />
            </div>
          )}

          {!esGrooming && esperandoVeterinario && (
            <div className="mensaje-vacio">
              Esperando el registro de {cita.veterinario}. Se podrá cobrar cuando el veterinario termine.
            </div>
          )}

          {!esGrooming && atencion && (
            <div className="resumen-reserva" style={{ marginTop: 12 }}>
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
          )}
        </div>

        {/* ------------------------------------------------ Cobro */}
        <div className="tarjeta">
          <div className="tarjeta-titulo">Cobro</div>

          {pago ? (
            <ComprobanteRegistrado pago={pago} />
          ) : (
            <>
              <div className="tabla-envoltura">
                <table className="tabla">
                  <thead>
                    <tr>
                      <th>Detalle</th>
                      <th style={{ width: 70 }}>Cant.</th>
                      <th style={{ width: 100 }}>Precio</th>
                      <th style={{ width: 100 }}>Subtotal</th>
                      <th style={{ width: 40 }}></th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>
                        {cobro.servicio.descripcion}
                        {aplicarPromo && <span className="nota-tabla"> (promo 2x1)</span>}
                      </td>
                      <td style={{ textAlign: 'center' }}>1</td>
                      <td style={{ textAlign: 'right' }}>{soles(precioServicio)}</td>
                      <td style={{ textAlign: 'right', fontWeight: 600 }}>{soles(precioServicio)}</td>
                      <td></td>
                    </tr>
                    {extras.map((item, indice) => (
                      <tr key={indice}>
                        <td>
                          <input
                            className="entrada-tabla"
                            list="catalogo-cobro"
                            value={item.descripcion}
                            onChange={(e) => elegirDescripcion(indice, e.target.value)}
                            placeholder="Producto o medicamento"
                          />
                        </td>
                        <td>
                          <input
                            className="entrada-tabla numero"
                            type="number"
                            min="1"
                            value={item.cantidad}
                            onChange={(e) => cambiarExtra(indice, 'cantidad', e.target.value)}
                          />
                        </td>
                        <td>
                          <input
                            className="entrada-tabla numero"
                            type="number"
                            min="0"
                            step="0.5"
                            value={item.precio}
                            onChange={(e) => cambiarExtra(indice, 'precio', e.target.value)}
                          />
                        </td>
                        <td style={{ textAlign: 'right', fontWeight: 600 }}>
                          {soles(Number(item.cantidad || 0) * Number(item.precio || 0))}
                        </td>
                        <td>
                          <button
                            className="boton-quitar"
                            onClick={() => setExtras((actuales) => actuales.filter((_, i) => i !== indice))}
                            aria-label="Quitar ítem"
                          >
                            ×
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <datalist id="catalogo-cobro">
                {productos.map((producto) => (
                  <option key={producto.id} value={producto.nombre} />
                ))}
              </datalist>

              <button className="boton-texto" onClick={() => setExtras((actuales) => [...actuales, itemVacio()])}>
                + Agregar producto o medicamento
              </button>

              {esGrooming && (
                <label className={`opcion-promo ${cobro.promo2x1.disponible ? '' : 'deshabilitada'}`}>
                  <input
                    type="checkbox"
                    checked={aplicarPromo}
                    disabled={!cobro.promo2x1.disponible}
                    onChange={(e) => setAplicarPromo(e.target.checked)}
                  />
                  <span>
                    Aplicar promo 2x1 (lunes y miércoles)
                    <span className="nota-tabla"> · {cobro.promo2x1.motivo}</span>
                  </span>
                </label>
              )}

              <div className="tabla-total">
                <span>TOTAL</span>
                <span>{soles(total)}</span>
              </div>

              <div className="campo" style={{ marginTop: 12 }}>
                <label>Método de pago</label>
                <div className="grupo-chips">
                  {METODOS_PAGO.map((metodo) => (
                    <Chip key={metodo} texto={metodo} activo={metodoPago === metodo} onClic={() => setMetodoPago(metodo)} />
                  ))}
                </div>
              </div>
            </>
          )}

          <div className="navegacion-pasos">
            <button className="boton boton-claro" onClick={() => navegar(-1)}>
              ← Volver
            </button>

            {!pago && esGrooming && (
              <div className="acciones-cierre">
                <button className="boton boton-azul" onClick={() => cobrar(false)} disabled={guardando}>
                  Cobrar por adelantado
                </button>
                {!esFutura && (
                  <button className="boton boton-rosa" onClick={() => cobrar(true)} disabled={guardando}>
                    {guardando ? 'GUARDANDO...' : 'MARCAR ATENDIDA Y COBRAR'}
                  </button>
                )}
              </div>
            )}

            {!pago && !esGrooming && (
              <button className="boton boton-rosa" onClick={() => cobrar(true)} disabled={guardando || esperandoVeterinario}>
                {guardando ? 'GUARDANDO...' : 'MARCAR ATENDIDA Y COBRAR'}
              </button>
            )}

            {pago && !cerrada && !esFutura && (
              <button className="boton boton-rosa" onClick={marcarAtendida} disabled={guardando}>
                {guardando ? 'GUARDANDO...' : 'MARCAR ATENDIDA'}
              </button>
            )}
          </div>
        </div>
      </div>
    </>
  )
}

function ComprobanteRegistrado({ pago }) {
  return (
    <>
      <div className="resumen-reserva">
        {pago.items.map((item, indice) => (
          <Linea
            key={indice}
            clave={`${item.descripcion}${item.cantidad > 1 ? ` × ${item.cantidad}` : ''}`}
            valor={soles(item.cantidad * item.precio)}
          />
        ))}
      </div>
      <div className="tabla-total">
        <span>TOTAL PAGADO</span>
        <span>{soles(pago.total)}</span>
      </div>
      <div className="nota-tabla" style={{ marginTop: 8 }}>
        {pago.metodoPago} · {pago.fecha}
      </div>
    </>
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
