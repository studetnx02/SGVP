// Pantalla 1 – Inicio de sesión del personal (/login).

import { useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import logo from '../assets/logo.jpeg'
import { useSesion } from '../contexto/SesionContexto.jsx'

export default function Login() {
  const { entrar, haySesion } = useSesion()
  const navegar = useNavigate()

  const [correo, setCorreo] = useState('')
  const [clave, setClave] = useState('')
  const [error, setError] = useState('')
  const [enviando, setEnviando] = useState(false)

  if (haySesion) return <Navigate to="/agenda" replace />

  const enviar = async (evento) => {
    evento.preventDefault()
    setError('')
    setEnviando(true)
    try {
      await entrar(correo, clave)
      navegar('/agenda')
    } catch (fallo) {
      setError(fallo.message)
    } finally {
      setEnviando(false)
    }
  }

  return (
    <div className="pantalla-login">
      <div className="caja-login">
        <img className="logo" src={logo} alt="Logo Veterinaria Paraíso" />
        <h1>VETERINARIA PARAÍSO - PET SHOP</h1>
        <p className="subtitulo">Sistema de citas y atención</p>

        <form onSubmit={enviar}>
          {error && <div className="mensaje-error">{error}</div>}

          <div className="campo">
            <label htmlFor="correo">Correo</label>
            <input
              id="correo"
              type="email"
              value={correo}
              onChange={(e) => setCorreo(e.target.value)}
              placeholder="correo@veterinariaparaiso.pe"
              required
            />
          </div>

          <div className="campo">
            <label htmlFor="clave">Contraseña</label>
            <input
              id="clave"
              type="password"
              value={clave}
              onChange={(e) => setClave(e.target.value)}
              placeholder="••••••"
              required
            />
          </div>

          <button className="boton boton-rosa boton-ancho" type="submit" disabled={enviando}>
            {enviando ? 'INGRESANDO...' : 'INGRESAR'}
          </button>
        </form>

        <Link className="enlace-cliente" to="/reservar">
          ¿Eres cliente? Reserva tu cita aquí sin iniciar sesión
        </Link>
      </div>
    </div>
  )
}
