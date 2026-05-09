import { apiClient } from "./client/apiClient";

export interface SapDemoAgentResponse {
  id: number;
  name: string;
  prompt: string;
  disclaimer: string;
}

export interface Supplier {
  BusinessPartner: string;
  Supplier: string;
  SupplierName: string;
  Country: string;
  Currency: string;
  CompanyCode: string;
  PaymentTerms: string;
  RiskLevel: string;
}

export interface Material {
  Material: string;
  MaterialName: string;
  MaterialGroup: string;
  BaseUnit: string;
  StandardPrice: number;
  Currency: string;
}

export interface InventoryItem {
  Material: string;
  Plant: string;
  StorageLocation: string;
  AvailableQuantity: number;
  ReservedQuantity: number;
  BaseUnit: string;
  MaterialName?: string;
}

export interface PurchaseOrder {
  PurchaseOrder: string;
  CompanyCode: string;
  Plant: string;
  Supplier: string;
  SupplierName: string;
  Material: string;
  MaterialName: string;
  Quantity: number;
  NetAmount: number;
  Currency: string;
  CostCenter: string;
  Status: string;
  Workflow: string;
  Reason?: string;
}

export interface SupplierInvoice {
  SupplierInvoice: string;
  PurchaseOrder: string;
  Supplier: string;
  SupplierName: string;
  GrossAmount: number;
  Currency: string;
  CompanyCode: string;
  Status: string;
  ValidationStatus: string;
}

export interface CostCenter {
  CostCenter: string;
  CostCenterName: string;
  CompanyCode: string;
  Manager: string;
}

export interface ApprovalWorkflow {
  WorkflowId: string;
  Name: string;
  Object: string;
  Threshold: number;
  Currency: string;
}

export const ensureSapDemoAgent = async (userId: string, workspaceId?: string | null): Promise<SapDemoAgentResponse> => {
  const res = await apiClient.post("/ai/api/demo/sap/agent", {
    user_id: userId,
    workspace_id: workspaceId || null,
  });
  return res.data;
};

export const getSapDemoScenario = async () => {
  const res = await apiClient.get("/ai/api/demo/sap/scenario");
  return res.data;
};

export const getSapSuppliers = async (): Promise<{ d: { results: Supplier[] } }> => {
  const res = await apiClient.get("/ai/api/demo/sap/suppliers");
  return res.data;
};

export const getSapMaterials = async (): Promise<{ d: { results: Material[] } }> => {
  const res = await apiClient.get("/ai/api/demo/sap/materials");
  return res.data;
};

export const getSapInventory = async (): Promise<{ d: { results: InventoryItem[] } }> => {
  const res = await apiClient.get("/ai/api/demo/sap/inventory");
  return res.data;
};

export const getSapPurchaseOrders = async (): Promise<{ d: { results: PurchaseOrder[] } }> => {
  const res = await apiClient.get("/ai/api/demo/sap/purchase-orders");
  return res.data;
};

export const createSapPurchaseOrder = async (payload: {
  supplier_id: string;
  material_id: string;
  quantity: number;
  cost_center: string;
  currency?: string;
  reason?: string;
}) => {
  const res = await apiClient.post("/ai/api/demo/sap/purchase-orders", payload);
  return res.data;
};

export const getSapSupplierInvoices = async (): Promise<{ d: { results: SupplierInvoice[] } }> => {
  const res = await apiClient.get("/ai/api/demo/sap/invoices");
  return res.data;
};

export const validateSapInvoice = async (invoiceId: string) => {
  const res = await apiClient.post(`/ai/api/demo/sap/invoices/${invoiceId}/validate`);
  return res.data;
};

export const getSapCostCenters = async (): Promise<{ d: { results: CostCenter[] } }> => {
  const res = await apiClient.get("/ai/api/demo/sap/cost-centers");
  return res.data;
};

export const getSapApprovalWorkflows = async (): Promise<{ d: { results: ApprovalWorkflow[] } }> => {
  const res = await apiClient.get("/ai/api/demo/sap/workflows");
  return res.data;
};

