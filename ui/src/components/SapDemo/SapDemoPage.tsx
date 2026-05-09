import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Boxes,
  Building2,
  CheckCircle2,
  ClipboardList,
  DatabaseZap,
  FileCheck2,
  Network,
  ShieldCheck,
  Workflow,
  ChevronDown,
  AlertCircle,
  TrendingUp,
  DollarSign,
  Users,
  Package,
} from "lucide-react";
import toast from "react-hot-toast";
import { useKeycloakUser } from "../../auth/KeycloakProvider";
import { getDefaultWorkspace } from "../../api/workspaces";
import {
  ensureSapDemoAgent,
  getSapDemoScenario,
  getSapSuppliers,
  getSapMaterials,
  getSapInventory,
  getSapPurchaseOrders,
  getSapSupplierInvoices,
  getSapCostCenters,
  getSapApprovalWorkflows,
  Supplier,
  Material,
  InventoryItem,
  PurchaseOrder,
  SupplierInvoice,
  CostCenter,
  ApprovalWorkflow,
} from "../../api/sapDemo";
import sapS4hanaLogo from "../../assets/sap-s4hana.png";
import sapPartnerLogo from "../../assets/sap-partner.png";
import "./SapDemoPage.css";

const modules = [
  { label: "Procurement", Icon: ClipboardList, detail: "Purchase Orders, suppliers, approval routing", tone: "violet" },
  { label: "Inventory", Icon: Boxes, detail: "Plant TN01, stock levels, reservations", tone: "blue" },
  { label: "Supplier Invoices", Icon: FileCheck2, detail: "Invoice validation and three-way match", tone: "amber" },
  { label: "Cost Centers", Icon: Building2, detail: "IT, Finance, Procurement, Operations", tone: "emerald" },
  { label: "Approval Workflow", Icon: Workflow, detail: "Manager and finance approval simulation", tone: "pink" },
];

