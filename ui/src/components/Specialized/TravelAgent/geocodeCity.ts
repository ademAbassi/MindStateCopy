const cache = new Map<string, any>();

export async function geocodeCity(city: string) {
    const key = city.toLowerCase();
    if (cache.has(key)) return cache.get(key);

    const url = `https://nominatim.openstreetmap.org/search?` +
        new URLSearchParams({
            q: city,
            format: "json",
            addressdetails: "1",
            limit: "1",
        });

    const res = await fetch(url, {
        headers: {
            "User-Agent": "travel-chat-app/1.0",
        },
    });

    const data = await res.json();
    if (!data?.length) return null;

    const place = data[0];
/*
    // Accept only cities / towns / airports ...
    if (
        !place.type ||
        !["city", "town", "administrative", "aerodrome"].includes(place.type)
    ) {
        return null;
    }
*/
    const result = {
        city: place.display_name.split(",")[0],
        lat: parseFloat(place.lat),
        lng: parseFloat(place.lon),
    };

    cache.set(key, result);
    return result;
}
