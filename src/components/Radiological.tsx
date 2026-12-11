import { useState } from 'react'
import { Circle, CircleMarker, MapContainer, TileLayer, Tooltip } from 'react-leaflet'

type Point = [number, number]
type Milestone = { date: string; detail: string; radiusKm?: number; shelterKm?: number; places?: string[] }
type Scenario = {
  name: string
  region: string
  center: Point
  towns: { name: string; point: Point }[]
  events: Milestone[]
  sources: { label: string; url: string }[]
}

const scenarios: Scenario[] = [
  {
    name: 'Chernóbil · 1986', region: 'Prípiat y Chernóbil, Ucrania (entonces URSS)', center: [51.389, 30.099],
    towns: [{ name: 'Prípiat', point: [51.406, 30.057] }, { name: 'Chernóbil', point: [51.276, 30.221] }],
    events: [
      { date: '26 abr 1986', detail: 'Accidente en el reactor 4 de la central.' },
      { date: '27 abr 1986', detail: 'Se evacúa Prípiat.', places: ['Prípiat'] },
      { date: '2–7 may 1986', detail: 'Se extienden las evacuaciones a asentamientos de las zonas de 10 y 30 km.', radiusKm: 30 },
    ],
    sources: [
      { label: 'Cronología del OIEA', url: 'https://www-pub.iaea.org/MTCD/Publications/PDF/Pub884e_web.pdf#page=10' },
      { label: 'Evacuaciones · OCDE-AEN', url: 'https://www.oecd-nea.org/upload/docs/application/pdf/2021-05/7506_ltmnpp_for_dg_approval.pdf#page=42' },
      { label: 'Mapa histórico de deposición de Cs-137 · UNSCEAR', url: 'https://www.unscear.org/unscear/uploads/documents/publications/UNSCEAR_2000_Annex-J.pdf#page=13' },
    ],
  },
  {
    name: 'Fukushima Daiichi · 2011', region: 'Ōkuma, Futaba y Namie, Japón', center: [37.421, 141.033],
    towns: [{ name: 'Ōkuma', point: [37.405, 140.984] }, { name: 'Futaba', point: [37.45, 141.012] }, { name: 'Namie', point: [37.494, 140.993] }],
    events: [
      { date: '11 mar 2011', detail: 'El terremoto y el tsunami dan inicio a la emergencia en Fukushima Daiichi.' },
      { date: '11 mar 2011 · por la noche', detail: 'Se ordena evacuar dentro de 3 km y refugiarse dentro de 10 km.', radiusKm: 3, shelterKm: 10 },
      { date: '12 mar 2011', detail: 'La orden de evacuación se amplía hasta 20 km.', radiusKm: 20 },
      { date: '11 abr 2011', detail: 'Se definen zonas adicionales de evacuación planificada fuera de 20 km.', radiusKm: 20 },
    ],
    sources: [
      { label: 'Cronología · NRC', url: 'https://www.govinfo.gov/content/pkg/GOVPUB-Y3_N88-PURL-gpo15766/pdf/GOVPUB-Y3_N88-PURL-gpo15766.pdf#page=26' },
      { label: 'Datos de evacuación y exposición · UNSCEAR', url: 'https://www.unscear.org/docs/publications/2020/UNSCEAR_2020_21_Report_Vol.II.pdf' },
    ],
  },
  {
    name: 'Laguna Verde', region: 'Costa de Alto Lucero, Veracruz', center: [19.722, -96.410],
    towns: [{ name: 'Palma Sola', point: [19.766, -96.424] }, { name: 'Villa Rica', point: [19.669, -96.390] }],
    events: [],
    sources: [{ label: 'Plan de Emergencia Radiológica Externo · Veracruz', url: 'https://www.ssaver.gob.mx/proteccioncontrariesgossanitarios/pere/' }],
  },
]

const horizon = 72
const number = new Intl.NumberFormat('es-MX')

