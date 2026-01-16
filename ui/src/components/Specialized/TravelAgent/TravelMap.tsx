import { MapContainer, TileLayer, Marker, Popup } from "react-leaflet";

interface Location {
    city: string;
    lat: number;
    lng: number;
}

interface Props {
    locations: Location[];
    showPOI?: boolean;
}

export default function TravelMap({ locations, showPOI = true }: Props) {
    if (locations.length === 0) locations = [{
        lat : 36.8065,
        lng : 10.1815,
        city : "Tunis"}];

    const center = locations[locations.length - 1];

    return (
        <div className="h-80 w-full rounded-2xl overflow-hidden border shadow-md">
            <MapContainer
                center={[center.lat, center.lng]}
                zoom={5}
                className="h-full w-full"
                scrollWheelZoom={false}
            >
                {/* Base map */}
                <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />

                {/* POIs / Hotels */}
                {showPOI && (
                    <TileLayer
                        url="https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png"
                        opacity={0.35}
                    />
                )}

                {/* Markers */}
                {locations.map((loc, idx) => (
                    <Marker key={idx} position={[loc.lat, loc.lng]}>
                        <Popup>
                            <strong>{loc.city.toUpperCase()}</strong>
                            <br />
                            {idx === 0 && "✈️ Départ"}
                            {idx === locations.length - 1 && "🏁 Arrivée"}
                        </Popup>
                    </Marker>
                ))}
            </MapContainer>
        </div>
    );
}
