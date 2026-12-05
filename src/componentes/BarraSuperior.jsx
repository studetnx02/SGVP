// Barra azul superior: logo sobre placa blanca, marca y datos de la sesión.

import logo from '../assets/logo.jpeg'
import { useSesion } from '../contexto/SesionContexto.jsx'

export default function BarraSuperior({ onAlternarMenu }) {
  const { usuario, salir } = useSesion()

  return (
    <header className="barra-superior">
      {onAlternarMenu && (
        <button className="boton-menu" onClick={onAlternarMenu} aria-label="Abrir menú">
          ☰
        </button>
      )}

      <div className="placa-logo">
        <img src={logo} alt="Logo Veterinaria Paraíso" />
      </div>

      <div>
        <div className="titulo-marca">VETERINARIA PARAÍSO</div>
        <div className="subtitulo-marca">Sistema de citas y atención</div>
      </div>

      {usuario && (
        <div className="usuario-sesion">
          <div>
            <div className="usuario-nombre">{usuario.nombre}</div>
            <div className="usuario-rol">{usuario.rol}</div>
          </div>
          <button className="boton boton-claro" onClick={salir}>
            Salir
          </button>
        </div>
      )}
    </header>
  )
}
