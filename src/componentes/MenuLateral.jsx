// Menú lateral de las pantallas internas: cada rol ve solo sus opciones.

import { NavLink } from 'react-router-dom'
import { useSesion } from '../contexto/SesionContexto.jsx'
import { ADMINISTRACION, RECEPCION, TODOS } from '../utilidades/roles.js'

const opciones = [
  { texto: 'Agenda del día', ruta: '/agenda', icono: '📅', roles: TODOS },
  { texto: 'Citas', ruta: '/citas', icono: '🗓️', roles: RECEPCION },
  { texto: 'Clientes', ruta: '/clientes', icono: '👤', roles: RECEPCION },
  { texto: 'Mascotas', ruta: '/mascotas', icono: '🐾', roles: TODOS },
  { texto: 'Historiales', ruta: '/historiales', icono: '📋', roles: TODOS },
  { texto: 'Pagos', ruta: '/pagos', icono: '💵', roles: RECEPCION },
  { texto: 'Reportes', ruta: '/reportes', icono: '📊', roles: ADMINISTRACION },
  { texto: 'Servicios y precios', ruta: '/servicios', icono: '🏷️', roles: ADMINISTRACION }
]

export default function MenuLateral({ abierto, onNavegar }) {
  const { usuario } = useSesion()
  const visibles = opciones.filter((opcion) => opcion.roles.includes(usuario?.rol))

  return (
    <nav className={`menu-lateral ${abierto ? 'abierto' : ''}`}>
      <div className="grupo-titulo">Menú</div>
      {visibles.map((opcion) => (
        <NavLink
          key={opcion.ruta}
          to={opcion.ruta}
          onClick={onNavegar}
          className={({ isActive }) => (isActive ? 'activo' : '')}
        >
          <span className="icono">{opcion.icono}</span>
          {opcion.texto}
        </NavLink>
      ))}
    </nav>
  )
}
