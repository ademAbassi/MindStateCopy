# ai/src/agents/fatoora/services/teif_builder.py
"""TEIF XML builder for Tunisian e-invoicing (El Fatoora / TTN format)."""

import uuid
from datetime import datetime
from xml.etree.ElementTree import Element, SubElement, tostring
from xml.dom.minidom import parseString


def build_teif_xml(invoice: dict) -> str:
    """
    Build a TEIF-compliant XML document from a structured invoice dict.

    Expected invoice structure:
    {
        "invoice_number": "FA-2026-001",
        "date": "2026-03-25",
        "currency": "TND",
        "emitter": {
            "name": "...",
            "address": "...",
            "tax_id": "1234567/A/M/000"
        },
        "client": {
            "name": "...",
            "address": "...",
            "tax_id": "7654321/B/P/000"
        },
        "lines": [
            {
                "description": "...",
                "quantity": 5,
                "unit_price": 200.0,
                "vat_rate": 19.0
            }
        ],
        "stamp_duty": 1.0,
        "payment_terms": "30 jours"
    }
    """
    inv_id = invoice.get("invoice_number", f"FA-{uuid.uuid4().hex[:8].upper()}")
    inv_date = invoice.get("date", datetime.utcnow().strftime("%Y-%m-%d"))
    currency = invoice.get("currency", "TND")

    # Root element
    root = Element("Invoice")
    root.set("xmlns", "urn:oasis:names:specification:ubl:schema:xsd:Invoice-2")
    root.set("xmlns:cac", "urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2")
    root.set("xmlns:cbc", "urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2")

    # Header
    SubElement(root, "cbc:UBLVersionID").text = "2.1"
    SubElement(root, "cbc:CustomizationID").text = "urn:cen.eu:en16931:2017#compliant#urn:fce.gouv.tn:2025"
    SubElement(root, "cbc:ProfileID").text = "urn:fce.gouv.tn:2025:facture"
    SubElement(root, "cbc:ID").text = inv_id
    SubElement(root, "cbc:IssueDate").text = inv_date
    SubElement(root, "cbc:InvoiceTypeCode").text = "380"  # Commercial invoice
    SubElement(root, "cbc:DocumentCurrencyCode").text = currency

    # Emitter (AccountingSupplierParty)
    emitter = invoice.get("emitter", {})
    supplier_party = SubElement(root, "cac:AccountingSupplierParty")
    party = SubElement(supplier_party, "cac:Party")
    party_name = SubElement(party, "cac:PartyName")
    SubElement(party_name, "cbc:Name").text = emitter.get("name", "")
    address = SubElement(party, "cac:PostalAddress")
    SubElement(address, "cbc:StreetName").text = emitter.get("address", "")
    SubElement(address, "cac:Country").text = "TN"
    tax_scheme = SubElement(party, "cac:PartyTaxScheme")
    SubElement(tax_scheme, "cbc:CompanyID").text = emitter.get("tax_id", "")
    scheme = SubElement(tax_scheme, "cac:TaxScheme")
    SubElement(scheme, "cbc:ID").text = "TVA"

    # Client (AccountingCustomerParty)
    client = invoice.get("client", {})
    customer_party = SubElement(root, "cac:AccountingCustomerParty")
    cparty = SubElement(customer_party, "cac:Party")
    cparty_name = SubElement(cparty, "cac:PartyName")
    SubElement(cparty_name, "cbc:Name").text = client.get("name", "")
    caddress = SubElement(cparty, "cac:PostalAddress")
    SubElement(caddress, "cbc:StreetName").text = client.get("address", "")
    SubElement(caddress, "cac:Country").text = "TN"
    ctax_scheme = SubElement(cparty, "cac:PartyTaxScheme")
    SubElement(ctax_scheme, "cbc:CompanyID").text = client.get("tax_id", "")
    cscheme = SubElement(ctax_scheme, "cac:TaxScheme")
    SubElement(cscheme, "cbc:ID").text = "TVA"

    # Payment terms
    payment = SubElement(root, "cac:PaymentTerms")
    SubElement(payment, "cbc:Note").text = invoice.get("payment_terms", "Paiement à 30 jours")

    # Invoice lines
    lines = invoice.get("lines", [])
    total_ht = 0.0
    total_tva = 0.0

    for idx, line in enumerate(lines, 1):
        qty = float(line.get("quantity", 1))
        price = float(line.get("unit_price", 0))
        vat_rate = float(line.get("vat_rate", 19))
        line_total = qty * price
        line_vat = line_total * (vat_rate / 100)
        total_ht += line_total
        total_tva += line_vat

        inv_line = SubElement(root, "cac:InvoiceLine")
        SubElement(inv_line, "cbc:ID").text = str(idx)
        SubElement(inv_line, "cbc:InvoicedQuantity").text = str(qty)

        line_ext = SubElement(inv_line, "cbc:LineExtensionAmount")
        line_ext.text = f"{line_total:.3f}"
        line_ext.set("currencyID", currency)

        item = SubElement(inv_line, "cac:Item")
        SubElement(item, "cbc:Description").text = line.get("description", "")

        # Tax per line
        tax_cat = SubElement(item, "cac:ClassifiedTaxCategory")
        SubElement(tax_cat, "cbc:Percent").text = str(vat_rate)
        line_tax_scheme = SubElement(tax_cat, "cac:TaxScheme")
        SubElement(line_tax_scheme, "cbc:ID").text = "TVA"

        price_el = SubElement(inv_line, "cac:Price")
        price_amount = SubElement(price_el, "cbc:PriceAmount")
        price_amount.text = f"{price:.3f}"
        price_amount.set("currencyID", currency)

    # Stamp duty
    stamp = float(invoice.get("stamp_duty", 1.0 if total_ht + total_tva > 500 else 0.0))
    total_ttc = total_ht + total_tva + stamp

    # Tax total
    tax_total = SubElement(root, "cac:TaxTotal")
    tax_amount = SubElement(tax_total, "cbc:TaxAmount")
    tax_amount.text = f"{total_tva:.3f}"
    tax_amount.set("currencyID", currency)

    # Legal monetary total
    monetary = SubElement(root, "cac:LegalMonetaryTotal")
    le = SubElement(monetary, "cbc:LineExtensionAmount")
    le.text = f"{total_ht:.3f}"
    le.set("currencyID", currency)
    te = SubElement(monetary, "cbc:TaxExclusiveAmount")
    te.text = f"{total_ht:.3f}"
    te.set("currencyID", currency)
    ti = SubElement(monetary, "cbc:TaxInclusiveAmount")
    ti.text = f"{total_ttc:.3f}"
    ti.set("currencyID", currency)
    pa = SubElement(monetary, "cbc:PayableAmount")
    pa.text = f"{total_ttc:.3f}"
    pa.set("currencyID", currency)

    # Prettify
    raw = tostring(root, encoding="unicode", xml_declaration=False)
    xml_str = '<?xml version="1.0" encoding="UTF-8"?>\n' + parseString(raw).toprettyxml(indent="  ")[23:]  # skip minidom declaration
    return xml_str
