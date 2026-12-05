// Estructura de las pantallas internas: barra superior + menú lateral + contenido.
// Si no hay sesión, redirige al login.

import { useState } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router-dom'
import BarraSuperior from './BarraSuperior.jsx'
import MenuLateral from './MenuLateral.jsx'
import { useSesion } from '../contexto/SesionContexto.jsx'

export default function LayoutInterno() {
  const { haySesion } = useSesion()
  const ubicacion = useLocation()
  const [menuAbierto, setMenuAbierto] = useState(false)

  if (!haySesion) {
    return <Navigate to="/login" replace state={{ desde: ubicacion.pathname }} />
  }

  return (
    <>
      <BarraSuperior onAlternarMenu={() => setMenuAbierto((valor) => !valor)} />
      <div className="contenedor-interno">
        <MenuLateral abierto={menuAbierto} onNavegar={() => setMenuAbierto(false)} />
        <main className="contenido">
          <Outlet />
        </main>
      </div>
    </>
  )
}
