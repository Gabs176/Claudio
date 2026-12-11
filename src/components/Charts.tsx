import { Area, AreaChart, CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { SimResult } from '../engine/types'
import { compact, n } from '../lib/format'

const axis = { stroke: '#64748b', fontSize: 11 }
const tip = { contentStyle: { background: '#0f172a', border: '1px solid #334155', borderRadius: 8, fontSize: 12 }, labelFormatter: (t: unknown) => `Hora ${t}` }

interface Props {
  result: SimResult
  baseline: SimResult
  hour: number
}

export default function Charts({ result, baseline, hour }: Props) {
  const data = result.timeline.map((p, i) => ({
    t: p.t,
    tuPlan: p.fallecidos,
    sinRespuesta: baseline.timeline[i]?.fallecidos ?? 0,
    heridos: p.heridos,
    atrapados: p.atrapados,
    sinLuz: p.sinLuz,
    desplazados: p.desplazados,
    albergados: p.albergados,
    ocupacion: p.ocupacionHosp,
    ocupacionBase: baseline.timeline[i]?.ocupacionHosp ?? 0,
  }))
  const crisis = result.params.crisis

  return (
    <div className="charts">
      <div className="chart">
        <h4>Fallecidos acumulados: tu plan frente a no hacer nada</h4>
        <ResponsiveContainer width="100%" height={190}>
          <LineChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
            <CartesianGrid stroke="#1e293b" />
            <XAxis dataKey="t" {...axis} />
            <YAxis {...axis} tickFormatter={compact} width={48} />
            <Tooltip {...tip} formatter={(v) => n(Number(v))} />
            <Legend wrapperStyle={{ fontSize: 12 }} />
            <ReferenceLine x={hour} stroke="#94a3b8" strokeDasharray="3 3" />
            <Line dataKey="sinRespuesta" name="Sin respuesta" stroke="#ef4444" strokeDasharray="5 4" dot={false} strokeWidth={2} />
            <Line dataKey="tuPlan" name="Tu plan" stroke="#22d3ee" dot={false} strokeWidth={2.5} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <div className="chart">
        <h4>Ocupación hospitalaria (%)</h4>
        <ResponsiveContainer width="100%" height={190}>
          <LineChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
            <CartesianGrid stroke="#1e293b" />
            <XAxis dataKey="t" {...axis} />
            <YAxis {...axis} width={48} />
            <Tooltip {...tip} formatter={(v) => `${v} %`} />
            <Legend wrapperStyle={{ fontSize: 12 }} />
            <ReferenceLine y={100} stroke="#f59e0b" strokeDasharray="4 4" label={{ value: 'Capacidad', fill: '#f59e0b', fontSize: 11, position: 'insideTopRight' }} />
            <ReferenceLine x={hour} stroke="#94a3b8" strokeDasharray="3 3" />
            <Line dataKey="ocupacionBase" name="Sin respuesta" stroke="#ef4444" strokeDasharray="5 4" dot={false} strokeWidth={2} />
            <Line dataKey="ocupacion" name="Tu plan" stroke="#a78bfa" dot={false} strokeWidth={2.5} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <div className="chart">
        <h4>{crisis === 'apagon' ? 'Personas sin electricidad' : 'Población desplazada y en albergues'}</h4>
        <ResponsiveContainer width="100%" height={190}>
          <AreaChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
            <CartesianGrid stroke="#1e293b" />
            <XAxis dataKey="t" {...axis} />
            <YAxis {...axis} tickFormatter={compact} width={48} />
            <Tooltip {...tip} formatter={(v) => n(Number(v))} />
            <Legend wrapperStyle={{ fontSize: 12 }} />
            <ReferenceLine x={hour} stroke="#94a3b8" strokeDasharray="3 3" />
            {crisis === 'apagon' ? (
              <Area dataKey="sinLuz" name="Sin luz" stroke="#facc15" fill="#facc15" fillOpacity={0.25} />
            ) : (
              <>
                <Area dataKey="desplazados" name="Desplazados" stroke="#fb923c" fill="#fb923c" fillOpacity={0.2} />
                <Area dataKey="albergados" name="En albergues" stroke="#22c55e" fill="#22c55e" fillOpacity={0.3} />
              </>
            )}
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <div className="chart">
        <h4>{crisis === 'terremoto' ? 'Heridos y personas atrapadas' : 'Heridos acumulados'}</h4>
        <ResponsiveContainer width="100%" height={190}>
          <AreaChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
            <CartesianGrid stroke="#1e293b" />
            <XAxis dataKey="t" {...axis} />
            <YAxis {...axis} tickFormatter={compact} width={48} />
            <Tooltip {...tip} formatter={(v) => n(Number(v))} />
            <Legend wrapperStyle={{ fontSize: 12 }} />
            <ReferenceLine x={hour} stroke="#94a3b8" strokeDasharray="3 3" />
            <Area dataKey="heridos" name="Heridos" stroke="#f472b6" fill="#f472b6" fillOpacity={0.2} />
            {crisis === 'terremoto' && <Area dataKey="atrapados" name="Atrapados" stroke="#f97316" fill="#f97316" fillOpacity={0.3} />}
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}
