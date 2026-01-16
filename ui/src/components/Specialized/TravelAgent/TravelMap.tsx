import { MapContainer, TileLayer, Marker, Popup } from "react-leaflet";
import MapAnimator from "./MapAnimator";

interface Location {
    city: string;
    lat: number;
    lng: number;
}

interface Props {
    locations: Location[];
}

export default function TravelMap({ locations }: Props) {
    const safeLocations =
        locations.length > 0
            ? locations
            : [{ city: "Tunis", lat: 36.8065, lng: 10.1815 }];

    return (
        <div className="h-80 w-full rounded-2xl overflow-hidden border shadow-md">
            <MapContainer
                center={[safeLocations[0].lat, safeLocations[0].lng]}
                zoom={6}
                scrollWheelZoom={false}
                className="h-full w-full"
            >
                {/* Base map */}
                <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />

                {/* 🎬 Animation controller */}
                <MapAnimator locations={safeLocations} />

                {/* Markers */}
                {safeLocations.map((loc, idx) => (
                    <Marker key={idx} position={[loc.lat, loc.lng]}>
                        <Popup>
                            <strong>{loc.city}</strong>
                            <br />
                            {idx === 0 && "✈️ Départ"}
                            {idx === safeLocations.length - 1 && "🏁 Arrivée"}
                        </Popup>
                    </Marker>
                ))}
            </MapContainer>
        </div>
    );
}
