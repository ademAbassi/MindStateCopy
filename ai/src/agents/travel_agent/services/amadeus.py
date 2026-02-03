# ai/src/agents/travel_agent/services/amadeus.py
import time
from typing import Optional, Dict, Any, List

import requests

from ..config import AMADEUS_CLIENT_ID, AMADEUS_CLIENT_SECRET, AMADEUS_API_URL, TOKEN_CACHE_TTL
from ..utils.logger import log

MAX_RETRIES = 3
RETRY_BACKOFF_BASE = 2  # seconds
RETRY_STATUS_CODES = {429, 500, 502, 503, 504}


class AmadeusService:
    _access_token: Optional[str] = None
    _token_expiry: float = 0

    @classmethod
    def _get_access_token(cls) -> str:
        """Get or refresh Amadeus OAuth2 access token."""
        if cls._access_token and time.time() < cls._token_expiry:
            return cls._access_token

        log.info("[AMADEUS] Refreshing access token...")
        try:
            url = f"{AMADEUS_API_URL}/v1/security/oauth2/token"
            headers = {"Content-Type": "application/x-www-form-urlencoded"}
            data = {
                "grant_type": "client_credentials",
                "client_id": AMADEUS_CLIENT_ID,
                "client_secret": AMADEUS_CLIENT_SECRET
            }

            response = requests.post(url, headers=headers, data=data)
            response.raise_for_status()

            token_data = response.json()
            cls._access_token = token_data["access_token"]
            cls._token_expiry = time.time() + TOKEN_CACHE_TTL
            log.info("[AMADEUS] Token refreshed successfully.")
            return cls._access_token
        except Exception as e:
            log.error(f"[AMADEUS] Failed to get access token: {e}")
            raise

    @classmethod
    def _headers(cls) -> Dict[str, str]:
        return {
            "Authorization": f"Bearer {cls._get_access_token()}",
            "Content-Type": "application/json"
        }

    @classmethod
    def _request_with_retries(
            cls,
            method: str,
            url: str,
            *,
            headers: Dict[str, str],
            params: Optional[Dict[str, Any]] = None,
            data: Optional[Any] = None,
    ) -> requests.Response:
        for attempt in range(1, MAX_RETRIES + 1):
            try:
                response = requests.request(
                    method,
                    url,
                    headers=headers,
                    params=params,
                    json=data,
                    timeout=10,
                )

                # Token expired → refresh once
                if response.status_code == 401:
                    log.warning("[AMADEUS] 401 Unauthorized – refreshing token")
                    cls._access_token = None
                    headers = cls._headers()
                    continue

                # Retry on Amadeus system errors
                if response.status_code in RETRY_STATUS_CODES:
                    error_body = response.text
                    log.warning(
                        f"[AMADEUS] Retryable error "
                        f"(attempt {attempt}/{MAX_RETRIES}): {error_body}"
                    )
                    if attempt < MAX_RETRIES:
                        time.sleep(RETRY_BACKOFF_BASE ** attempt)
                        continue

                response.raise_for_status()
                return response

            except requests.RequestException as e:
                log.error(
                    f"[AMADEUS] Request failed "
                    f"(attempt {attempt}/{MAX_RETRIES}): {str(e)}"
                )
                if attempt >= MAX_RETRIES:
                    raise
                time.sleep(RETRY_BACKOFF_BASE ** attempt)

        raise RuntimeError("Unreachable retry failure")

    @classmethod
    def search_flight_offers(
            cls,
            origin: str,
            destination: str,
            departure_date: str,
            adults: int = 1,
            return_date: Optional[str] = None
    ) -> List[Dict[str, Any]]:
        """
        Search for flight offers using Amadeus Flight Offers Search API (v2).
        """
        endpoint = "/v2/shopping/flight-offers"
        url = f"{AMADEUS_API_URL}{endpoint}"

        params = {
            "originLocationCode": origin,
            "destinationLocationCode": destination,
            "departureDate": departure_date,
            "adults": adults,
            #"travelClass": "ECONOMY",
            #"currencyCode": "EUR",
            "max": 5  # Limit results
        }
        if return_date:
            params["returnDate"] = return_date

        log.info(f"[AMADEUS] Searching flights: {origin} -> {destination} on {departure_date}")

        try:
            # response = requests.get(url, headers=cls._headers(), params=params)
            response = cls._request_with_retries(
                "GET",
                url,
                headers=cls._headers(),
                params=params,
            )

            response.raise_for_status()
            data = response.json()

            # Simplify response for LLM
            offers = data.get("data", [])
            simplified_offers = []

            for offer in offers:
                price = offer.get("price", {}).get("total")
                currency = offer.get("price", {}).get("currency")
                itineraries = offer.get("itineraries", [])

                # Extract first segment details for brevity
                first_seg = itineraries[0].get("segments", [])[0]
                carrier = first_seg.get("carrierCode")
                dep_at = first_seg.get("departure", {}).get("at")
                arr_at = first_seg.get("arrival", {}).get("at")

                simplified_offers.append({
                    "price": f"{price} {currency}",
                    "airline": carrier,
                    "departure": dep_at,
                    "arrival": arr_at,
                    "id": offer.get("id")
                })

            return simplified_offers

        except requests.exceptions.HTTPError as e:
            log.error(f"[AMADEUS] Flight search failed: {e.response.text}")
            return [{"error": f"API Error: {e.response.status_code} - {e.response.text}"}]
        except Exception as e:
            log.error(f"[AMADEUS] Flight search error: {str(e)}")
            return [{"error": str(e)}]

    @classmethod
    def search_hotel_offers(
            cls,
            city_code: str,
            check_in_date: str,  # checkInDate
            check_out_date: str,  # checkOutDate
            adults: int = 1
    ) -> List[Dict[str, Any]]:
        """
        Search for hotels in a city.
        Note: Amadeus simplified API often uses cityCode for hotel list.
        We will use '/v1/reference-data/locations/hotels/by-city' to get hotels 
        and then prices, or just a mock/simpler endpoint if available.
        For simplicity in this demo, we'll likely need a Multi-step process or use a specific shopping endpoint.
        Let's use '/v2/shopping/hotel-offers' (deprecated) or modern equivalents.
        Actually, standard flow is: List Hotels by City -> Get Offers.
        BUT simplified for Agent: we will try to find *available* offers directly if possible.
        Actually, simplest stable API is often just searching specifically.
        
        Let's stick to the 'Hotel Search (v3)' which searches by city code if available (some APIs differ).
        Correction: Amadeus self-service often exposes 'v1/reference-data/locations/hotels/by-city' 
        BUT that just returns hotels, not offers.
        'v3/shopping/hotel-offers' allows searching by hotelIds.
        
        To make this easy for the agent, we will assume a simple flow:
        1. Search hotels by city to get IDs (limit 5).
        2. Get offers for those IDs.
        """
        log.info(f"[AMADEUS] Searching hotels in {city_code} from {check_in_date} to {check_out_date}")

        try:
            # Step 1: Get hotels in city
            city_url = f"{AMADEUS_API_URL}/v1/reference-data/locations/hotels/by-city"
            city_params = {
                "cityCode": city_code,
                "radius": 5,
                "radiusUnit": "KM",
                "hotelSource": "ALL"
            }

            # This requires read_hotels scope
            # resp = requests.get(city_url, headers=cls._headers(), params=city_params)
            resp = cls._request_with_retries(
                "GET",
                city_url,
                headers=cls._headers(),
                params=city_params
            )

            # If this fails (e.g. scope), we catch it.
            if resp.status_code != 200:
                return [{"error": f"Could not find hotels in city: {resp.text}"}]

            hotels_data = resp.json().get("data", [])
            if not hotels_data:
                return [{"message": "No hotels found in this city."}]

            # Take top 3 hotel IDs
            hotel_ids = [h["hotelId"] for h in hotels_data[:3]]

            # Step 2: Get offers for these hotels
            # /v3/shopping/hotel-offers?hotelIds=...
            offers_url = f"{AMADEUS_API_URL}/v3/shopping/hotel-offers"
            offers_params = {
                "hotelIds": ",".join(hotel_ids),
                "adults": adults,
                "checkInDate": check_in_date,
                "checkOutDate": check_out_date
            }

            #off_resp = requests.get(offers_url, headers=cls._headers(), params=offers_params)
            off_resp = cls._request_with_retries(
                "GET",
                offers_url,
                headers=cls._headers(),
                params=offers_params,
            )

            # Handle potential empty results or errors
            if off_resp.status_code != 200:
                # It might be 400 if no offers.
                return [{"message": "Detailed offer search failed or no availability."}]

            offers_data = off_resp.json().get("data", [])

            results = []
            for item in offers_data:
                hotel_name = item.get("hotel", {}).get("name", "Unknown Hotel")
                offers = item.get("offers", [])
                if offers:
                    price = offers[0].get("price", {}).get("total")
                    curr = offers[0].get("price", {}).get("currency")
                    results.append({
                        "hotel": hotel_name,
                        "price": f"{price} {curr}",
                        "rating": item.get("hotel", {}).get("rating", "N/A")
                    })

            return results if results else [{"message": "No offers available for top hotels."}]

        except Exception as e:
            log.error(f"[AMADEUS] Hotel search error: {str(e)}")
            return [{"error": str(e)}]


