// Calendario mensual con solo los días laborables habilitados (lunes a sábado).

import { useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { esFechaHabil } from '../services/api.js'
import { aIso, nombreMes } from '../utilidades/formato.js'

const DIAS_SEMANA = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']

export default function Calendario({ fechaElegida, minimo, onElegir }) {
  const inicial = fechaElegida ? new Date(`${fechaElegida}T12:00:00`) : new Date()
  const [mesVisible, setMesVisible] = useState(new Date(inicial.getFullYear(), inicial.getMonth(), 1))

  const anio = mesVisible.getFullYear()
  const mes = mesVisible.getMonth()
  const diasDelMes = new Date(anio, mes + 1, 0).getDate()

  // Lunes como primer día de la semana.
  const desplazamiento = (new Date(anio, mes, 1).getDay() + 6) % 7

  const mesMinimo = minimo ? new Date(`${minimo}T12:00:00`) : null
  const hayMesAnterior =
    !mesMinimo || anio > mesMinimo.getFullYear() || (anio === mesMinimo.getFullYear() && mes > mesMinimo.getMonth())

  const moverMes = (delta) => setMesVisible(new Date(anio, mes + delta, 1))

  return (
    <div className="calendario">
      <div className="cabecera">
        <button className="flecha-mes" onClick={() => moverMes(-1)} disabled={!hayMesAnterior} aria-label="Mes anterior">
          <ChevronLeft size={18} />
        </button>
        <span className="mes">{nombreMes(mesVisible)}</span>
        <button className="flecha-mes" onClick={() => moverMes(1)} aria-label="Mes siguiente">
          <ChevronRight size={18} />
        </button>
      </div>

      <div className="dias-semana">
        {DIAS_SEMANA.map((dia) => (
          <span key={dia}>{dia}</span>
        ))}
      </div>

      <div className="dias">
        {Array.from({ length: desplazamiento }).map((_, indice) => (
          <span key={`vacio-${indice}`} />
        ))}

        {Array.from({ length: diasDelMes }).map((_, indice) => {
          const numeroDia = indice + 1
          const iso = aIso(new Date(anio, mes, numeroDia))
          const habilitado = esFechaHabil(iso) && (!minimo || iso >= minimo)

          return (
            <button
              key={iso}
              className={`dia ${fechaElegida === iso ? 'seleccionado' : ''}`}
              disabled={!habilitado}
              onClick={() => onElegir(iso)}
            >
              {numeroDia}
            </button>
          )
        })}
      </div>
    </div>
  )
}
