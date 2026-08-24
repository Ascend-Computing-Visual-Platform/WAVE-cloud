import { api, unwrapApi } from "@/api/client";

export type WorkspaceSubscription = {
  id: string;
  workspace_id: number;
  plan_tier: string;
  status: string;
  current_period_end?: string | null;
  canceled_at?: string | null;
  cancel_at_period_end?: boolean;
  payment_provider?: string | null;
  created_at?: string | null;
  provider_status?: Record<string, unknown> | null;
};

export type BillingInvoiceItem = {
  description: string;
  amount_cents: number;
  quantity?: number;
};

export type BillingInvoice = {
  id: string;
  invoice_number: string;
  status: string;
  amount_cents: number;
  currency: string;
  description?: string | null;
  items?: BillingInvoiceItem[];
  paid_at?: string | null;
  due_date?: string | null;
  created_at?: string | null;
};

export type PrepaidPack = {
  type: string;
  credits: number;
  price_cents: number;
  compare_at_cents?: number | null;
  recommended?: boolean;
};

export type PurchasedPack = {
  id: string;
  pack_type: string;
  credits: number;
  price_cents?: number;
  currency?: string;
  status?: string;
  consumed_credits?: number;
  remaining_credits?: number;
  created_at?: string | null;
  expires_at?: string | null;
};

export type BillingPacksResult = {
  catalog: PrepaidPack[];
  purchased: PurchasedPack[];
};

export async function getSubscription(workspaceSlug: string): Promise<WorkspaceSubscription> {
  return unwrapApi(api.get(`/workspaces/${workspaceSlug}/billing/subscription`));
}

export async function upgradeSubscription(workspaceSlug: string) {
  return unwrapApi(api.post(`/workspaces/${workspaceSlug}/billing/subscription/upgrade`));
}

export async function cancelSubscription(workspaceSlug: string) {
  return unwrapApi(api.post(`/workspaces/${workspaceSlug}/billing/subscription/cancel`));
}

export async function listPrepaidPacks(workspaceSlug: string): Promise<BillingPacksResult> {
  return unwrapApi(api.get(`/workspaces/${workspaceSlug}/billing/packs`));
}

export async function purchasePrepaidPack(workspaceSlug: string, packType = "starter") {
  return unwrapApi(
    api.post(`/workspaces/${workspaceSlug}/billing/packs/purchase`, undefined, {
      params: { pack_type: packType },
    }),
  );
}

export async function listInvoices(workspaceSlug: string): Promise<BillingInvoice[]> {
  return unwrapApi(api.get(`/workspaces/${workspaceSlug}/billing/invoices`));
}

export async function getInvoice(workspaceSlug: string, invoiceId: string): Promise<BillingInvoice> {
  return unwrapApi(api.get(`/workspaces/${workspaceSlug}/billing/invoices/${invoiceId}`));
}
