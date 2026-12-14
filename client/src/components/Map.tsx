import type { Ticket } from "@civic/shared";
import { useEffect } from "react";
import { CircleMarker, MapContainer, TileLayer, Tooltip, useMap, useMapEvents } from "react-leaflet";
import { SEVERITY_COLORS, UNTRIAGED_COLOR } from "./Badges";

const CENTER: [number, number] = [
  Number(import.meta.env.VITE_MAP_LAT) || 12.9716,
  Number(import.meta.env.VITE_MAP_LNG) || 77.5946,
];

const Tiles = () => (
  <TileLayer url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
    attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' />
);

export interface LatLng { lat: number; lng: number }

function ClickToPin({ onPick }: { onPick: (p: LatLng) => void }) {
  useMapEvents({ click: (e) => onPick(e.latlng.wrap()) });
  return null;
}

function Recenter({ point }: { point: LatLng | null }) {
  const map = useMap();
  useEffect(() => {
    if (point && !map.getBounds().contains([point.lat, point.lng])) map.setView([point.lat, point.lng], 16);
  }, [map, point]);
  return null;
}

export function PinPicker({ value, onChange }: { value: LatLng | null; onChange: (p: LatLng) => void }) {
  return (
    <MapContainer center={CENTER} zoom={13} className="h-72 w-full rounded-lg">
      <Tiles />
      <ClickToPin onPick={onChange} />
      <Recenter point={value} />
      {value && <CircleMarker center={[value.lat, value.lng]} radius={10} pathOptions={{ color: "#0f766e", fillOpacity: 0.8 }} />}
    </MapContainer>
  );
}

export function IssueMap({ tickets, selectedId, onSelect }: {
  tickets: Ticket[]; selectedId: string | null; onSelect: (id: string) => void;
}) {
  const selected = tickets.find((t) => t.id === selectedId) ?? null;
  return (
    <MapContainer center={CENTER} zoom={13} className="h-96 w-full rounded-lg lg:h-[36rem]">
      <Tiles />
      <Recenter point={selected} />
      {tickets.map((t) => {
        const color = t.severity ? SEVERITY_COLORS[t.severity] : UNTRIAGED_COLOR;
        return (
          <CircleMarker key={t.id} center={[t.lat, t.lng]} radius={t.id === selectedId ? 13 : 8}
            pathOptions={{ color, fillColor: color, fillOpacity: t.status === "RESOLVED" ? 0.2 : 0.7 }}
            eventHandlers={{ click: () => onSelect(t.id) }}>
            <Tooltip>{t.title}</Tooltip>
          </CircleMarker>
        );
      })}
    </MapContainer>
  );
}
