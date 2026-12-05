// Rutas del SGVP.

import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import LayoutInterno from './componentes/LayoutInterno.jsx'
import SoloRoles from './componentes/SoloRoles.jsx'
import { ProveedorSesion } from './contexto/SesionContexto.jsx'

import Agenda from './paginas/Agenda.jsx'
import Citas from './paginas/Citas.jsx'
import CierreCita from './paginas/CierreCita.jsx'
import Clientes from './paginas/Clientes.jsx'
import FichaMascota from './paginas/FichaMascota.jsx'
import Historiales from './paginas/Historiales.jsx'
import ListaMascotas from './paginas/ListaMascotas.jsx'
import Login from './paginas/Login.jsx'
import NuevaAtencion from './paginas/NuevaAtencion.jsx'
import Pagos from './paginas/Pagos.jsx'
import Reportes from './paginas/Reportes.jsx'
import ReservarCita from './paginas/ReservarCita.jsx'
import Servicios from './paginas/Servicios.jsx'
import { ADMINISTRACION, RECEPCION, VETERINARIO } from './utilidades/roles.js'

export default function App() {
  return (
    <ProveedorSesion>
      <BrowserRouter>
        <Routes>
          {/* Públicas */}
          <Route path="/reservar" element={<ReservarCita />} />
          <Route path="/login" element={<Login />} />

          {/* Internas: el layout redirige al login si no hay sesión y cada grupo filtra por rol */}
          <Route element={<LayoutInterno />}>
            <Route path="/agenda" element={<Agenda />} />
            <Route path="/mascotas" element={<ListaMascotas />} />
            <Route path="/mascotas/:id" element={<FichaMascota />} />
            <Route path="/historiales" element={<Historiales />} />

            <Route element={<SoloRoles roles={VETERINARIO} />}>
              <Route path="/atenciones/nueva" element={<NuevaAtencion />} />
            </Route>

            <Route element={<SoloRoles roles={RECEPCION} />}>
              <Route path="/citas" element={<Citas />} />
              <Route path="/citas/:id/cierre" element={<CierreCita />} />
              <Route path="/clientes" element={<Clientes />} />
              <Route path="/pagos" element={<Pagos />} />
            </Route>

            <Route element={<SoloRoles roles={ADMINISTRACION} />}>
              <Route path="/reportes" element={<Reportes />} />
              <Route path="/servicios" element={<Servicios />} />
            </Route>
          </Route>

          <Route path="/" element={<Navigate to="/login" replace />} />
          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      </BrowserRouter>
    </ProveedorSesion>
  )
}
