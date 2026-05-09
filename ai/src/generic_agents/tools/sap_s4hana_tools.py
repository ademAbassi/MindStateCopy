# ai/src/generic_agents/tools/sap_s4hana_tools.py
import json
from typing import Any

from langchain_core.tools import StructuredTool
from pydantic import BaseModel, Field

from ai.src.integrations import sap_s4hana_mock as sap


def _dump(data: dict[str, Any]) -> str:
    return json.dumps(data, ensure_ascii=False, indent=2)


class EmptyInput(BaseModel):
    pass


class SapCreatePurchaseOrderInput(BaseModel):
    supplier_id: str = Field(description="Supplier business partner ID or exact supplier name, e.g. BP100001 or Dell Tunisia.")
    material_id: str = Field(description="Material ID or material keyword, e.g. MAT-001 or laptop.")
    quantity: int = Field(description="Requested quantity.")
    cost_center: str = Field(description="Cost center code or name, e.g. IT.")
    currency: str = Field(default="EUR", description="Currency, usually EUR or TND.")
    reason: str = Field(default="Equipment request for IT department", description="Business reason for the purchase order.")


class SapValidateInvoiceInput(BaseModel):
    invoice_id: str = Field(description="Supplier invoice ID, e.g. 510560002.")


def sap_get_inventory_func() -> str:
    return _dump(sap.get_inventory())


def sap_get_suppliers_func() -> str:
    return _dump(sap.get_suppliers())


def sap_get_purchase_orders_func() -> str:
    return _dump(sap.get_purchase_orders())


def sap_get_cost_centers_func() -> str:
    return _dump(sap.get_cost_centers())


def sap_create_purchase_order_func(
    supplier_id: str,
    material_id: str,
    quantity: int,
    cost_center: str,
    currency: str = "EUR",
    reason: str = "Equipment request for IT department",
) -> str:
    result = sap.create_purchase_order(
        {
            "supplier_id": supplier_id,
            "material_id": material_id,
            "quantity": quantity,
            "cost_center": cost_center,
            "currency": currency,
            "reason": reason,
        }
    )
    return _dump(result)


def sap_validate_invoice_func(invoice_id: str) -> str:
    return _dump(sap.validate_invoice(invoice_id))


sap_get_inventory_tool = StructuredTool.from_function(
    name="sap_get_inventory",
    description="Demo environment / simulated S/4HANA APIs. Get current inventory by material, plant and storage location.",
    func=sap_get_inventory_func,
    args_schema=EmptyInput,
)

sap_get_suppliers_tool = StructuredTool.from_function(
    name="sap_get_suppliers",
    description="Demo environment / simulated S/4HANA APIs. List suppliers/business partners.",
    func=sap_get_suppliers_func,
    args_schema=EmptyInput,
)

sap_get_purchase_orders_tool = StructuredTool.from_function(
    name="sap_get_purchase_orders",
    description="Demo environment / simulated S/4HANA APIs. List existing purchase orders.",
    func=sap_get_purchase_orders_func,
    args_schema=EmptyInput,
)

sap_create_purchase_order_tool = StructuredTool.from_function(
    name="sap_create_purchase_order",
    description=(
        "Demo environment / simulated S/4HANA APIs. Create a purchase order after validating supplier, "
        "material, inventory and cost center. Returns PO number, status, workflow and audit log."
    ),
    func=sap_create_purchase_order_func,
    args_schema=SapCreatePurchaseOrderInput,
)

sap_validate_invoice_tool = StructuredTool.from_function(
    name="sap_validate_invoice",
    description="Demo environment / simulated S/4HANA APIs. Validate a supplier invoice through a simulated three-way match.",
    func=sap_validate_invoice_func,
    args_schema=SapValidateInvoiceInput,
)

sap_get_cost_centers_tool = StructuredTool.from_function(
    name="sap_get_cost_centers",
    description="Demo environment / simulated S/4HANA APIs. List available company code cost centers.",
    func=sap_get_cost_centers_func,
    args_schema=EmptyInput,
)

SAP_S4HANA_TOOLS = [
    sap_get_inventory_tool,
    sap_get_suppliers_tool,
    sap_get_purchase_orders_tool,
    sap_create_purchase_order_tool,
    sap_validate_invoice_tool,
    sap_get_cost_centers_tool,
]

