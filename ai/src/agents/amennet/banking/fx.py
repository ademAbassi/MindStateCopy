"""Foreign exchange — cours indicatifs, conversion."""
from __future__ import annotations
from datetime import datetime


# Cours indicatifs TND (snapshot pour démo, prod = feed BCT)
FX_RATES = {
    "EUR": {"buy": 3.305, "sell": 3.365},
    "USD": {"buy": 3.012, "sell": 3.062},
    "GBP": {"buy": 3.882, "sell": 3.948},
    "CHF": {"buy": 3.425, "sell": 3.488},
    "JPY": {"buy": 0.0203, "sell": 0.0207},
    "CAD": {"buy": 2.210, "sell": 2.248},
}


class FXService:
    def rates(self) -> dict:
        return {
            "base_currency": "TND",
            "as_of": datetime.now().isoformat(),
            "rates": FX_RATES,
        }

    def convert(self, amount: float, from_ccy: str, to_ccy: str) -> dict:
        from_ccy = from_ccy.upper()
        to_ccy = to_ccy.upper()
        if from_ccy == to_ccy:
            return {"from": from_ccy, "to": to_ccy, "amount_from": amount, "amount_to": amount, "rate": 1.0}

        if from_ccy == "TND" and to_ccy in FX_RATES:
            rate = 1 / FX_RATES[to_ccy]["sell"]
        elif to_ccy == "TND" and from_ccy in FX_RATES:
            rate = FX_RATES[from_ccy]["buy"]
        elif from_ccy in FX_RATES and to_ccy in FX_RATES:
            tnd_amount = amount * FX_RATES[from_ccy]["buy"]
            rate_to = 1 / FX_RATES[to_ccy]["sell"]
            rate = FX_RATES[from_ccy]["buy"] * rate_to
        else:
            raise ValueError(f"Paire non supportée : {from_ccy}/{to_ccy}")

        return {
            "from": from_ccy,
            "to": to_ccy,
            "amount_from": amount,
            "amount_to": round(amount * rate, 3),
            "rate": round(rate, 5),
            "as_of": datetime.now().isoformat(),
        }


fx_service = FXService()
