// Capa de acceso a datos del SGVP.
//
// Todas las pantallas leen y escriben SOLO a través de estas funciones.
// Antes resolvían contra un mock en memoria; ahora llaman a la API real
// (Express + PostgreSQL) por fetch. Ninguna pantalla necesitó cambiar:
// esta capa se encarga de traducir nombres y formatos entre lo que
// entiende el front y lo que entiende la base de datos.

const URL_BASE = import.meta.env.VITE_API_URL || 'http://localhost:4000'

// ---------------------------------------------------------------- Token en memoria

// El token JWT vive solo en memoria (lo administra SesionContexto). Al
// recargar la página se pierde, igual que la sesión: es intencional.
let token = null

export function establecerToken(nuevoToken) {
  token = nuevoToken
}

// ---------------------------------------------------------------- Cliente HTTP

async function peticion(ruta, opciones = {}) {
  const cabeceras = { 'Content-Type': 'application/json', ...opciones.headers }
  if (token) cabeceras.Authorization = `Bearer ${token}`

  let respuesta
  try {
    respuesta = await fetch(`${URL_BASE}${ruta}`, { ...opciones, headers: cabeceras })
  } catch {
    throw new Error('No se pudo conectar con el servidor. Verifica tu conexión.')
  }

  const texto = await respuesta.text()
  const datos = texto ? JSON.parse(texto) : null

  if (!respuesta.ok) {
    const error = new Error(datos?.mensaje || 'Ocurrió un error inesperado.')
    error.status = respuesta.status
    throw error
  }
  return datos
}

const obtener = (ruta) => peticion(ruta)
const enviar = (ruta, metodo, cuerpo) => peticion(ruta, { method: metodo, body: JSON.stringify(cuerpo) })

// ---------------------------------------------------------------- Traducciones UI <-> base de datos
//
// La base de datos guarda los estados y métodos de pago en mayúsculas
// (restricciones CHECK). Las pantallas ya estaban escritas contra los
// textos en español que traía el mock, así que se traducen acá para no
// tocar ni una pantalla.

const ESTADO_DB_A_UI = {
  PENDIENTE: 'Pendiente',
  CONFIRMADA: 'Confirmada',
  EN_ATENCION: 'En atención',
  ATENDIDA: 'Atendida',
  CANCELADA: 'Cancelada',
}
const ESTADO_UI_A_DB = Object.fromEntries(Object.entries(ESTADO_DB_A_UI).map(([db, ui]) => [ui, db]))

const METODO_DB_A_UI = { EFECTIVO: 'Efectivo', YAPE_PLIN: 'Yape/Plin', TARJETA: 'Tarjeta' }
const METODO_UI_A_DB = Object.fromEntries(Object.entries(METODO_DB_A_UI).map(([db, ui]) => [ui, db]))

const ROL_A_TEXTO = {
  ADMINISTRADOR: 'administrador',
  RECEPCIONISTA: 'recepcionista',
  VETERINARIO: 'veterinario',
  GROOMER: 'groomer',
}

const traducirCita = (cita) => ({
  ...cita,
  estado: ESTADO_DB_A_UI[cita.estado] || cita.estado,
  veterinario: cita.veterinario || 'Por asignar',
})

