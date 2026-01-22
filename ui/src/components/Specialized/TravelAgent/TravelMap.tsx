import {MapContainer, TileLayer, Marker, useMap} from "react-leaflet";
import {useEffect} from "react";
import L from "leaflet";

import icon from "/leaflet/images/marker-icon.png";
import iconShadow from "/leaflet/images/marker-shadow.png";
import markerIcon2x from "/leaflet/images/marker-icon-2x.png";

const DefaultIcon = L.icon({
    iconRetinaUrl: markerIcon2x,
    iconUrl: icon,
    shadowUrl: iconShadow,
    iconSize: [25, 41],
    iconAnchor: [12, 41],
    popupAnchor: [1, -34],
    shadowSize: [41, 41],
});

L.Marker.prototype.options.icon = DefaultIcon;


interface Location {
    city: string;
    lat: number;
    lng: number;
}

interface Props {
    locations: Location[];
    autoFit?: boolean;
}

function AutoFit({ locations }: { locations: Props["locations"] }) {
    const map = useMap();

    useEffect(() => {
        if (!locations.length) return;

        const bounds = L.latLngBounds(
            locations.map(l => [l.lat, l.lng])
        );

        map.fitBounds(bounds, { padding: [50, 50] });
    }, [locations, map]);

    return null;
}

export default function TravelMap({ locations, autoFit = true }: Props) {

    return (
        <MapContainer
            center={[36.8065, 10.1815]}
            zoom={6}
            style={{ height: "100%", width: "100%" }}
        >
            <TileLayer
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />

            {locations.map((loc, i) => (
                <Marker key={i} position={[loc.lat, loc.lng]} />
            ))}

            {autoFit && <AutoFit locations={locations} />}
        </MapContainer>
    );
}
