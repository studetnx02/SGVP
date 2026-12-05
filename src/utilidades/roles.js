// Qué puede ver cada rol del personal. El menú y las rutas leen de aquí; la
// API aplica las mismas reglas por su cuenta (el front solo evita mostrar
// pantallas que el servidor rechazaría).
// El groomer no entra al sistema: recepción registra su trabajo.

export const TODOS = ['administrador', 'recepcionista', 'veterinario']
export const RECEPCION = ['administrador', 'recepcionista']
export const VETERINARIO = ['veterinario']
export const ADMINISTRACION = ['administrador']

export const esRecepcion = (rol) => RECEPCION.includes(rol)
