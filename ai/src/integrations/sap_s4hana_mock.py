# ai/src/integrations/sap_s4hana_mock.py
"""Demo SAP S/4HANA mock APIs.

This module intentionally simulates an S/4HANA-like OData environment for
commercial demos. It is not an official SAP integration and it is not a
certified SAP connector.
"""

from __future__ import annotations

from copy import deepcopy
from datetime import datetime
from itertools import count
from typing import Any


ACTOR = "MindState SAP Agent"
COMPANY_CODE = "MS01"
PLANT = "TN01"


def _now() -> str:
    return datetime.utcnow().replace(microsecond=0).isoformat() + "Z"


def _audit(action: str, details: str) -> dict[str, str]:
    return {
        "timestamp": _now(),
        "actor": ACTOR,
        "action": action,
        "details": details,
    }


def _odata(results: list[dict[str, Any]] | dict[str, Any]) -> dict[str, Any]:
    return {"d": {"results": deepcopy(results) if isinstance(results, list) else deepcopy(results)}}


SUPPLIERS = [
    {
        "BusinessPartner": "BP100001",
        "Supplier": "SUP-0001",
        "SupplierName": "Dell Tunisia",
        "Country": "TN",
        "Currency": "EUR",
        "CompanyCode": COMPANY_CODE,
        "PaymentTerms": "NET30",
        "RiskLevel": "Low",
    },
    {
        "BusinessPartner": "BP100002",
        "Supplier": "SUP-0002",
        "SupplierName": "HP Enterprise",
        "Country": "FR",
        "Currency": "EUR",
        "CompanyCode": COMPANY_CODE,
        "PaymentTerms": "NET45",
        "RiskLevel": "Low",
    },
    {
        "BusinessPartner": "BP100003",
        "Supplier": "SUP-0003",
        "SupplierName": "Orange Business",
        "Country": "FR",
        "Currency": "EUR",
        "CompanyCode": COMPANY_CODE,
        "PaymentTerms": "NET30",
        "RiskLevel": "Medium",
    },
    {
        "BusinessPartner": "BP100004",
        "Supplier": "SUP-0004",
        "SupplierName": "Tunisie Telecom",
        "Country": "TN",
        "Currency": "TND",
        "CompanyCode": COMPANY_CODE,
        "PaymentTerms": "NET30",
        "RiskLevel": "Low",
    },
    {
        "BusinessPartner": "BP100005",
        "Supplier": "SUP-0005",
        "SupplierName": "Inetum",
        "Country": "TN",
        "Currency": "EUR",
        "CompanyCode": COMPANY_CODE,
        "PaymentTerms": "NET60",
        "RiskLevel": "Low",
    },
]

MATERIALS = [
    {"Material": "MAT-001", "MaterialName": "Laptop Dell Latitude 7450", "MaterialGroup": "Laptop", "BaseUnit": "EA", "StandardPrice": 1280.0, "Currency": "EUR"},
    {"Material": "MAT-002", "MaterialName": "HPE ProLiant DL360 Server", "MaterialGroup": "Server", "BaseUnit": "EA", "StandardPrice": 6850.0, "Currency": "EUR"},
    {"Material": "MAT-003", "MaterialName": "Fortinet FortiGate Firewall", "MaterialGroup": "Firewall", "BaseUnit": "EA", "StandardPrice": 2450.0, "Currency": "EUR"},
    {"Material": "MAT-004", "MaterialName": "Enterprise Software License", "MaterialGroup": "Software License", "BaseUnit": "LIC", "StandardPrice": 390.0, "Currency": "EUR"},
    {"Material": "MAT-005", "MaterialName": "Cisco ISR Router", "MaterialGroup": "Router", "BaseUnit": "EA", "StandardPrice": 890.0, "Currency": "EUR"},
]

INVENTORY = [
    {"Material": "MAT-001", "Plant": PLANT, "StorageLocation": "IT01", "AvailableQuantity": 42, "ReservedQuantity": 8, "BaseUnit": "EA"},
    {"Material": "MAT-002", "Plant": PLANT, "StorageLocation": "DC01", "AvailableQuantity": 5, "ReservedQuantity": 1, "BaseUnit": "EA"},
    {"Material": "MAT-003", "Plant": PLANT, "StorageLocation": "SEC1", "AvailableQuantity": 11, "ReservedQuantity": 2, "BaseUnit": "EA"},
    {"Material": "MAT-004", "Plant": PLANT, "StorageLocation": "SW01", "AvailableQuantity": 250, "ReservedQuantity": 35, "BaseUnit": "LIC"},
    {"Material": "MAT-005", "Plant": PLANT, "StorageLocation": "NET1", "AvailableQuantity": 18, "ReservedQuantity": 3, "BaseUnit": "EA"},
]

