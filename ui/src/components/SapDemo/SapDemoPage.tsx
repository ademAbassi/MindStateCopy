import React, { useEffect, useMemo, useRef, useState } from "react";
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
  DollarSign,
  Users,
  Package,
  Search,
  RefreshCw,
  Sparkles,
  ShieldAlert,
  GitCompare,
  Wallet,
  Loader2,
  CircleDot,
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
  validateSapInvoice,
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

type SectionKey =
  | "suppliers"
  | "materials"
  | "inventory"
  | "purchaseorders"
  | "invoices"
  | "costcenters"
  | "workflows";

const modules: { label: string; Icon: any; detail: string; tone: string; sectionKey: SectionKey }[] = [
  { label: "Procurement", Icon: ClipboardList, detail: "Purchase Orders, suppliers, approval routing", tone: "violet", sectionKey: "purchaseorders" },
  { label: "Inventory", Icon: Boxes, detail: "Plant TN01, stock levels, reservations", tone: "blue", sectionKey: "inventory" },
  { label: "Supplier Invoices", Icon: FileCheck2, detail: "Invoice validation and three-way match", tone: "amber", sectionKey: "invoices" },
  { label: "Cost Centers", Icon: Building2, detail: "IT, Finance, Procurement, Operations", tone: "emerald", sectionKey: "costcenters" },
  { label: "Approval Workflow", Icon: Workflow, detail: "Manager and finance approval simulation", tone: "pink", sectionKey: "workflows" },
];

interface AiPreset {
  key: string;
  label: string;
  Icon: any;
  prompt: string;
  tone: string;
}

const aiPresets: AiPreset[] = [
  {
    key: "po",
    label: "Bon de commande IT",
    Icon: ClipboardList,
    tone: "violet",
    prompt:
      "Crée un bon de commande pour 15 laptops Dell pour le département IT, fournisseur Dell Tunisia, centre de coût IT, avec validation manager.",
  },
  {
    key: "audit",
    label: "Audit fournisseurs à risque",
    Icon: ShieldAlert,
    tone: "amber",
    prompt:
      "Audit les fournisseurs au risque élevé. Liste-les, donne leur volume de BC actifs et propose un plan de mitigation court.",
  },
  {
    key: "match",
    label: "Three-way match factures",
    Icon: GitCompare,
    tone: "blue",
    prompt:
      "Identifie les factures fournisseurs en statut Pending et lance le rapprochement 3-way match avec les bons de commande, les stocks et les centres de coût.",
  },
  {
    key: "saving",
    label: "Optimisation des prix",
    Icon: Wallet,
    tone: "emerald",
    prompt:
      "Compare les prix unitaires des matériaux les plus achetés sur les BC récents et propose des économies par renégociation fournisseur.",
  },
];

const DEFAULT_SCENARIO = aiPresets[0].prompt;

