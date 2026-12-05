// Sesión del personal guardada en memoria (contexto de React).
// Al recargar la página la sesión se pierde: es intencional para la demo del curso.

import { createContext, useContext, useMemo, useState } from 'react'
import { establecerToken, iniciarSesion as iniciarSesionApi } from '../services/api.js'

const SesionContexto = createContext(null)

export function ProveedorSesion({ children }) {
  const [usuario, setUsuario] = useState(null)
  const [token, setToken] = useState(null)

  const valor = useMemo(
    () => ({
      usuario,
      token,
      haySesion: usuario !== null,
      async entrar(correo, clave) {
        const { token: nuevoToken, ...datos } = await iniciarSesionApi(correo, clave)
        establecerToken(nuevoToken)
        setToken(nuevoToken)
        setUsuario(datos)
        return datos
      },
      salir() {
        establecerToken(null)
        setToken(null)
        setUsuario(null)
      }
    }),
    [usuario, token]
  )

  return <SesionContexto.Provider value={valor}>{children}</SesionContexto.Provider>
}

export function useSesion() {
  const contexto = useContext(SesionContexto)
  if (!contexto) throw new Error('useSesion debe usarse dentro de ProveedorSesion.')
  return contexto
}
