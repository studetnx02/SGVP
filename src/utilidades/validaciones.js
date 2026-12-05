// Validaciones de formulario del front. Son las mismas reglas que aplica la API
// (server/src/utils/validaciones.js): aquí solo avisan antes de enviar.

export const REGEX_CELULAR = /^9\d{8}$/
export const REGEX_CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
// "3 años", "6 meses", "1 mes", "2" (se entiende años)
export const REGEX_EDAD = /^\d+([.,]\d+)?\s*(años?|anios?|meses|mes)?$/i

export const celularValido = (valor) => REGEX_CELULAR.test(String(valor || '').replace(/\s+/g, ''))
export const correoValido = (valor) => REGEX_CORREO.test(String(valor || '').trim())

export const MENSAJE_CELULAR = 'El celular debe tener 9 dígitos y empezar con 9.'
export const MENSAJE_CORREO = 'El correo no tiene un formato válido (ej. nombre@correo.com).'
