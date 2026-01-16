import { useEffect } from "react";
import { useMap } from "react-leaflet";
import L from "leaflet";

interface Location {
    lat: number;
    lng: number;
}

interface Props {
    locations: Location[];
}

export default function MapAnimator({ locations }: Props) {
    const map = useMap();

    useEffect(() => {
        if (!locations.length) return;

        if (locations.length === 1) {
            // Smooth zoom to single city
            map.flyTo(
                [locations[0].lat, locations[0].lng],
                10,
                { duration: 1.5 }
            );
        } else {
            // Smooth fit for multiple cities
            const bounds = L.latLngBounds(
                locations.map(l => [l.lat, l.lng] as [number, number])
            );

            map.flyToBounds(bounds, {
                padding: [40, 40],
                duration: 1.5,
            });
        }
    }, [locations, map]);

    return null;
}
