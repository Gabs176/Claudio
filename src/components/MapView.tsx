import { useEffect } from 'react'
import { CircleMarker, MapContainer, Rectangle, TileLayer, Tooltip, useMap, useMapEvents } from 'react-leaflet'
import 'leaflet/dist/leaflet.css'
import type { CrisisType, SimResult } from '../engine/types'
import { CRISES } from '../engine/data'
import { compact } from '../lib/format'

function Recenter({ lat, lng }: { lat: number; lng: number }) {
  const map = useMap()
  useEffect(() => {
    map.setView([lat, lng], 11)
  }, [lat, lng, map])
  return null
}

function ClickHandler({ onClick }: { onClick: (lat: number, lng: number) => void }) {
  useMapEvents({ click: (e) => onClick(e.latlng.lat, e.latlng.lng) })
  return null
}

const epicenterLabel: Record<CrisisType, string> = {
  terremoto: 'Epicentro',
  inundacion: 'Punto de desbordamiento',
  apagon: 'Subestación que falla',
  emergencia: 'Planta industrial (fuga)',
}

interface Props {
  result: SimResult
  hour: number
  center: { lat: number; lng: number }
  onPick: (lat: number, lng: number) => void
}

export default function MapView({ result, hour, center, onPick }: Props) {
  const crisis = CRISES[result.params.crisis]
  const frame = result.frames[Math.min(hour, result.frames.length - 1)] ?? []
  const ep = result.params.epicenter

  return (
    <MapContainer center={[center.lat, center.lng]} zoom={11} className="map" zoomControl={false} attributionControl>
      <TileLayer
        url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/">CARTO</a>'
      />
      <Recenter lat={center.lat} lng={center.lng} />
      <ClickHandler onClick={onPick} />
      {result.cells.map((c, k) => {
        const s = frame[k] ?? 0
        if (s < 0.03) return null
        return (
          <Rectangle
            key={k}
            bounds={[
              [c.lat - c.latSize / 2, c.lng - c.lngSize / 2],
              [c.lat + c.latSize / 2, c.lng + c.lngSize / 2],
            ]}
            pathOptions={{ color: crisis.color, weight: 0, fillColor: crisis.color, fillOpacity: Math.min(0.8, 0.05 + s ** 1.3 * 0.75) }}
          >
            <Tooltip>
              Severidad {Math.round(s * 100)} % · {compact(c.pop)} habitantes
            </Tooltip>
          </Rectangle>
        )
      })}
      {result.hospitals.map((h, i) => (
        <CircleMarker key={`h${i}`} center={[h.lat, h.lng]} radius={5} pathOptions={{ color: '#fff', fillColor: '#ef4444', fillOpacity: 1, weight: 2 }}>
          <Tooltip>Hospital</Tooltip>
        </CircleMarker>
      ))}
      {result.shelters.map((h, i) => (
        <CircleMarker key={`s${i}`} center={[h.lat, h.lng]} radius={5} pathOptions={{ color: '#fff', fillColor: '#22c55e', fillOpacity: 1, weight: 2 }}>
          <Tooltip>Albergue</Tooltip>
        </CircleMarker>
      ))}
      <CircleMarker center={[ep.lat, ep.lng]} radius={10} pathOptions={{ color: crisis.color, fillColor: '#fff', fillOpacity: 0.9, weight: 4 }} className="pulse">
        <Tooltip permanent direction="top" offset={[0, -10]}>
          {epicenterLabel[result.params.crisis]}
        </Tooltip>
      </CircleMarker>
    </MapContainer>
  )
}
