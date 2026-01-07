# ai/src/agents/travel_agent/tools/hotel_search_tool.py
from langchain_core.tools import StructuredTool
from pydantic import BaseModel, Field
from ..services.amadeus_service import AmadeusService

class HotelSearchInput(BaseModel):
    city: str = Field(..., description="IATA City Code (e.g. 'PAR' for Paris, 'NYC' for New York)")
    check_in: str = Field(..., description="Check-in date in YYYY-MM-DD format")
    check_out: str = Field(..., description="Check-out date in YYYY-MM-DD format")
    adults: int = Field(default=1, description="Number of adult guests")

def search_hotels_wrapper(city: str, check_in: str, check_out: str, adults: int = 1):
    return AmadeusService.search_hotel_offers(
        city_code=city,
        check_in_date=check_in,
        check_out_date=check_out,
        adults=adults
    )

hotel_search_tool = StructuredTool(
    name="search_hotels",
    description="Search for hotel offers in a specific city for given dates.",
    func=search_hotels_wrapper,
    args_schema=HotelSearchInput
)
