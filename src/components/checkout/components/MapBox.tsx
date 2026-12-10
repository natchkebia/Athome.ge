"use client";

import {
  MapContainer,
  TileLayer,
  Marker,
  useMapEvents,
} from "react-leaflet";
import { useEffect } from "react";
import L from "leaflet";
import { DefaultIcon } from "./leaflet-icon";

L.Marker.prototype.options.icon = DefaultIcon;

interface Coords {
  lat: number;
  lng: number;
}

interface Props {
  coords: Coords;
  onMapClick: (coords: Coords) => void;
}

export default function MapBox({ coords, onMapClick }: Props) {
  return (
    <MapContainer
      center={[coords.lat, coords.lng]}
      zoom={17}
      style={{ height: "100%", width: "100%" }}
      scrollWheelZoom={true}
    >
      {/* #3: OSM requires a Referer and attribution; single host, no {s}. subdomains. */}
      <TileLayer
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        referrerPolicy="strict-origin-when-cross-origin"
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors'
        maxZoom={19}
      />

      <Recenter coords={coords} />

      <Marker position={[coords.lat, coords.lng]} />

      <MapClickHandler onMapClick={onMapClick} />
    </MapContainer>
  );
}

function Recenter({ coords }: { coords: Coords }) {
  const map = useMapEvents({});

  useEffect(() => {
    map.setView([coords.lat, coords.lng], 17);
  }, [coords, map]);

  return null;
}

function MapClickHandler({
  onMapClick,
}: {
  onMapClick: (coords: Coords) => void;
}) {
  useMapEvents({
    click(e) {
      onMapClick({ lat: e.latlng.lat, lng: e.latlng.lng });
    },
  });

  return null;
}
