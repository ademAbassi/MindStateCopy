# ai/src/agents/fatoora/services/compliance.py
"""Compliance validation for Tunisian e-invoicing."""

import re
from typing import List


def validate_tax_id(tax_id: str) -> tuple[bool, str]:
    """Validate Tunisian matricule fiscal format: 1234567/A/M/000"""
    pattern = r"^\d{7}/[A-Z]/[A-Z]/\d{3}$"
    if not tax_id:
        return False, "Matricule fiscal manquant"
    if not re.match(pattern, tax_id):
        return False, f"Format matricule fiscal invalide: '{tax_id}'. Attendu: 1234567/A/M/000"
    return True, "OK"


def validate_invoice(invoice: dict) -> List[dict]:
    """
    Validate an invoice dict against Tunisian e-invoicing requirements.
    Returns a list of issues (empty = compliant).
    """
    issues: List[dict] = []

    # Required fields
    required_top = ["invoice_number", "date", "emitter", "client", "lines"]
    for field in required_top:
        if not invoice.get(field):
            issues.append({
                "field": field,
                "severity": "error",
                "message": f"Champ obligatoire manquant : {field}",
            })

    # Emitter validation
    emitter = invoice.get("emitter", {})
    if not emitter.get("name"):
        issues.append({"field": "emitter.name", "severity": "error", "message": "Raison sociale de l'émetteur manquante"})
    if not emitter.get("address"):
        issues.append({"field": "emitter.address", "severity": "warning", "message": "Adresse de l'émetteur manquante"})
    if emitter.get("tax_id"):
        ok, msg = validate_tax_id(emitter["tax_id"])
        if not ok:
            issues.append({"field": "emitter.tax_id", "severity": "error", "message": msg})
    else:
        issues.append({"field": "emitter.tax_id", "severity": "error", "message": "Matricule fiscal de l'émetteur manquant"})

    # Client validation
    client = invoice.get("client", {})
    if not client.get("name"):
        issues.append({"field": "client.name", "severity": "error", "message": "Raison sociale du client manquante"})
    if client.get("tax_id"):
        ok, msg = validate_tax_id(client["tax_id"])
        if not ok:
            issues.append({"field": "client.tax_id", "severity": "error", "message": msg})

    # Lines validation
    lines = invoice.get("lines", [])
    if not lines:
        issues.append({"field": "lines", "severity": "error", "message": "La facture doit contenir au moins une ligne"})

    total_ht = 0.0
    for idx, line in enumerate(lines):
        prefix = f"lines[{idx}]"
        if not line.get("description"):
            issues.append({"field": f"{prefix}.description", "severity": "error", "message": f"Ligne {idx+1} : description manquante"})
        qty = line.get("quantity", 0)
        price = line.get("unit_price", 0)
        if qty <= 0:
            issues.append({"field": f"{prefix}.quantity", "severity": "error", "message": f"Ligne {idx+1} : quantité invalide"})
        if price <= 0:
            issues.append({"field": f"{prefix}.unit_price", "severity": "error", "message": f"Ligne {idx+1} : prix unitaire invalide"})

        vat_rate = line.get("vat_rate", 19)
        if vat_rate not in (0, 7, 13, 19):
            issues.append({"field": f"{prefix}.vat_rate", "severity": "warning", "message": f"Ligne {idx+1} : taux TVA inhabituel ({vat_rate}%). Taux standards : 0%, 7%, 13%, 19%"})

        total_ht += qty * price

    # Stamp duty check
    total_ttc_approx = total_ht * 1.19  # approximate with standard TVA
    stamp = invoice.get("stamp_duty")
    if total_ttc_approx > 500 and (stamp is None or stamp <= 0):
        issues.append({
            "field": "stamp_duty",
            "severity": "warning",
            "message": "Droit de timbre (1 TND) requis pour les factures > 500 TND TTC",
        })

    return issues