COST_CENTERS = [
    {"CostCenter": "IT", "CostCenterName": "Information Technology", "CompanyCode": COMPANY_CODE, "Manager": "IT Manager"},
    {"CostCenter": "FIN", "CostCenterName": "Finance", "CompanyCode": COMPANY_CODE, "Manager": "Finance Manager"},
    {"CostCenter": "PROC", "CostCenterName": "Procurement", "CompanyCode": COMPANY_CODE, "Manager": "Procurement Manager"},
    {"CostCenter": "OPS", "CostCenterName": "Operations", "CompanyCode": COMPANY_CODE, "Manager": "Operations Manager"},
]

APPROVAL_WORKFLOWS = [
    {"WorkflowId": "WF-PO-MGR", "Name": "Manager Approval Required", "Object": "PurchaseOrder", "Threshold": 5000, "Currency": "EUR"},
    {"WorkflowId": "WF-PO-CFO", "Name": "Finance Approval Required", "Object": "PurchaseOrder", "Threshold": 50000, "Currency": "EUR"},
    {"WorkflowId": "WF-INV-3WAY", "Name": "Three-way Match Validation", "Object": "SupplierInvoice", "Threshold": 0, "Currency": "EUR"},
]

PURCHASE_ORDERS = [
    {
        "PurchaseOrder": "450000001",
        "CompanyCode": COMPANY_CODE,
        "Plant": PLANT,
        "Supplier": "BP100001",
        "SupplierName": "Dell Tunisia",
        "Material": "MAT-001",
        "MaterialName": "Laptop Dell Latitude 7450",
        "Quantity": 10,
        "NetAmount": 12800.0,
        "Currency": "EUR",
        "CostCenter": "IT",
        "Status": "Approved",
        "Workflow": "Manager Approval Completed",
    },
    {
        "PurchaseOrder": "450000002",
        "CompanyCode": COMPANY_CODE,
        "Plant": PLANT,
        "Supplier": "BP100003",
        "SupplierName": "Orange Business",
        "Material": "MAT-005",
        "MaterialName": "Cisco ISR Router",
        "Quantity": 6,
        "NetAmount": 5340.0,
        "Currency": "EUR",
        "CostCenter": "OPS",
        "Status": "Pending Approval",
        "Workflow": "Manager Approval Required",
    },
]

SUPPLIER_INVOICES = [
    {
        "SupplierInvoice": "510560001",
        "PurchaseOrder": "450000001",
        "Supplier": "BP100001",
        "SupplierName": "Dell Tunisia",
        "GrossAmount": 12800.0,
        "Currency": "EUR",
        "CompanyCode": COMPANY_CODE,
        "Status": "Posted",
        "ValidationStatus": "Validated",
    },
    {
        "SupplierInvoice": "510560002",
        "PurchaseOrder": "450000002",
        "Supplier": "BP100003",
        "SupplierName": "Orange Business",
        "GrossAmount": 5340.0,
        "Currency": "EUR",
        "CompanyCode": COMPANY_CODE,
        "Status": "Blocked",
        "ValidationStatus": "Pending",
    },
]

_po_counter = count(9)


def get_suppliers() -> dict[str, Any]:
    return _odata(SUPPLIERS)


def get_materials() -> dict[str, Any]:
    return _odata(MATERIALS)


def get_inventory() -> dict[str, Any]:
    enriched = []
    materials = {m["Material"]: m for m in MATERIALS}
    for row in INVENTORY:
        item = dict(row)
        item["MaterialName"] = materials.get(row["Material"], {}).get("MaterialName")
        enriched.append(item)
    return _odata(enriched)


def get_purchase_orders() -> dict[str, Any]:
    return _odata(PURCHASE_ORDERS)


def get_supplier_invoices() -> dict[str, Any]:
    return _odata(SUPPLIER_INVOICES)


def get_cost_centers() -> dict[str, Any]:
    return _odata(COST_CENTERS)


def get_approval_workflows() -> dict[str, Any]:
    return _odata(APPROVAL_WORKFLOWS)


def _find_supplier(supplier_id: str) -> dict[str, Any] | None:
    needle = supplier_id.strip().lower()
    return next(
        (
            supplier for supplier in SUPPLIERS
            if supplier["BusinessPartner"].lower() == needle
            or supplier["Supplier"].lower() == needle
            or supplier["SupplierName"].lower() == needle
        ),
        None,
    )


