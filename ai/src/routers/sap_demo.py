# ai/src/routers/sap_demo.py
from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel
from sqlalchemy.orm import Session

from ai.src.data.db import get_db
from ai.src.integrations import sap_s4hana_mock as sap
from ai.src.platform_core.db.models import Agent, UserModel


router = APIRouter(prefix="/api/demo/sap", tags=["SAP S/4HANA Demo"])

SAP_AGENT_NAME = "SAP S/4HANA Procurement Agent"
SAP_AGENT_PROMPT = """Tu es un agent IA de démonstration connecté à un environnement simulé SAP S/4HANA.
Tu aides les équipes achats, finance et opérations à consulter les stocks, fournisseurs, centres de coûts, factures et bons de commande.

Règles :
- Ne jamais dire que tu es connecté à un vrai SAP productif.
- Dire "environnement SAP S/4HANA simulé" si l'utilisateur demande.
- Utiliser les tools SAP disponibles pour toute action.
- Ne jamais inventer un Purchase Order, fournisseur, facture ou stock sans appeler un tool.
- Pour toute création de bon de commande, afficher :
  - fournisseur
  - matériel
  - quantité
  - centre de coût
  - montant estimé
  - statut
  - workflow d'approbation
  - audit log
- Si une action est sensible, demander validation humaine.

Mention légale : Demo environment / simulated S/4HANA APIs. Ce n'est pas une intégration SAP officielle ni un connecteur certifié SAP.
"""

DEMO_PROMPT = "Crée un bon de commande pour 15 laptops Dell pour le département IT, fournisseur Dell Tunisia, centre de coût IT, avec validation manager."


class PurchaseOrderPayload(BaseModel):
    supplier_id: str
    material_id: str
    quantity: int
    cost_center: str
    currency: str = "EUR"
    reason: str | None = None


class SapAgentRequest(BaseModel):
    user_id: str
    workspace_id: str | None = None


@router.get("/suppliers")
def get_suppliers():
    return sap.get_suppliers()


@router.get("/materials")
def get_materials():
    return sap.get_materials()


@router.get("/inventory")
def get_inventory():
    return sap.get_inventory()


@router.get("/purchase-orders")
def get_purchase_orders():
    return sap.get_purchase_orders()


@router.post("/purchase-orders")
def create_purchase_order(payload: PurchaseOrderPayload):
    return sap.create_purchase_order(payload.dict())


@router.get("/invoices")
def get_supplier_invoices():
    return sap.get_supplier_invoices()


@router.post("/invoices/{invoice_id}/validate")
def validate_invoice(invoice_id: str):
    return sap.validate_invoice(invoice_id)


@router.get("/cost-centers")
def get_cost_centers():
    return sap.get_cost_centers()


@router.get("/workflows")
def get_approval_workflows():
    return sap.get_approval_workflows()


@router.get("/scenario")
def get_demo_scenario():
    return {
        "title": "SAP S/4HANA Procurement demo",
        "prompt": DEMO_PROMPT,
        "disclaimer": "Demo environment / simulated S/4HANA APIs",
    }


@router.post("/agent")
def ensure_sap_agent(payload: SapAgentRequest, request: Request, db: Session = Depends(get_db)):
    current_user = getattr(request.state, "user", {}) or {}
    roles = set((current_user.get("realm_access", {}) or {}).get("roles", []) or [])
    token_user_id = current_user.get("user_id") or current_user.get("sub")

    if payload.user_id != token_user_id and "super_admin" not in roles:
        raise HTTPException(status_code=403, detail="Cannot create SAP demo agent for another user")

    user = db.query(UserModel).filter(UserModel.id == payload.user_id).first()
    existing = (
        db.query(Agent)
        .filter(
            Agent.user_id == payload.user_id,
            Agent.name == SAP_AGENT_NAME,
            Agent.workspace_id == payload.workspace_id,
        )
        .first()
    )
    if existing:
        return {
            "id": existing.id,
            "name": existing.name,
            "prompt": DEMO_PROMPT,
            "disclaimer": "Demo environment / simulated S/4HANA APIs",
        }

    agent = Agent(
        name=SAP_AGENT_NAME,
        description="Agent de démonstration achats connecté à des APIs SAP S/4HANA simulées.",
        base_prompt=SAP_AGENT_PROMPT,
        temperature=0.2,
        workspace_id=payload.workspace_id,
        user_id=payload.user_id,
        client_id=user.client_id if user else None,
    )
    db.add(agent)
    db.commit()
    db.refresh(agent)

    return {
        "id": agent.id,
        "name": agent.name,
        "prompt": DEMO_PROMPT,
        "disclaimer": "Demo environment / simulated S/4HANA APIs",
    }

