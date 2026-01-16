import { MapContainer, TileLayer, Marker, Popup } from "react-leaflet";
import L from "leaflet";

// Fix default marker icon issue
delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
    iconRetinaUrl:
        "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
    iconUrl:
        "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
    shadowUrl:
        "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
});

interface TravelMapProps {
    lat?: number;
    lng?: number;
    label?: string;
}

export default function TravelMap({
                                      lat = 48.8566,
                                      lng = 2.3522,
                                      label = "Destination",
                                  }: TravelMapProps) {
    return (
        <div className="h-80 w-full rounded-2xl overflow-hidden border border-gray-200 shadow-md">
            <MapContainer
                center={[lat, lng]}
                zoom={12}
                scrollWheelZoom={false}
                className="h-full w-full"
            >
                <TileLayer
                    attribution="© OpenStreetMap"
                    url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                />
                <Marker position={[lat, lng]}>
                    <Popup>{label}</Popup>
                </Marker>
            </MapContainer>
        </div>
    );
}