def _find_material(material_id: str) -> dict[str, Any] | None:
    needle = material_id.strip().lower()
    return next(
        (
            material for material in MATERIALS
            if material["Material"].lower() == needle
            or needle in material["MaterialName"].lower()
            or needle in material["MaterialGroup"].lower()
        ),
        None,
    )


def _find_cost_center(cost_center: str) -> dict[str, Any] | None:
    needle = cost_center.strip().lower()
    return next(
        (
            cc for cc in COST_CENTERS
            if cc["CostCenter"].lower() == needle
            or cc["CostCenterName"].lower() == needle
        ),
        None,
    )


def create_purchase_order(payload: dict[str, Any]) -> dict[str, Any]:
    supplier = _find_supplier(str(payload.get("supplier_id") or payload.get("supplier") or ""))
    material = _find_material(str(payload.get("material_id") or payload.get("material") or ""))
    cost_center = _find_cost_center(str(payload.get("cost_center") or ""))
    quantity = int(payload.get("quantity") or 0)

    audit_log = []
    if not supplier:
        audit_log.append(_audit("SUPPLIER_CHECK_FAILED", "Supplier not found"))
        return _odata({"error": "Supplier not found", "audit_log": audit_log})
    audit_log.append(_audit("SUPPLIER_CHECKED", f"Supplier {supplier['BusinessPartner']} found"))

    if not material:
        audit_log.append(_audit("MATERIAL_CHECK_FAILED", "Material not found"))
        return _odata({"error": "Material not found", "audit_log": audit_log})

    inventory = next((row for row in INVENTORY if row["Material"] == material["Material"]), None)
    available = int(inventory["AvailableQuantity"]) if inventory else 0
    audit_log.append(_audit("STOCK_CHECKED", f"{available} units available for {material['Material']}"))

    if not cost_center:
        audit_log.append(_audit("COST_CENTER_CHECK_FAILED", "Cost center not found"))
        return _odata({"error": "Cost center not found", "audit_log": audit_log})
    audit_log.append(_audit("COST_CENTER_VALIDATED", f"Cost center {cost_center['CostCenter']} validated"))

    if quantity <= 0:
        audit_log.append(_audit("QUANTITY_REJECTED", "Quantity must be greater than zero"))
        return _odata({"error": "Quantity must be greater than zero", "audit_log": audit_log})

    unit_price = float(material["StandardPrice"])
    amount = round(unit_price * quantity, 2)
    workflow = "Manager Approval Required" if amount < 50000 else "Finance Approval Required"
    purchase_order = f"450000{next(_po_counter):03d}"

    record = {
        "PurchaseOrder": purchase_order,
        "CompanyCode": COMPANY_CODE,
        "Plant": PLANT,
        "Supplier": supplier["BusinessPartner"],
        "SupplierName": supplier["SupplierName"],
        "Material": material["Material"],
        "MaterialName": material["MaterialName"],
        "Quantity": quantity,
        "NetAmount": amount,
        "Currency": payload.get("currency") or material["Currency"],
        "CostCenter": cost_center["CostCenter"],
        "Status": "Pending Approval",
        "Workflow": workflow,
        "Reason": payload.get("reason") or "Demo purchase request",
        "DemoDisclaimer": "Demo environment / simulated S/4HANA APIs",
        "audit_log": audit_log + [
            _audit("PURCHASE_ORDER_CREATED", f"Purchase order {purchase_order} created"),
            _audit("APPROVAL_WORKFLOW_TRIGGERED", workflow),
        ],
    }
    PURCHASE_ORDERS.append({k: v for k, v in record.items() if k != "audit_log"})
    return _odata(record)


def validate_invoice(invoice_id: str) -> dict[str, Any]:
    invoice = next((row for row in SUPPLIER_INVOICES if row["SupplierInvoice"] == invoice_id), None)
    audit_log = []
    if not invoice:
        audit_log.append(_audit("INVOICE_VALIDATION_FAILED", f"Invoice {invoice_id} not found"))
        return _odata({"error": "Invoice not found", "audit_log": audit_log})

    audit_log.append(_audit("INVOICE_FOUND", f"Invoice {invoice_id} found"))
    audit_log.append(_audit("THREE_WAY_MATCH_CHECKED", f"Purchase order {invoice['PurchaseOrder']} matched"))
    invoice["ValidationStatus"] = "Validated"
    invoice["Status"] = "Ready for Payment"
    audit_log.append(_audit("INVOICE_VALIDATED", f"Invoice {invoice_id} validated"))
    return _odata({**invoice, "audit_log": audit_log, "DemoDisclaimer": "Demo environment / simulated S/4HANA APIs"})