const SapDemoPage: React.FC = () => {
  const navigate = useNavigate();
  const { userId } = useKeycloakUser();
  const [workspaceId, setWorkspaceId] = useState<string | null>(null);
  const [scenario, setScenario] = useState<string>(DEFAULT_SCENARIO);
  const [activePreset, setActivePreset] = useState<string>(aiPresets[0].key);
  const [opening, setOpening] = useState(false);

  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [materials, setMaterials] = useState<Material[]>([]);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrder[]>([]);
  const [invoices, setInvoices] = useState<SupplierInvoice[]>([]);
  const [costCenters, setCostCenters] = useState<CostCenter[]>([]);
  const [workflows, setWorkflows] = useState<ApprovalWorkflow[]>([]);

  const [expandedSection, setExpandedSection] = useState<SectionKey | null>(null);
  const [loading, setLoading] = useState(false);
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false);
  const [tableSearch, setTableSearch] = useState<Record<SectionKey, string>>({
    suppliers: "",
    materials: "",
    inventory: "",
    purchaseorders: "",
    invoices: "",
    costcenters: "",
    workflows: "",
  });
  const [validatingIds, setValidatingIds] = useState<Set<string>>(new Set());

  const sectionRefs = useRef<Record<SectionKey, HTMLDivElement | null>>({
    suppliers: null,
    materials: null,
    inventory: null,
    purchaseorders: null,
    invoices: null,
    costcenters: null,
    workflows: null,
  });

  useEffect(() => {
    if (!userId) return;
    getDefaultWorkspace(userId)
      .then((workspace) => setWorkspaceId(workspace?.id || null))
      .catch(() => setWorkspaceId(null));
    getSapDemoScenario()
      .then((data) => {
        if (data?.prompt) {
          setScenario(data.prompt);
          const match = aiPresets.find((p) => p.prompt === data.prompt);
          setActivePreset(match?.key ?? "");
        }
      })
      .catch(() => undefined);
  }, [userId]);

  const loadSapData = async (silent = false) => {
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
      setHasLoadedOnce(true);
    } catch (error: any) {
      const msg = error?.response?.data?.detail || error?.message || "Erreur inconnue";
      if (!silent) toast.error(`Erreur lors du chargement des données SAP: ${msg}`);
      console.error("SAP Data Load Error:", error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSapData(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const openAgent = async () => {
    if (!userId) {
      toast.error("Utilisateur introuvable.");
      return;
    }
    if (!scenario.trim()) {
      toast.error("Décrivez un scénario avant de lancer l'agent.");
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

  const selectPreset = (preset: AiPreset) => {
    setActivePreset(preset.key);
    setScenario(preset.prompt);
  };

  const toggleSection = (section: SectionKey) => {
    setExpandedSection((curr) => (curr === section ? null : section));
  };

  const focusSection = (section: SectionKey) => {
    setExpandedSection(section);
    requestAnimationFrame(() => {
      sectionRefs.current[section]?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  };

  const setSectionSearch = (section: SectionKey, value: string) => {
    setTableSearch((prev) => ({ ...prev, [section]: value }));
  };

  const validateInvoice = async (invoiceId: string) => {
    setValidatingIds((prev) => {
      const next = new Set(prev);
      next.add(invoiceId);
      return next;
    });
    try {
      await validateSapInvoice(invoiceId);
      setInvoices((prev) =>
        prev.map((inv) =>
          inv.SupplierInvoice === invoiceId
            ? { ...inv, ValidationStatus: "Validated", Status: "Posted" }
            : inv,
        ),
      );
      toast.success(`Facture ${invoiceId} validée`);
    } catch (error: any) {
      const msg = error?.response?.data?.detail || error?.message || "Erreur";
      toast.error(`Validation impossible : ${msg}`);
    } finally {
      setValidatingIds((prev) => {
        const next = new Set(prev);
        next.delete(invoiceId);
        return next;
      });
    }
  };

  const kpis = useMemo(() => {
    const openStatuses = new Set(["Pending Approval", "Pending"]);
    const openPOs = purchaseOrders.filter((po) => openStatuses.has(po.Status));
    const totalSpend = purchaseOrders.reduce((sum, po) => sum + (po.NetAmount || 0), 0);
    const pendingInvoices = invoices.filter(
      (inv) => inv.Status === "Pending" || inv.ValidationStatus === "Pending",
    );
    const highRiskSuppliers = suppliers.filter((s) => s.RiskLevel === "High");
    return {
      suppliers: suppliers.length,
      openPOs: openPOs.length,
      totalSpend,
      pendingInvoices: pendingInvoices.length,
      highRiskSuppliers: highRiskSuppliers.length,
    };
  }, [suppliers, purchaseOrders, invoices]);

  const matchesSearch = (q: string, ...fields: (string | number | undefined)[]) => {
    const query = q.trim().toLowerCase();
    if (!query) return true;
    return fields.some((f) => String(f ?? "").toLowerCase().includes(query));
  };

  const filteredSuppliers = useMemo(
    () =>
      suppliers.filter((s) =>
        matchesSearch(tableSearch.suppliers, s.SupplierName, s.Country, s.PaymentTerms, s.RiskLevel),
      ),
    [suppliers, tableSearch.suppliers],
  );
  const filteredMaterials = useMemo(
    () =>
      materials.filter((m) =>
        matchesSearch(tableSearch.materials, m.MaterialName, m.MaterialGroup, m.BaseUnit),
      ),
    [materials, tableSearch.materials],
  );
  const filteredInventory = useMemo(
    () =>
      inventory.filter((i) =>
        matchesSearch(tableSearch.inventory, i.MaterialName, i.Material, i.StorageLocation),
      ),
    [inventory, tableSearch.inventory],
  );
  const filteredPOs = useMemo(
    () =>
      purchaseOrders.filter((po) =>
        matchesSearch(
          tableSearch.purchaseorders,
          po.PurchaseOrder,
          po.SupplierName,
          po.MaterialName,
          po.Status,
        ),
      ),
    [purchaseOrders, tableSearch.purchaseorders],
  );
  const filteredInvoices = useMemo(
    () =>
      invoices.filter((inv) =>
        matchesSearch(
          tableSearch.invoices,
          inv.SupplierInvoice,
          inv.PurchaseOrder,
          inv.SupplierName,
          inv.Status,
          inv.ValidationStatus,
        ),
      ),
    [invoices, tableSearch.invoices],
  );
  const filteredCostCenters = useMemo(
    () =>
      costCenters.filter((cc) =>
        matchesSearch(tableSearch.costcenters, cc.CostCenter, cc.CostCenterName, cc.Manager),
      ),
    [costCenters, tableSearch.costcenters],
  );
  const filteredWorkflows = useMemo(
    () =>
      workflows.filter((wf) =>
        matchesSearch(tableSearch.workflows, wf.WorkflowId, wf.Name, wf.Object),
      ),
    [workflows, tableSearch.workflows],
  );

  const formatCurrency = (amount: number, currency = "EUR") => {
    try {
      return new Intl.NumberFormat("fr-FR", {
        style: "currency",
        currency,
        maximumFractionDigits: 0,
      }).format(amount);
    } catch {
      return `${amount.toFixed(2)} ${currency}`;
    }
  };

  const renderSectionSearch = (section: SectionKey, placeholder: string) => (
    <div className="sap-demo-search">
      <Search size={14} />
      <input
        type="text"
        placeholder={placeholder}
        value={tableSearch[section]}
        onChange={(e) => setSectionSearch(section, e.target.value)}
      />
    </div>
  );

  return (
    <div className="sap-demo-page">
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
            <button
              className="sap-demo-primary"
              onClick={openAgent}
              disabled={opening || !scenario.trim()}
            >
              {opening ? <Loader2 size={18} className="sap-demo-spin" /> : <Network size={18} />}
              {opening ? "Ouverture..." : "Lancer l'agent IA"}
            </button>
            <span className="sap-demo-status">
              <CheckCircle2 size={16} />
              Mock OData API
            </span>
          </div>

          <ul className="sap-demo-highlights">
            <li>
              <CheckCircle2 size={14} />
              <span>7 entités OData simulées — fournisseurs, matériaux, stocks, bons de commande, factures, centres de coût, workflows</span>
            </li>
            <li>
              <CheckCircle2 size={14} />
              <span>Three-way match et workflows d'approbation à 2 niveaux conformes à la logique SAP</span>
            </li>
            <li>
              <CheckCircle2 size={14} />
              <span>Données 100% locales — aucune licence SAP, aucune connexion externe</span>
            </li>
          </ul>
        </div>

        <div className="sap-demo-panel" aria-label="SAP demo technical summary">
          <div className="sap-demo-panel__header">
            <ShieldCheck size={20} />
            <span>Environnement / APIs S/4HANA simulées</span>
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
            <div className="sap-demo-scenario__head">
              <Sparkles size={14} />
              <span>Scénario IA — éditable</span>
            </div>
            <textarea
              className="sap-demo-scenario__input"
              value={scenario}
              rows={4}
              onChange={(e) => {
                setScenario(e.target.value);
                setActivePreset("");
              }}
              placeholder="Décrivez ce que vous voulez que l'agent fasse sur les données SAP simulées…"
            />
            <div className="sap-demo-presets">
              {aiPresets.map((preset) => {
                const Icon = preset.Icon;
                const isActive = activePreset === preset.key;
                return (
                  <button
                    type="button"
                    key={preset.key}
                    className={`sap-demo-preset sap-demo-preset--${preset.tone} ${isActive ? "is-active" : ""}`}
                    onClick={() => selectPreset(preset)}
                    title={preset.prompt}
                  >
                    <Icon size={13} />
                    <span>{preset.label}</span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              className="sap-demo-scenario__run"
              onClick={openAgent}
              disabled={opening || !scenario.trim()}
            >
              {opening ? (
                <Loader2 size={16} className="sap-demo-spin" />
              ) : (
                <Sparkles size={16} />
              )}
              <span>{opening ? "Ouverture du chat…" : "Exécuter ce scénario"}</span>
            </button>
          </div>
        </div>
      </section>

      <section className="sap-demo-livekpis" aria-label="Indicateurs en temps réel">
        <div className="sap-demo-livekpi sap-demo-livekpi--violet">
          <div className="sap-demo-livekpi__icon"><Users size={18} /></div>
          <div className="sap-demo-livekpi__body">
            <span className="sap-demo-livekpi__label">Fournisseurs</span>
            <strong>{kpis.suppliers}</strong>
            {kpis.highRiskSuppliers > 0 && (
              <em className="sap-demo-livekpi__hint">
                <ShieldAlert size={11} /> {kpis.highRiskSuppliers} à risque
              </em>
            )}
          </div>
        </div>
        <div className="sap-demo-livekpi sap-demo-livekpi--blue">
          <div className="sap-demo-livekpi__icon"><ClipboardList size={18} /></div>
          <div className="sap-demo-livekpi__body">
            <span className="sap-demo-livekpi__label">BC en attente</span>
            <strong>{kpis.openPOs}</strong>
            <em className="sap-demo-livekpi__hint">
              <CircleDot size={11} /> {purchaseOrders.length} total
            </em>
          </div>
        </div>
        <div className="sap-demo-livekpi sap-demo-livekpi--emerald">
          <div className="sap-demo-livekpi__icon"><Wallet size={18} /></div>
          <div className="sap-demo-livekpi__body">
            <span className="sap-demo-livekpi__label">Volume BC</span>
            <strong>{formatCurrency(kpis.totalSpend)}</strong>
            <em className="sap-demo-livekpi__hint">cumulé sur les BC</em>
          </div>
        </div>
        <div className="sap-demo-livekpi sap-demo-livekpi--amber">
          <div className="sap-demo-livekpi__icon"><FileCheck2 size={18} /></div>
          <div className="sap-demo-livekpi__body">
            <span className="sap-demo-livekpi__label">Factures en attente</span>
            <strong>{kpis.pendingInvoices}</strong>
            <em className="sap-demo-livekpi__hint">à valider</em>
          </div>
        </div>
      </section>

      <section className="sap-demo-grid">
        {modules.map(({ label, detail, Icon, tone, sectionKey }) => (
          <button
            type="button"
            key={label}
            className={`sap-demo-module sap-demo-module--${tone}`}
            onClick={() => focusSection(sectionKey)}
            aria-label={`Ouvrir la section ${label}`}
          >
            <div className="sap-demo-module__icon">
              <Icon size={22} />
            </div>
            <h2>{label}</h2>
            <p>{detail}</p>
            <span className="sap-demo-module__cta">Explorer →</span>
          </button>
        ))}
      </section>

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
            onClick={() => loadSapData(false)}
            disabled={loading}
          >
            <RefreshCw size={16} className={loading ? "sap-demo-spin" : ""} />
            {loading ? "Synchronisation..." : "Rafraîchir"}
          </button>
        </div>

        {!hasLoadedOnce && loading && (
          <div className="sap-demo-explorer__loading">
            <Loader2 size={22} className="sap-demo-spin" />
            <span>Synchronisation des entités SAP…</span>
          </div>
        )}

        {hasLoadedOnce && suppliers.length === 0 && (
          <div className="sap-demo-explorer__empty">
            <DollarSign size={28} />
            <div>
              <strong>Aucune donnée chargée</strong>
              <p>L'API mock n'a renvoyé aucune entité. Cliquez sur « Rafraîchir » pour réessayer.</p>
            </div>
          </div>
        )}

        <div
          className="sap-demo-expandable"
          ref={(el) => {
            sectionRefs.current.suppliers = el;
          }}
        >
          <button className="sap-demo-expandable__header" onClick={() => toggleSection("suppliers")}>
            <Users size={18} />
            <span>Fournisseurs ({suppliers.length})</span>
            <ChevronDown
              size={18}
              style={{
                transform: expandedSection === "suppliers" ? "rotate(180deg)" : "rotate(0deg)",
                transition: "transform 0.2s",
              }}
            />
          </button>
          {expandedSection === "suppliers" && suppliers.length > 0 && (
            <div className="sap-demo-expandable__content">
              {renderSectionSearch("suppliers", "Rechercher un fournisseur, pays, risque…")}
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
                  {filteredSuppliers.map((sup, idx) => (
                    <tr key={sup.BusinessPartner} style={{ ["--idx" as any]: idx }}>
                      <td>{sup.SupplierName}</td>
                      <td>{sup.Country}</td>
                      <td>{sup.Currency}</td>
                      <td>{sup.PaymentTerms}</td>
                      <td>
                        <span className={`sap-demo-badge sap-demo-badge--${sup.RiskLevel.toLowerCase()}`}>
                          {sup.RiskLevel}
                        </span>
                      </td>
                    </tr>
                  ))}
                  {filteredSuppliers.length === 0 && (
                    <tr>
                      <td colSpan={5} className="sap-demo-empty-row">Aucun résultat</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div
          className="sap-demo-expandable"
          ref={(el) => {
            sectionRefs.current.materials = el;
          }}
        >
          <button className="sap-demo-expandable__header" onClick={() => toggleSection("materials")}>
            <Package size={18} />
            <span>Matériaux ({materials.length})</span>
            <ChevronDown
              size={18}
              style={{
                transform: expandedSection === "materials" ? "rotate(180deg)" : "rotate(0deg)",
                transition: "transform 0.2s",
              }}
            />
          </button>
          {expandedSection === "materials" && materials.length > 0 && (
            <div className="sap-demo-expandable__content">
              {renderSectionSearch("materials", "Rechercher un matériau, groupe, unité…")}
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
                  {filteredMaterials.map((mat, idx) => (
                    <tr key={mat.Material} style={{ ["--idx" as any]: idx }}>
                      <td>{mat.MaterialName}</td>
                      <td>{mat.MaterialGroup}</td>
                      <td>{mat.StandardPrice.toFixed(2)}</td>
                      <td>{mat.Currency}</td>
                      <td>{mat.BaseUnit}</td>
                    </tr>
                  ))}
                  {filteredMaterials.length === 0 && (
                    <tr>
                      <td colSpan={5} className="sap-demo-empty-row">Aucun résultat</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div
          className="sap-demo-expandable"
          ref={(el) => {
            sectionRefs.current.inventory = el;
          }}
        >
          <button className="sap-demo-expandable__header" onClick={() => toggleSection("inventory")}>
            <Boxes size={18} />
            <span>Stocks ({inventory.length})</span>
            <ChevronDown
              size={18}
              style={{
                transform: expandedSection === "inventory" ? "rotate(180deg)" : "rotate(0deg)",
                transition: "transform 0.2s",
              }}
            />
          </button>
          {expandedSection === "inventory" && inventory.length > 0 && (
            <div className="sap-demo-expandable__content">
              {renderSectionSearch("inventory", "Rechercher un matériau, emplacement…")}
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
                  {filteredInventory.map((inv, idx) => (
                    <tr
                      key={`${inv.Material}-${inv.StorageLocation}`}
                      style={{ ["--idx" as any]: idx }}
                    >
                      <td>{inv.MaterialName || inv.Material}</td>
                      <td>{inv.StorageLocation}</td>
                      <td>{inv.AvailableQuantity}</td>
                      <td>{inv.ReservedQuantity}</td>
                      <td>{inv.BaseUnit}</td>
                    </tr>
                  ))}
                  {filteredInventory.length === 0 && (
                    <tr>
                      <td colSpan={5} className="sap-demo-empty-row">Aucun résultat</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div
          className="sap-demo-expandable"
          ref={(el) => {
            sectionRefs.current.purchaseorders = el;
          }}
        >
          <button className="sap-demo-expandable__header" onClick={() => toggleSection("purchaseorders")}>
            <ClipboardList size={18} />
            <span>Bons de Commande ({purchaseOrders.length})</span>
            <ChevronDown
              size={18}
              style={{
                transform: expandedSection === "purchaseorders" ? "rotate(180deg)" : "rotate(0deg)",
                transition: "transform 0.2s",
              }}
            />
          </button>
          {expandedSection === "purchaseorders" && purchaseOrders.length > 0 && (
            <div className="sap-demo-expandable__content">
              {renderSectionSearch("purchaseorders", "Rechercher un BC, fournisseur, statut…")}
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
                  {filteredPOs.map((po, idx) => (
                    <tr key={po.PurchaseOrder} style={{ ["--idx" as any]: idx }}>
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
                  {filteredPOs.length === 0 && (
                    <tr>
                      <td colSpan={6} className="sap-demo-empty-row">Aucun résultat</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div
          className="sap-demo-expandable"
          ref={(el) => {
            sectionRefs.current.invoices = el;
          }}
        >
          <button className="sap-demo-expandable__header" onClick={() => toggleSection("invoices")}>
            <FileCheck2 size={18} />
            <span>Factures Fournisseurs ({invoices.length})</span>
            <ChevronDown
              size={18}
              style={{
                transform: expandedSection === "invoices" ? "rotate(180deg)" : "rotate(0deg)",
                transition: "transform 0.2s",
              }}
            />
          </button>
          {expandedSection === "invoices" && invoices.length > 0 && (
            <div className="sap-demo-expandable__content">
              {renderSectionSearch("invoices", "Rechercher une facture, BC, fournisseur…")}
              <table className="sap-demo-table">
                <thead>
                  <tr>
                    <th>Facture</th>
                    <th>BC</th>
                    <th>Fournisseur</th>
                    <th>Montant</th>
                    <th>Statut</th>
                    <th>Validation</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {filteredInvoices.map((inv, idx) => {
                    const isValidating = validatingIds.has(inv.SupplierInvoice);
                    const canValidate =
                      (inv.ValidationStatus === "Pending" || inv.Status === "Pending") &&
                      !isValidating;
                    return (
                      <tr key={inv.SupplierInvoice} style={{ ["--idx" as any]: idx }}>
                        <td className="sap-demo-mono">{inv.SupplierInvoice}</td>
                        <td className="sap-demo-mono">{inv.PurchaseOrder}</td>
                        <td>{inv.SupplierName}</td>
                        <td>
                          {inv.GrossAmount.toFixed(2)} {inv.Currency}
                        </td>
                        <td>
                          <span className={`sap-demo-badge sap-demo-badge--${inv.Status.toLowerCase()}`}>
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
                        <td>
                          {canValidate || isValidating ? (
                            <button
                              type="button"
                              className="sap-demo-row-action"
                              disabled={!canValidate}
                              onClick={() => validateInvoice(inv.SupplierInvoice)}
                            >
                              {isValidating ? (
                                <Loader2 size={12} className="sap-demo-spin" />
                              ) : (
                                <CheckCircle2 size={12} />
                              )}
                              {isValidating ? "..." : "Valider"}
                            </button>
                          ) : null}
                        </td>
                      </tr>
                    );
                  })}
                  {filteredInvoices.length === 0 && (
                    <tr>
                      <td colSpan={7} className="sap-demo-empty-row">Aucun résultat</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div
          className="sap-demo-expandable"
          ref={(el) => {
            sectionRefs.current.costcenters = el;
          }}
        >
          <button className="sap-demo-expandable__header" onClick={() => toggleSection("costcenters")}>
            <Building2 size={18} />
            <span>Centres de Coûts ({costCenters.length})</span>
            <ChevronDown
              size={18}
              style={{
                transform: expandedSection === "costcenters" ? "rotate(180deg)" : "rotate(0deg)",
                transition: "transform 0.2s",
              }}
            />
          </button>
          {expandedSection === "costcenters" && costCenters.length > 0 && (
            <div className="sap-demo-expandable__content">
              {renderSectionSearch("costcenters", "Rechercher un centre, responsable…")}
              <table className="sap-demo-table">
                <thead>
                  <tr>
                    <th>Code</th>
                    <th>Nom</th>
                    <th>Responsable</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredCostCenters.map((cc, idx) => (
                    <tr key={cc.CostCenter} style={{ ["--idx" as any]: idx }}>
                      <td className="sap-demo-mono">{cc.CostCenter}</td>
                      <td>{cc.CostCenterName}</td>
                      <td>{cc.Manager}</td>
                    </tr>
                  ))}
                  {filteredCostCenters.length === 0 && (
                    <tr>
                      <td colSpan={3} className="sap-demo-empty-row">Aucun résultat</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div
          className="sap-demo-expandable"
          ref={(el) => {
            sectionRefs.current.workflows = el;
          }}
        >
          <button className="sap-demo-expandable__header" onClick={() => toggleSection("workflows")}>
            <Workflow size={18} />
            <span>Workflows d'Approbation ({workflows.length})</span>
            <ChevronDown
              size={18}
              style={{
                transform: expandedSection === "workflows" ? "rotate(180deg)" : "rotate(0deg)",
                transition: "transform 0.2s",
              }}
            />
          </button>
          {expandedSection === "workflows" && workflows.length > 0 && (
            <div className="sap-demo-expandable__content">
              {renderSectionSearch("workflows", "Rechercher un workflow, objet…")}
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
                  {filteredWorkflows.map((wf, idx) => (
                    <tr key={wf.WorkflowId} style={{ ["--idx" as any]: idx }}>
                      <td className="sap-demo-mono">{wf.WorkflowId}</td>
                      <td>{wf.Name}</td>
                      <td>{wf.Object}</td>
                      <td>{wf.Threshold.toFixed(2)}</td>
                      <td>{wf.Currency}</td>
                    </tr>
                  ))}
                  {filteredWorkflows.length === 0 && (
                    <tr>
                      <td colSpan={5} className="sap-demo-empty-row">Aucun résultat</td>
                    </tr>
                  )}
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