const SapDemoPage: React.FC = () => {
  console.log("SAP Demo Page Version: 1.0.2 - Buttons Fix Applied");
  const navigate = useNavigate();
  const { userId } = useKeycloakUser();
  const [workspaceId, setWorkspaceId] = useState<string | null>(null);
  const [scenario, setScenario] = useState<string>(
    "Crée un bon de commande pour 15 laptops Dell pour le département IT, fournisseur Dell Tunisia, centre de coût IT, avec validation manager."
  );
  const [opening, setOpening] = useState(false);

  // Data states
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [materials, setMaterials] = useState<Material[]>([]);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrder[]>([]);
  const [invoices, setInvoices] = useState<SupplierInvoice[]>([]);
  const [costCenters, setCostCenters] = useState<CostCenter[]>([]);
  const [workflows, setWorkflows] = useState<ApprovalWorkflow[]>([]);

  // UI states
  const [expandedSection, setExpandedSection] = useState<string | null>("overview");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!userId) return;
    getDefaultWorkspace(userId)
      .then((workspace) => setWorkspaceId(workspace?.id || null))
      .catch(() => setWorkspaceId(null));
    getSapDemoScenario()
      .then((data) => data?.prompt && setScenario(data.prompt))
      .catch(() => undefined);
  }, [userId]);

  const loadSapData = async () => {
    setLoading(true);
    try {
      const [suppliersRes, materialsRes, inventoryRes, posRes, invoicesRes, ccRes, workflowsRes] =
        await Promise.all([
          getSapSuppliers(),
          getSapMaterials(),
          getSapInventory(),
          getSapPurchaseOrders(),
          getSapSupplierInvoices(),
          getSapCostCenters(),
          getSapApprovalWorkflows(),
        ]);

      setSuppliers(suppliersRes.d.results);
      setMaterials(materialsRes.d.results);
      setInventory(inventoryRes.d.results);
      setPurchaseOrders(posRes.d.results);
      setInvoices(invoicesRes.d.results);
      setCostCenters(ccRes.d.results);
      setWorkflows(workflowsRes.d.results);
    } catch (error: any) {
      const msg = error?.response?.data?.detail || error?.message || "Erreur inconnue";
      toast.error(`Erreur lors du chargement des données SAP: ${msg}`);
      console.error("SAP Data Load Error:", error);
    } finally {
      setLoading(false);
    }
  };

  const openAgent = async () => {
    if (!userId) {
      toast.error("Utilisateur introuvable.");
      return;
    }
    setOpening(true);
    try {
      const agent = await ensureSapDemoAgent(userId, workspaceId);
      navigate("/convers", {
        state: {
          agentId: String(agent.id),
          prompt: scenario,
          workspaceId,
          workspaceFiles: false,
        },
      });
    } catch (error: any) {
      toast.error(error?.message || "Impossible d'ouvrir l'agent SAP de démo.");
    } finally {
      setOpening(false);
    }
  };

  const toggleSection = (section: string) => {
    setExpandedSection(expandedSection === section ? null : section);
  };

  return (
    <div className="sap-demo-page">
      {/* SAP Logos Band — top */}
      <section className="sap-demo-logos">
        <div className="sap-demo-logos__container">
          <div className="sap-demo-logo-item">
            <img src={sapS4hanaLogo} alt="SAP S/4HANA Logo" className="sap-demo-logo" />
          </div>
          <div className="sap-demo-logo-item">
            <img src={sapPartnerLogo} alt="SAP Partner Logo" className="sap-demo-logo" />
          </div>
        </div>
      </section>

      <section className="sap-demo-hero">
        <div className="sap-demo-hero__content">
          <div className="sap-demo-eyebrow">
            <DatabaseZap size={16} />
            Connected to SAP S/4HANA Demo Environment
          </div>
          <h1>S/4HANA Demo Environment</h1>
          <p>
            Une simulation enterprise réaliste pour démontrer des workflows achats, stocks, factures
            fournisseurs et validations, sans licence SAP réelle.
          </p>
          <div className="sap-demo-actions">
            <button className="sap-demo-primary" onClick={openAgent} disabled={opening}>
              <Network size={18} />
              {opening ? "Ouverture..." : "Open SAP Procurement Agent"}
            </button>
            <span className="sap-demo-status">
              <CheckCircle2 size={16} />
              Mock OData API
            </span>
          </div>
        </div>
        <div className="sap-demo-panel" aria-label="SAP demo technical summary">
          <div className="sap-demo-panel__header">
            <ShieldCheck size={20} />
            <span>Demo environment / simulated S/4HANA APIs</span>
          </div>
          <div className="sap-demo-kpis">
            <div>
              <strong>MS01</strong>
              <span>Company code</span>
            </div>
            <div>
              <strong>TN01</strong>
              <span>Plant</span>
            </div>
            <div>
              <strong>OData-like</strong>
              <span>API style</span>
            </div>
          </div>
          <div className="sap-demo-scenario">
            <span>Scénario prêt</span>
            <p>{scenario}</p>
          </div>
        </div>
      </section>

      <section className="sap-demo-grid">
        {modules.map(({ label, detail, Icon, tone }) => (
          <article className={`sap-demo-module sap-demo-module--${tone}`} key={label}>
            <div className="sap-demo-module__icon">
              <Icon size={22} />
            </div>
            <h2>{label}</h2>
            <p>{detail}</p>
          </article>
        ))}
      </section>

      {/* Data Explorer Section */}
      <section className="sap-demo-explorer">
        <div className="sap-demo-explorer__header">
          <div className="sap-demo-explorer__title">
            <DatabaseZap size={22} />
            <div>
              <h2>SAP Data Explorer</h2>
              <span>Inspectez les entités OData simulées en un clic</span>
            </div>
          </div>
          <button
            className="sap-demo-load-btn"
            onClick={loadSapData}
            disabled={loading}
          >
            <TrendingUp size={16} />
            {loading ? "Chargement..." : "Charger les données"}
          </button>
        </div>

        {suppliers.length === 0 && materials.length === 0 && purchaseOrders.length === 0 && !loading && (
          <div className="sap-demo-explorer__empty">
            <DollarSign size={28} />
            <div>
              <strong>Aucune donnée chargée</strong>
              <p>Cliquez sur « Charger les données » pour récupérer fournisseurs, matériaux, stocks, BC, factures et workflows depuis l'API mock.</p>
            </div>
          </div>
        )}

        {/* Suppliers */}
        <div className="sap-demo-expandable">
          <button
            className="sap-demo-expandable__header"
            onClick={() => toggleSection("suppliers")}
          >
            <Users size={18} />
            <span>Fournisseurs ({suppliers.length})</span>
            <ChevronDown
              size={18}
              style={{
                transform:
                  expandedSection === "suppliers" ? "rotate(180deg)" : "rotate(0deg)",
                transition: "transform 0.2s",
              }}
            />
          </button>
          {expandedSection === "suppliers" && suppliers.length > 0 && (
            <div className="sap-demo-expandable__content">
              <table className="sap-demo-table">
                <thead>
                  <tr>
                    <th>Fournisseur</th>
                    <th>Pays</th>
                    <th>Devise</th>
                    <th>Conditions</th>
                    <th>Risque</th>
                  </tr>
                </thead>
                <tbody>
                  {suppliers.map((sup) => (
                    <tr key={sup.BusinessPartner}>
                      <td>{sup.SupplierName}</td>
                      <td>{sup.Country}</td>
                      <td>{sup.Currency}</td>
                      <td>{sup.PaymentTerms}</td>
                      <td>
                        <span
                          className={`sap-demo-badge sap-demo-badge--${sup.RiskLevel.toLowerCase()}`}
                        >
                          {sup.RiskLevel}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Materials */}
        <div className="sap-demo-expandable">
          <button
            className="sap-demo-expandable__header"
            onClick={() => toggleSection("materials")}
          >
            <Package size={18} />
            <span>Matériaux ({materials.length})</span>
            <ChevronDown
              size={18}
              style={{
                transform:
                  expandedSection === "materials" ? "rotate(180deg)" : "rotate(0deg)",
                transition: "transform 0.2s",
              }}
            />
          </button>
          {expandedSection === "materials" && materials.length > 0 && (
            <div className="sap-demo-expandable__content">
              <table className="sap-demo-table">
                <thead>
                  <tr>
                    <th>Matériau</th>
                    <th>Groupe</th>
                    <th>Prix Std.</th>
                    <th>Devise</th>
                    <th>Unité</th>
                  </tr>
                </thead>
                <tbody>
                  {materials.map((mat) => (
                    <tr key={mat.Material}>
                      <td>{mat.MaterialName}</td>
                      <td>{mat.MaterialGroup}</td>
                      <td>{mat.StandardPrice.toFixed(2)}</td>
                      <td>{mat.Currency}</td>
                      <td>{mat.BaseUnit}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Inventory */}
        <div className="sap-demo-expandable">
          <button
            className="sap-demo-expandable__header"
            onClick={() => toggleSection("inventory")}
          >
            <Boxes size={18} />
            <span>Stocks ({inventory.length})</span>
            <ChevronDown
              size={18}
              style={{
                transform:
                  expandedSection === "inventory" ? "rotate(180deg)" : "rotate(0deg)",
                transition: "transform 0.2s",
              }}
            />
          </button>
          {expandedSection === "inventory" && inventory.length > 0 && (
            <div className="sap-demo-expandable__content">
              <table className="sap-demo-table">
                <thead>
                  <tr>
                    <th>Matériau</th>
                    <th>Localisation</th>
                    <th>Disponible</th>
                    <th>Réservé</th>
                    <th>Unité</th>
                  </tr>
                </thead>
                <tbody>
                  {inventory.map((inv) => (
                    <tr key={`${inv.Material}-${inv.StorageLocation}`}>
                      <td>{inv.MaterialName || inv.Material}</td>
                      <td>{inv.StorageLocation}</td>
                      <td>{inv.AvailableQuantity}</td>
                      <td>{inv.ReservedQuantity}</td>
                      <td>{inv.BaseUnit}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Purchase Orders */}
        <div className="sap-demo-expandable">
          <button
            className="sap-demo-expandable__header"
            onClick={() => toggleSection("purchaseorders")}
          >
            <ClipboardList size={18} />
            <span>Bons de Commande ({purchaseOrders.length})</span>
            <ChevronDown
              size={18}
              style={{
                transform:
                  expandedSection === "purchaseorders" ? "rotate(180deg)" : "rotate(0deg)",
                transition: "transform 0.2s",
              }}
            />
          </button>
          {expandedSection === "purchaseorders" && purchaseOrders.length > 0 && (
            <div className="sap-demo-expandable__content">
              <table className="sap-demo-table">
                <thead>
                  <tr>
                    <th>BC</th>
                    <th>Fournisseur</th>
                    <th>Matériau</th>
                    <th>Quantité</th>
                    <th>Montant</th>
                    <th>Statut</th>
                  </tr>
                </thead>
                <tbody>
                  {purchaseOrders.map((po) => (
                    <tr key={po.PurchaseOrder}>
                      <td className="sap-demo-mono">{po.PurchaseOrder}</td>
                      <td>{po.SupplierName}</td>
                      <td>{po.MaterialName}</td>
                      <td>{po.Quantity}</td>
                      <td>
                        {po.NetAmount.toFixed(2)} {po.Currency}
                      </td>
                      <td>
                        <span
                          className={`sap-demo-badge sap-demo-badge--${po.Status.toLowerCase().replace(/ /g, "-")}`}
                        >
                          {po.Status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Supplier Invoices */}
        <div className="sap-demo-expandable">
          <button
            className="sap-demo-expandable__header"
            onClick={() => toggleSection("invoices")}
          >
            <FileCheck2 size={18} />
            <span>Factures Fournisseurs ({invoices.length})</span>
            <ChevronDown
              size={18}
              style={{
                transform:
                  expandedSection === "invoices" ? "rotate(180deg)" : "rotate(0deg)",
                transition: "transform 0.2s",
              }}
            />
          </button>
          {expandedSection === "invoices" && invoices.length > 0 && (
            <div className="sap-demo-expandable__content">
              <table className="sap-demo-table">
                <thead>
                  <tr>
                    <th>Facture</th>
                    <th>BC</th>
                    <th>Fournisseur</th>
                    <th>Montant</th>
                    <th>Statut</th>
                    <th>Validation</th>
                  </tr>
                </thead>
                <tbody>
                  {invoices.map((inv) => (
                    <tr key={inv.SupplierInvoice}>
                      <td className="sap-demo-mono">{inv.SupplierInvoice}</td>
                      <td className="sap-demo-mono">{inv.PurchaseOrder}</td>
                      <td>{inv.SupplierName}</td>
                      <td>
                        {inv.GrossAmount.toFixed(2)} {inv.Currency}
                      </td>
                      <td>
                        <span
                          className={`sap-demo-badge sap-demo-badge--${inv.Status.toLowerCase()}`}
                        >
                          {inv.Status}
                        </span>
                      </td>
                      <td>
                        <span
                          className={`sap-demo-badge sap-demo-badge--${inv.ValidationStatus.toLowerCase().replace(/ /g, "-")}`}
                        >
                          {inv.ValidationStatus}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Cost Centers */}
        <div className="sap-demo-expandable">
          <button
            className="sap-demo-expandable__header"
            onClick={() => toggleSection("costcenters")}
          >
            <Building2 size={18} />
            <span>Centres de Coûts ({costCenters.length})</span>
            <ChevronDown
              size={18}
              style={{
                transform:
                  expandedSection === "costcenters" ? "rotate(180deg)" : "rotate(0deg)",
                transition: "transform 0.2s",
              }}
            />
          </button>
          {expandedSection === "costcenters" && costCenters.length > 0 && (
            <div className="sap-demo-expandable__content">
              <table className="sap-demo-table">
                <thead>
                  <tr>
                    <th>Code</th>
                    <th>Nom</th>
                    <th>Responsable</th>
                  </tr>
                </thead>
                <tbody>
                  {costCenters.map((cc) => (
                    <tr key={cc.CostCenter}>
                      <td className="sap-demo-mono">{cc.CostCenter}</td>
                      <td>{cc.CostCenterName}</td>
                      <td>{cc.Manager}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Approval Workflows */}
        <div className="sap-demo-expandable">
          <button
            className="sap-demo-expandable__header"
            onClick={() => toggleSection("workflows")}
          >
            <Workflow size={18} />
            <span>Workflows d'Approbation ({workflows.length})</span>
            <ChevronDown
              size={18}
              style={{
                transform:
                  expandedSection === "workflows" ? "rotate(180deg)" : "rotate(0deg)",
                transition: "transform 0.2s",
              }}
            />
          </button>
          {expandedSection === "workflows" && workflows.length > 0 && (
            <div className="sap-demo-expandable__content">
              <table className="sap-demo-table">
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Nom</th>
                    <th>Objet</th>
                    <th>Seuil</th>
                    <th>Devise</th>
                  </tr>
                </thead>
                <tbody>
                  {workflows.map((wf) => (
                    <tr key={wf.WorkflowId}>
                      <td className="sap-demo-mono">{wf.WorkflowId}</td>
                      <td>{wf.Name}</td>
                      <td>{wf.Object}</td>
                      <td>{wf.Threshold.toFixed(2)}</td>
                      <td>{wf.Currency}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      <section className="sap-demo-disclaimer">
        <AlertCircle size={18} />
        <div>
          <strong>Important :</strong> cette page ne présente pas une intégration SAP officielle ni
          un connecteur certifié SAP. Elle utilise uniquement des APIs simulées pour une démo
          commerciale.
        </div>
      </section>
    </div>
  );
};

export default SapDemoPage;