export const FECHA_HOY = (() => {
  const d = new Date()
  const mes = String(d.getMonth() + 1).padStart(2, '0')
  const dia = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${mes}-${dia}`
})()

export const METODOS_PAGO = ['Efectivo', 'Yape/Plin', 'Tarjeta']
export const ESTADOS_CITA = ['Pendiente', 'Confirmada', 'En atención', 'Atendida', 'Cancelada']

// La disponibilidad de horarios se consulta al servidor; solo el cierre de
// los domingos se resuelve localmente porque el calendario público la usa
// de forma síncrona en cada celda del mes (no puede esperar un fetch por día).
export function esFechaHabil(fechaIso) {
  const dia = new Date(`${fechaIso}T12:00:00`).getDay()
  return dia !== 0
}

// ---------------------------------------------------------------- Sesión

export async function iniciarSesion(correo, clave) {
  const { token: nuevoToken, usuario } = await enviar('/api/auth/login', 'POST', { correo, clave })
  establecerToken(nuevoToken)
  return {
    id: usuario.id,
    nombre: usuario.nombre,
    correo: usuario.correo,
    rol: ROL_A_TEXTO[usuario.rol] || usuario.rol.toLowerCase(),
    veterinarioId: usuario.veterinarioId,
    token: nuevoToken,
  }
}

// ---------------------------------------------------------------- Catálogos

export async function listarVeterinarios() {
  const personal = await obtener('/api/usuarios/personal')
  return personal.map((p) => ({ id: p.id, nombre: p.nombre }))
}

// Solo servicios activos (reserva web, agenda, cobro).
export async function listarServicios() {
  return obtener('/api/servicios')
}

// Pantalla de servicios del administrador: incluye los desactivados.
export async function listarServiciosAdmin() {
  return obtener('/api/servicios?todos=1')
}

export async function crearServicio(datos) {
  return enviar('/api/servicios', 'POST', datos)
}

export async function actualizarServicio(id, datos) {
  return enviar(`/api/servicios/${id}`, 'PUT', datos)
}

// No se borra: se desactiva y deja de ofrecerse, pero conserva su historial.
export async function desactivarServicio(id) {
  return peticion(`/api/servicios/${id}`, { method: 'DELETE' })
}

// No existe un catálogo de "productos" en la base de datos (solo el de
// servicios). Se reutiliza el de servicios para el autocompletado de la
// pantalla de Nueva Atención.
export async function listarProductos() {
  const servicios = await obtener('/api/servicios')
  return servicios.map((s) => ({ id: s.id, nombre: s.nombre, precio: s.precio }))
}

// ---------------------------------------------------------------- Clientes

// La búsqueda (nombre o celular) la hace el servidor.
export async function listarClientes(busqueda = '') {
  const query = busqueda ? `?buscar=${encodeURIComponent(busqueda)}` : ''
  return obtener(`/api/clientes${query}`)
}

export async function crearCliente(datos) {
  return enviar('/api/clientes', 'POST', datos)
}

export async function actualizarCliente(id, datos) {
  return enviar(`/api/clientes/${id}`, 'PUT', datos)
}

// ---------------------------------------------------------------- Mascotas

export async function listarMascotas(busqueda = '') {
  const query = busqueda ? `?buscar=${encodeURIComponent(busqueda)}` : ''
  return obtener(`/api/mascotas${query}`)
}

// `edad` ("3 años") solo se envía al crear o si se cambió: si no, la API conserva
// la fecha de nacimiento registrada.
export async function crearMascota(datos) {
  return enviar('/api/mascotas', 'POST', datos)
}

export async function actualizarMascota(id, datos) {
  return enviar(`/api/mascotas/${id}`, 'PUT', datos)
}

export async function obtenerMascota(id) {
  try {
    return await obtener(`/api/mascotas/${id}`)
  } catch (error) {
    if (error.status === 404) return null
    throw error
  }
}

// ---------------------------------------------------------------- Citas

// Por día (`fecha`) o por periodo (`desde`/`hasta`); el estado y el profesional
// también los filtra la API en SQL.
export async function listarCitas({ fecha, desde, hasta, estado, veterinarioId } = {}) {
  const parametros = new URLSearchParams()
  if (fecha) parametros.set('fecha', fecha)
  if (desde && hasta) {
    parametros.set('desde', desde)
    parametros.set('hasta', hasta)
  }
  if (estado) parametros.set('estado', ESTADO_UI_A_DB[estado] || estado)
  if (veterinarioId) parametros.set('veterinario', veterinarioId)
  const citas = await obtener(`/api/citas?${parametros.toString()}`)
  return citas.map(traducirCita)
}

export async function obtenerResumenDia(fecha) {
  return obtener(`/api/citas/resumen?fecha=${fecha}`)
}

// El servicio es opcional: si se indica, el servidor calcula las franjas con
// su duración real (un baño de 60 min ocupa el doble que una vacunación) y
// con los profesionales que lo atienden. Cada franja trae { hora, libre, cupos }.
// Con profesional, la disponibilidad es solo la de su agenda.
export async function listarHorariosLibres(fecha, servicioId, profesionalId) {
  if (!fecha) return []
  const parametros = new URLSearchParams({ fecha })
  if (servicioId) parametros.set('servicio', servicioId)
  if (profesionalId) parametros.set('profesional', profesionalId)
  return obtener(`/api/disponibilidad?${parametros.toString()}`)
}

// Profesionales activos que atienden un servicio (pública, para la reserva web).
export async function listarProfesionalesDelServicio(servicioId) {
  const parametros = servicioId ? `?servicio=${servicioId}` : ''
  return obtener(`/api/disponibilidad/profesionales${parametros}`)
}

// Reserva pública del cliente: crea cliente y mascota si aún no existen.
// `veterinarioId` es opcional: sin él, el servidor asigna al profesional libre.
export async function registrarReserva(datos) {
  const cita = await enviar('/api/citas', 'POST', datos)
  return traducirCita(cita)
}

// Cita registrada desde el mostrador (modal de la agenda).
export async function registrarCitaMostrador(datos) {
  const cuerpo = {
    mascotaId: Number(datos.mascotaId),
    servicioId: Number(datos.servicioId),
    veterinarioId: datos.veterinarioId ? Number(datos.veterinarioId) : null,
    fecha: datos.fecha,
    hora: datos.hora,
    estado: ESTADO_UI_A_DB[datos.estado] || 'CONFIRMADA',
  }
  const cita = await enviar('/api/citas/mostrador', 'POST', cuerpo)
  return traducirCita(cita)
}

// Reprogramar: el servidor valida el nuevo horario contra el grupo, mantiene al
// profesional si sigue libre y, si no, asigna a otro libre.
export async function reprogramarCita(id, fecha, hora) {
  const cita = await enviar(`/api/citas/${id}`, 'PUT', { fecha, hora })
  return traducirCita(cita)
}

export async function cambiarEstadoCita(id, estado) {
  const cita = await enviar(`/api/citas/${id}`, 'PUT', { estado: ESTADO_UI_A_DB[estado] || estado })
  return traducirCita(cita)
}

// ---------------------------------------------------------------- Atenciones

export async function listarAtencionesDeMascota(mascotaId) {
  const historial = await obtener(`/api/mascotas/${mascotaId}/historial`)
  return historial.atenciones
}

// Historial general (todas las mascotas), para la pantalla de Historiales.
export async function listarAtenciones({ desde, hasta }) {
  return obtener(`/api/atenciones?desde=${desde}&hasta=${hasta}`)
}

export async function listarVacunasDeMascota(mascotaId) {
  const historial = await obtener(`/api/mascotas/${mascotaId}/historial`)
  return historial.vacunas
}

// Todo lo de una cita para registrarla o cerrarla: { cita, mascota, atencion, cobro }.
// `cobro` solo llega para recepción y administración.
export async function obtenerAtencionDeCita(citaId) {
  const datos = await obtener(`/api/citas/${citaId}/atencion`)
  const pago = datos.cobro?.pago
  return {
    ...datos,
    cita: traducirCita(datos.cita),
    cobro: datos.cobro && {
      ...datos.cobro,
      pago: pago && { ...pago, metodoPago: METODO_DB_A_UI[pago.metodoPago] || pago.metodoPago },
    },
  }
}

// El veterinario registra lo clínico de su cita (no marca atendida ni cobra).
export async function registrarAtencionClinica(citaId, datos) {
  return enviar(`/api/citas/${citaId}/atencion`, 'POST', datos)
}

// Recepción cobra la cita. `marcarAtendida: false` = baño cobrado por adelantado.
export async function cobrarCita(citaId, datos) {
  return enviar(`/api/citas/${citaId}/cobro`, 'POST', {
    ...datos,
    metodoPago: METODO_UI_A_DB[datos.metodoPago] || datos.metodoPago,
  })
}

// Recepción marca atendido un baño que ya se cobró por adelantado.
export async function marcarCitaAtendida(citaId, observaciones) {
  return enviar(`/api/citas/${citaId}/atendida`, 'POST', { observaciones })
}

// ---------------------------------------------------------------- Pagos y reportes

// Recordatorios: citas confirmadas de mañana y vacunas que vencen en 7 días.
export async function listarRecordatoriosPendientes() {
  return obtener('/api/recordatorios/pendientes')
}

// Envía los recordatorios pendientes y devuelve { enviados, fallidos, detalle }.
export async function enviarRecordatorios() {
  return enviar('/api/recordatorios/enviar', 'POST', {})
}

// Citas listas para cobrar hasta una fecha (veterinario ya registró o es un baño).
export async function listarPendientesDeCobro(hasta) {
  const pendientes = await obtener(`/api/pagos/pendientes?hasta=${hasta}`)
  return pendientes.map((p) => ({ ...p, estado: ESTADO_DB_A_UI[p.estado] || p.estado }))
}

export async function listarPagos({ desde, hasta }) {
  const pagos = await obtener(`/api/pagos?desde=${desde}&hasta=${hasta}`)
  return pagos.map((p) => ({ ...p, metodoPago: METODO_DB_A_UI[p.metodoPago] || p.metodoPago }))
}

// Sin fechas: todo el historial. Con desde/hasta: solo ese periodo.
export async function obtenerReportes({ desde, hasta } = {}) {
  const parametros = desde && hasta ? `?desde=${desde}&hasta=${hasta}` : ''
  const datos = await obtener(`/api/reportes/resumen${parametros}`)
  return {
    ...datos,
    porMetodoPago: datos.porMetodoPago.map((m) => ({
      ...m,
      nombre: METODO_DB_A_UI[m.nombre] || m.nombre,
    })),
  }
}