export default function Radiological() {
  const [selected, setSelected] = useState(0)
  const [step, setStep] = useState(0)
  const [exercise, setExercise] = useState(false)
  const [population, setPopulation] = useState(5000)
  const [delay, setDelay] = useState(8)
  const [vehicles, setVehicles] = useState(10)
  const [hour, setHour] = useState(24)
  const scenario = scenarios[selected]
  const event = !exercise ? scenario.events[step] : undefined

  const plans = [
    { name: 'Plan de referencia', start: 8, fleet: 10 },
    { name: 'Tu plan', start: delay, fleet: vehicles },
    { name: 'Alerta anticipada', start: Math.max(0, delay - 4), fleet: vehicles },
    { name: 'Transporte reforzado', start: delay, fleet: vehicles + 5 },
  ].map((plan) => {
    const departures = Math.max(0, Math.floor((hour - plan.start) / 2))
    return {
      ...plan,
      pending: Math.max(0, population - departures * plan.fleet * 40),
      finish: plan.start + 2 * Math.ceil(population / (plan.fleet * 40)),
    }
  })

  return (
    <main className="radiological">
      <aside className="panel">
        <section>
          <h2>Emergencias radiológicas</h2>
          <label>Escenario
            <select value={selected} onChange={(e) => {
              const next = Number(e.target.value)
              setSelected(next)
              setStep(0)
              setExercise(scenarios[next].events.length === 0)
            }}>
              {scenarios.map((item, index) => <option key={item.name} value={index}>{item.name}</option>)}
            </select>
          </label>
          {scenario.events.length > 0 && (
            <button className="primary" onClick={() => setExercise(!exercise)}>
              {exercise ? 'Volver a la cronología' : 'Probar otro plan de evacuación'}
            </button>
          )}
        </section>
        {exercise && (
          <section>
            <h3>Parámetros del ejercicio</h3>
            <label>Población simulada <b>{number.format(population)}</b>
              <input type="range" min={500} max={50000} step={500} value={population} onChange={(e) => setPopulation(+e.target.value)} />
            </label>
            <label>Demora de activación <b>{delay} h</b>
              <input type="range" min={0} max={48} value={delay} onChange={(e) => setDelay(+e.target.value)} />
            </label>
            <label>Vehículos disponibles <b>{vehicles}</b>
              <input type="range" min={1} max={100} value={vehicles} onChange={(e) => setVehicles(+e.target.value)} />
            </label>
          </section>
        )}
        <section>
          <h3>Fuentes</h3>
          <ul>{scenario.sources.map((source) => <li key={source.url}><a href={source.url} target="_blank" rel="noreferrer">{source.label}</a></li>)}</ul>
        </section>
      </aside>

      <section className="center">
        <div className="panel radiological-map">
          <h2>{scenario.name}</h2>
          <p>{scenario.region}</p>
          <MapContainer key={scenario.name} center={scenario.center} zoom={selected === 0 ? 9 : 10} className="map" scrollWheelZoom={false}>
            <TileLayer url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" className="dark-tiles"
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' />
            {event?.shelterKm && <Circle center={scenario.center} radius={event.shelterKm * 1000} pathOptions={{ color: '#fbbf24', fillOpacity: 0.06, dashArray: '6 5' }} />}
            {event?.radiusKm && <Circle center={scenario.center} radius={event.radiusKm * 1000} pathOptions={{ color: '#38bdf8', fillOpacity: 0.12 }} />}
            <CircleMarker center={scenario.center} radius={9} pathOptions={{ color: '#fbbf24', fillOpacity: 0.9 }}>
              <Tooltip permanent direction="top">Central nuclear</Tooltip>
            </CircleMarker>
            {scenario.towns.map((town) => (
              <CircleMarker key={town.name} center={town.point} radius={5} pathOptions={{ color: event?.places?.includes(town.name) ? '#38bdf8' : '#cbd5e1', fillOpacity: 1 }}>
                <Tooltip permanent direction="bottom">{town.name}</Tooltip>
              </CircleMarker>
            ))}
          </MapContainer>
          <p className="hint">{exercise ? 'Las localidades son referencias geográficas. La población del ejercicio es un total ficticio.' : 'En azul se muestra el radio histórico de evacuación y en amarillo discontinuo el de refugio. Consulta las fuentes para ver las zonas irregulares y las mediciones de contaminación.'}</p>
        </div>

        <div className="panel radiological-results">
          {exercise ? (
            <>
              <h3>Ejercicio hipotético de evacuación</h3>
              <p>Se suponen 40 plazas por vehículo y un primer traslado completo dos horas después de la activación, seguido de un traslado cada dos horas. Las rutas y la exposición radiológica quedan fuera del modelo.</p>
              <label>Hora de consulta <b>{hour} h</b>
                <input type="range" min={0} max={horizon} value={hour} onChange={(e) => setHour(+e.target.value)} />
              </label>
              <div className="radiological-table">
                <table>
                  <thead><tr><th>Plan</th><th>Activación</th><th>Vehículos</th><th>Personas pendientes</th><th>Fin estimado</th></tr></thead>
                  <tbody>{plans.map((plan) => (
                    <tr key={plan.name}><th scope="row">{plan.name}</th><td>{plan.start} h</td><td>{plan.fleet}</td><td>{number.format(plan.pending)}</td><td>{plan.finish > horizon ? '>72 h' : `${plan.finish} h`}</td></tr>
                  ))}</tbody>
                </table>
              </div>
            </>
          ) : (
            <>
              <h3>Cronología histórica</h3>
              <ol className="radiological-events">{scenario.events.map((milestone, index) => (
                <li key={milestone.date}><button className="ghost" aria-pressed={step === index} onClick={() => setStep(index)}>
                  <strong>{milestone.date}</strong><span>{milestone.detail}</span>
                </button></li>
              ))}</ol>
            </>
          )}
        </div>
      </section>
    </main>
  )
}
