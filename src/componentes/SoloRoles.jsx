// Protege un grupo de rutas internas: si el rol no tiene acceso, vuelve a la agenda.

import { Navigate, Outlet } from 'react-router-dom'
import { useSesion } from '../contexto/SesionContexto.jsx'

export default function SoloRoles({ roles }) {
  const { usuario } = useSesion()
  if (!roles.includes(usuario?.rol)) return <Navigate to="/agenda" replace />
  return <Outlet />
}
