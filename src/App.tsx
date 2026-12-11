import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { Bar, BarChart, CartesianGrid, Cell as BarCell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import MapView from './components/MapView'
import Charts from './components/Charts'
import { CITIES, CRISES, DECISIONS, cityById, decisionById, decisionCost } from './engine/data'
import { HOURS, simulate } from './engine/simulate'
import { generateStrategies, type StrategyReport } from './engine/strategies'
import type { CrisisType, DecisionId, Kpis, SimParams } from './engine/types'
import { compact, hora, money, n } from './lib/format'
import { listSimulations, saveSimulation, supabase, type SavedSimulation } from './lib/supabase'

const Radiological = lazy(() => import('./components/Radiological'))

type Tab = 'resultados' | 'estrategias' | 'comparar' | 'cronologia' | 'guardadas'

const defaultParams = (): SimParams => {
  const c = CITIES[0]
  return { crisis: 'terremoto', cityId: c.id, intensity: 7, epicenter: { lat: c.lat + 0.03, lng: c.lng - 0.02 }, responseDelayH: 6, windDeg: 60, seed: 42 }
}

function Delta({ value, base, invert = false, suffix = '' }: { value: number; base: number; invert?: boolean; suffix?: string }) {
  if (base === 0 && value === 0) return null
  const diff = value - base
  if (Math.abs(diff) < 0.5) return <span className="delta neutral">=</span>
  const good = invert ? diff > 0 : diff < 0
  const pct = base !== 0 ? Math.round((diff / base) * 100) : 0
  return (
    <span className={`delta ${good ? 'good' : 'bad'}`}>
      {diff > 0 ? '▲' : '▼'} {pct !== 0 ? `${Math.abs(pct)} %` : `${compact(Math.abs(diff))}${suffix}`}
    </span>
  )
}

function KpiBar({ k, base }: { k: Kpis; base: Kpis }) {
  const items = [
    { label: 'Fallecidos', v: n(k.fallecidos), d: <Delta value={k.fallecidos} base={base.fallecidos} /> },
    { label: 'Heridos', v: compact(k.heridos), d: <Delta value={k.heridos} base={base.heridos} /> },
    { label: 'Afectados', v: compact(k.afectados), d: null },
    { label: 'Pico hospitalario', v: `${k.picoOcupacionHosp} %`, d: <Delta value={k.picoOcupacionHosp} base={base.picoOcupacionHosp} /> },
    { label: 'Coste total', v: money(k.costoTotalM), d: <Delta value={k.costoTotalM} base={base.costoTotalM} suffix=" M" /> },
    { label: 'Recuperación', v: `${k.recuperacionDias} días`, d: <Delta value={k.recuperacionDias} base={base.recuperacionDias} /> },
  ]
  const color = k.resiliencia >= 70 ? '#22c55e' : k.resiliencia >= 40 ? '#f59e0b' : '#ef4444'
  return (
    <div className="kpis">
      <div className="kpi resil" style={{ ['--c' as string]: color }}>
        <div className="ring" style={{ background: `conic-gradient(${color} ${k.resiliencia * 3.6}deg, #1e293b 0)` }}>
          <span>{k.resiliencia}</span>
        </div>
        <div>
          <div className="kpi-label">Resiliencia</div>
          <Delta value={k.resiliencia} base={base.resiliencia} invert />
        </div>
      </div>
      {items.map((i) => (
        <div className="kpi" key={i.label}>
          <div className="kpi-label">{i.label}</div>
          <div className="kpi-value">{i.v}</div>
          {i.d}
        </div>
      ))}
    </div>
  )
}

export default function App() {
  const [radiological, setRadiological] = useState(false)
  const [params, setParams] = useState<SimParams>(defaultParams)
  const [decisions, setDecisions] = useState<DecisionId[]>(['comunicacion', 'rescate'])
  const [budgetM, setBudgetM] = useState(50)
  const [hour, setHour] = useState(HOURS)
  const [playing, setPlaying] = useState(false)
  const [tab, setTab] = useState<Tab>('resultados')
  const [strategyRun, setStrategyRun] = useState<{ params: SimParams; budgetM: number; report: StrategyReport } | null>(null)
  const [thinking, setThinking] = useState(false)
  const [saved, setSaved] = useState<SavedSimulation[]>([])
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'ok' | 'error'>('idle')
  const [loadError, setLoadError] = useState<string | null>(null)

  const city = cityById(params.cityId)
  const crisis = CRISES[params.crisis]
  const result = useMemo(() => simulate(params, decisions), [params, decisions])
  const baseline = useMemo(() => simulate(params, [], {}), [params])
  const spent = decisions.reduce((a, id) => a + decisionCost(id, city), 0)
  const overBudget = spent > budgetM + 1e-9

  const report = strategyRun?.params === params && strategyRun.budgetM === budgetM ? strategyRun.report : null

  useEffect(() => {
    if (!playing) return
    const id = setInterval(() => {
      setHour((h) => {
        if (h >= HOURS) {
          setPlaying(false)
          return HOURS
        }
        return h + 1
      })
    }, 110)
    return () => clearInterval(id)
  }, [playing])

  const refreshSaved = () =>
    listSimulations()
      .then((r) => {
        setSaved(r)
        setLoadError(null)
      })
      .catch((e) => setLoadError(String(e.message ?? e)))

  useEffect(() => {
    refreshSaved()
  }, [])

  const update = (patch: Partial<SimParams>) => setParams((p) => ({ ...p, ...patch }))

  const setCity = (id: string) => {
    const c = cityById(id)
    update({ cityId: id, epicenter: { lat: c.lat + 0.03, lng: c.lng - 0.02 } })
  }

  const setCrisis = (c: CrisisType) => update({ crisis: c })

  const toggle = (id: DecisionId) => setDecisions((ds) => (ds.includes(id) ? ds.filter((x) => x !== id) : [...ds, id]))

  const runStrategies = () => {
    setThinking(true)
    setTab('estrategias')
    setTimeout(() => {
      try {
        setStrategyRun({ params, budgetM, report: generateStrategies(params, budgetM) })
      } finally {
        setThinking(false)
      }
    }, 30)
  }

  const play = () => {
    if (hour >= HOURS) setHour(0)
    setPlaying((p) => !p)
  }

  const save = async () => {
    setSaveState('saving')
    try {
      await saveSimulation({
        title: `${crisis.nombre} en ${city.name} · ${crisis.intensidadLabel(params.intensity)}`,
        crisis_type: params.crisis,
        city: city.name,
        intensity: params.intensity,
        params: { ...params, budgetM },
        decisions,
        results: { kpis: result.kpis, timeline: result.timeline.filter((p) => p.t % 6 === 0) },
      })
      setSaveState('ok')
      refreshSaved()
    } catch {
      setSaveState('error')
    }
    setTimeout(() => setSaveState('idle'), 2500)
  }

  const load = (s: SavedSimulation) => {
    const { budgetM: b, ...p } = s.params
    setParams(p)
    setDecisions(s.decisions)
    if (b !== undefined) setBudgetM(b)
    setHour(HOURS)
    setTab('resultados')
  }

  const eventsUntil = result.events.filter((e) => e.t <= hour)

  const compareRows: { nombre: string; k: Kpis; decisions: DecisionId[]; color: string }[] = [
    { nombre: 'Sin respuesta', k: baseline.kpis, decisions: [], color: '#ef4444' },
    { nombre: 'Tu plan', k: result.kpis, decisions, color: '#22d3ee' },
    ...(report?.strategies.map((s, i) => ({ nombre: s.titulo, k: s.kpis, decisions: s.decisions, color: ['#a78bfa', '#34d399', '#fbbf24'][i] })) ?? []),
  ]

  return (
    <div className="app">
      <header>
        <div className="brand">
          <div className="logo">◎</div>
          <div>
            <h1>Simulador de Crisis</h1>
            <p>Simula desastres, prueba decisiones y descubre la mejor estrategia de respuesta.</p>
          </div>
        </div>
        <div className="status">
          <span className={`dot ${supabase && !loadError ? 'on' : ''}`} /> {supabase && !loadError ? 'Supabase conectado' : 'Modo local'}
        </div>
      </header>

      <nav className="mode-switch" aria-label="Modo del simulador">
        <button className="ghost" aria-pressed={!radiological} onClick={() => setRadiological(false)}>Simulador de crisis</button>
        <button className="ghost" aria-pressed={radiological} onClick={() => setRadiological(true)}>Emergencias radiológicas</button>
      </nav>
      {radiological ? (
        <Suspense fallback={<p role="status">Cargando escenarios…</p>}><Radiological /></Suspense>
      ) : (
      <main>
        <aside className="panel">
          <section>
            <h3>1. Tipo de crisis</h3>
            <div className="crisis-grid">
              {Object.values(CRISES).map((c) => (
                <button key={c.id} className={`crisis ${params.crisis === c.id ? 'active' : ''}`} style={{ ['--c' as string]: c.color }} onClick={() => setCrisis(c.id)}>
                  <span className="ico">{c.icono}</span>
                  {c.nombre}
                </button>
              ))}
            </div>
            <p className="hint">{crisis.descripcion}</p>
          </section>

          <section>
            <h3>2. Escenario</h3>
            <label>
              Ciudad
              <select value={params.cityId} onChange={(e) => setCity(e.target.value)}>
                {CITIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}, {c.country}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Intensidad <b>{crisis.intensidadLabel(params.intensity)}</b>
              <input type="range" min={1} max={10} value={params.intensity} onChange={(e) => update({ intensity: +e.target.value })} />
            </label>
            {params.crisis === 'emergencia' && (
              <label>
                Viento hacia <b>{['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'][Math.round(params.windDeg / 45) % 8]}</b>
                <input type="range" min={0} max={359} step={15} value={params.windDeg} onChange={(e) => update({ windDeg: +e.target.value })} />
              </label>
            )}
            <label>
              Tiempo de reacción del gobierno <b>{params.responseDelayH} h</b>
              <input type="range" min={0} max={24} value={params.responseDelayH} onChange={(e) => update({ responseDelayH: +e.target.value })} />
            </label>
            <p className="hint">Haz clic en el mapa para mover el origen de la crisis.</p>
            <button className="ghost small" onClick={() => update({ seed: Math.floor(Math.random() * 1e9) })}>
              🎲 Variar escenario
            </button>
          </section>

          <section>
            <h3>3. Tus decisiones</h3>
            <label>
              Presupuesto de emergencia <b>{budgetM} M USD</b>
              <input type="range" min={10} max={120} step={5} value={budgetM} onChange={(e) => setBudgetM(+e.target.value)} />
            </label>
            <div className={`budget ${overBudget ? 'over' : ''}`}>
              <div className="budget-fill" style={{ width: `${Math.min(100, (spent / budgetM) * 100)}%` }} />
              <span>
                Gastado {spent.toFixed(1)} de {budgetM} M USD {overBudget && '· ¡fuera de presupuesto!'}
              </span>
            </div>
            <div className="decisions">
              {DECISIONS.map((d) => (
                <label key={d.id} className={`decision ${decisions.includes(d.id) ? 'on' : ''}`} title={d.detalle(params.crisis)}>
                  <input type="checkbox" checked={decisions.includes(d.id)} onChange={() => toggle(d.id)} />
                  <span className="ico">{d.icono}</span>
                  <span className="dname">
                    {d.nombre(params.crisis)}
                    <small>{d.detalle(params.crisis)}</small>
                  </span>
                  <span className="cost">{decisionCost(d.id, city)} M</span>
                </label>
              ))}
            </div>
            <button className="primary" onClick={runStrategies} disabled={thinking}>
              {thinking ? 'Analizando…' : '✨ Generar estrategias óptimas'}
            </button>
          </section>
        </aside>

        <section className="center">
          <KpiBar k={result.kpis} base={baseline.kpis} />
          <div className="map-wrap">
            <MapView result={result} hour={hour} center={{ lat: city.lat, lng: city.lng }} onPick={(lat, lng) => update({ epicenter: { lat, lng } })} />
            <div className="map-overlay">
              <div className="clock">
                <span>{crisis.icono}</span> Hora {hour} de {HOURS}
              </div>
              <div className="legend">
                <span><i style={{ background: crisis.color }} /> Zona afectada</span>
                <span><i style={{ background: '#ef4444' }} /> Hospital</span>
                {result.shelters.length > 0 && <span><i style={{ background: '#22c55e' }} /> Albergue</span>}
              </div>
            </div>
          </div>
          <div className="timebar">
            <button className="play" onClick={play}>{playing ? '❚❚' : '▶'}</button>
            <input type="range" min={0} max={HOURS} value={hour} onChange={(e) => { setPlaying(false); setHour(+e.target.value) }} />
            <div className="now">
              <b>{n(result.timeline[hour].fallecidos)}</b> fallecidos · <b>{compact(result.timeline[hour].afectados)}</b> afectados ahora
              {params.crisis !== 'terremoto' && params.crisis !== 'emergencia' && <> · <b>{compact(result.timeline[hour].sinLuz)}</b> sin luz</>}
            </div>
          </div>

          <nav className="tabs">
            {(
              [
                ['resultados', 'Consecuencias'],
                ['estrategias', 'Estrategias'],
                ['comparar', 'Comparar'],
                ['cronologia', 'Cronología'],
                ['guardadas', 'Guardadas'],
              ] as [Tab, string][]
            ).map(([id, label]) => (
              <button key={id} className={tab === id ? 'active' : ''} onClick={() => setTab(id)}>
                {label}
              </button>
            ))}
          </nav>

          <div className="tab-body">
            {tab === 'resultados' && <Charts result={result} baseline={baseline} hour={hour} />}

            {tab === 'estrategias' && (
              <div>
                {!report && !thinking && (
                  <div className="empty">
                    <p>El motor de decisión evalúa todas las combinaciones de medidas que caben en tu presupuesto y propone tres estrategias.</p>
                    <button className="primary" onClick={runStrategies}>✨ Generar estrategias óptimas</button>
                  </div>
                )}
                {thinking && <div className="empty"><div className="spinner" /> Simulando todas las combinaciones…</div>}
                {report && (
                  <>
                    <p className="hint">
                      Se simularon <b>{report.evaluadas}</b> planes de respuesta distintos con {budgetM} M USD. Sin respuesta habría{' '}
                      <b>{n(report.baseline.fallecidos)}</b> fallecidos.
                    </p>
                    <div className="strategies">
                      {report.strategies.map((s) => (
                        <div className="strategy" key={s.id}>
                          <h4>{s.titulo}</h4>
                          <p className="sub">{s.subtitulo}</p>
                          <div className="sk">
                            <div><b>{n(s.kpis.fallecidos)}</b><span>fallecidos</span></div>
                            <div><b>{n(report.baseline.fallecidos - s.kpis.fallecidos)}</b><span>vidas salvadas</span></div>
                            <div><b>{s.kpis.costoRespuestaM} M</b><span>inversión</span></div>
                            <div><b>{s.kpis.resiliencia}</b><span>resiliencia</span></div>
                          </div>
                          <ul>
                            {s.razones.length === 0 && <li>Ninguna medida mejora el resultado con este presupuesto.</li>}
                            {s.razones.map((r) => (
                              <li key={r.id}>{decisionById(r.id).icono} {r.texto}</li>
                            ))}
                          </ul>
                          <button className="ghost" onClick={() => { setDecisions(s.decisions); setTab('resultados'); setHour(HOURS) }}>
                            Aplicar esta estrategia
                          </button>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </div>
            )}

            {tab === 'comparar' && (
              <div className="compare">
                <ResponsiveContainer width="100%" height={200}>
                  <BarChart data={compareRows.map((r) => ({ nombre: r.nombre, fallecidos: r.k.fallecidos, color: r.color }))} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                    <CartesianGrid stroke="#1e293b" />
                    <XAxis dataKey="nombre" stroke="#64748b" fontSize={11} />
                    <YAxis stroke="#64748b" fontSize={11} tickFormatter={compact} width={48} />
                    <Tooltip contentStyle={{ background: '#0f172a', border: '1px solid #334155', borderRadius: 8 }} formatter={(v) => n(Number(v))} />
                    <Bar dataKey="fallecidos" name="Fallecidos" radius={[6, 6, 0, 0]}>
                      {compareRows.map((r) => <BarCell key={r.nombre} fill={r.color} />)}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
                <table>
                  <thead>
                    <tr>
                      <th>Plan</th><th>Medidas</th><th>Fallecidos</th><th>Heridos</th><th>Pico hosp.</th><th>Inversión</th><th>Coste total</th><th>Recuperación</th><th>Resiliencia</th>
                    </tr>
                  </thead>
                  <tbody>
                    {compareRows.map((r) => (
                      <tr key={r.nombre}>
                        <td><i className="sw" style={{ background: r.color }} />{r.nombre}</td>
                        <td className="icons">{r.decisions.length ? r.decisions.map((id) => <span key={id} title={decisionById(id).nombre(params.crisis)}>{decisionById(id).icono}</span>) : '—'}</td>
                        <td>{n(r.k.fallecidos)}</td>
                        <td>{n(r.k.heridos)}</td>
                        <td>{r.k.picoOcupacionHosp} %</td>
                        <td>{r.k.costoRespuestaM} M</td>
                        <td>{money(r.k.costoTotalM)}</td>
                        <td>{r.k.recuperacionDias} d</td>
                        <td>{r.k.resiliencia}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {!report && <p className="hint">Genera las estrategias para compararlas aquí con tu plan.</p>}
              </div>
            )}

            {tab === 'cronologia' && (
              <ol className="timeline">
                {eventsUntil.map((e, i) => (
                  <li key={i} className={e.tipo}>
                    <span className="t">{hora(e.t)}</span>
                    {e.texto}
                  </li>
                ))}
                {hour < HOURS && <li className="future">Avanza el tiempo para ver qué ocurre después…</li>}
              </ol>
            )}

            {tab === 'guardadas' && (
              <div className="saved">
                <div className="saved-head">
                  <button className="primary" onClick={save} disabled={!supabase || saveState === 'saving'}>
                    {saveState === 'saving' ? 'Guardando…' : saveState === 'ok' ? '✓ Guardada' : saveState === 'error' ? 'Error al guardar' : '💾 Guardar esta simulación'}
                  </button>
                  {!supabase && <span className="hint">Configura Supabase en .env.local para guardar simulaciones.</span>}
                  {loadError && <span className="hint">No se pudo leer Supabase: {loadError}</span>}
                </div>
                <div className="saved-list">
                  {saved.length === 0 && <p className="hint">Aún no hay simulaciones guardadas.</p>}
                  {saved.map((s) => (
                    <button key={s.id} className="saved-item" onClick={() => load(s)}>
                      <span className="ico">{CRISES[s.crisis_type]?.icono}</span>
                      <span>
                        <b>{s.title}</b>
                        <small>
                          {new Date(s.created_at).toLocaleString('es')} · {n(s.results.kpis.fallecidos)} fallecidos · resiliencia {s.results.kpis.resiliencia}
                        </small>
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>
      </main>
      )}
      <footer>
        Modelo simplificado con fines educativos y de planificación. Las cifras son estimaciones de un algoritmo propio, no predicciones oficiales.
      </footer>
    </div>
  )
}
