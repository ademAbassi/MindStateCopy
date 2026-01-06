# ai/src/agents/travel_agent/tools/flight_search_tool.py
from typing import Optional
from langchain_core.tools import StructuredTool
from pydantic import BaseModel, Field
from ..services.amadeus_service import AmadeusService

class FlightSearchInput(BaseModel):
    origin: str = Field(..., description="IATA code for origin airport (e.g., 'JFK', 'LHR')")
    destination: str = Field(..., description="IATA code for destination airport (e.g., 'PAR', 'HND')")
    departure_date: str = Field(..., description="Departure date in YYYY-MM-DD format")
    adults: int = Field(default=1, description="Number of adult passengers")
    return_date: Optional[str] = Field(default=None, description="Return date in YYYY-MM-DD format (optional)")

def search_flowers_wrapper(origin: str, destination: str, departure_date: str, adults: int = 1, return_date: Optional[str] = None):
    return AmadeusService.search_flight_offers(
        origin=origin,
        destination=destination,
        departure_date=departure_date,
        adults=adults,
        return_date=return_date
    )

flight_search_tool = StructuredTool(
    name="search_flights",
    description="Search for flight offers between two airports on specific dates.",
    func=search_flowers_wrapper,
    args_schema=FlightSearchInput
)
