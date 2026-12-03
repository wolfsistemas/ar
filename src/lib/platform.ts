import { getSupabase } from "./supabase/client";

export type SubscriptionStatus = "trial" | "active" | "past_due" | "blocked" | "canceled";
export type PaymentStatus = "pending" | "paid" | "failed" | "refunded";

export const SUBSCRIPTION_STATUS_LABEL: Record<SubscriptionStatus, string> = {
  trial: "Em teste",
  active: "Ativa",
  past_due: "Vencida",
  blocked: "Bloqueada",
  canceled: "Cancelada",
};

export const PAYMENT_STATUS_LABEL: Record<PaymentStatus, string> = {
  pending: "Pendente",
  paid: "Pago",
  failed: "Falhou",
  refunded: "Estornado",
};

export const PAYMENT_METHODS = ["PIX", "Boleto", "Cartão", "Dinheiro", "Transferência"];

export interface PlatformPlan {
  id: string;
  code: string;
  name: string;
  priceCents: number;
  billingInterval: "month" | "year";
  trialDays: number;
  description: string | null;
  active: boolean;
}

export interface PlatformOrg {
  orgId: string;
  name: string;
  createdAt: string;
  ownerName: string | null;
  ownerEmail: string | null;
  planId: string | null;
  planName: string | null;
  status: SubscriptionStatus;
  periodEnd: string | null;
  notes: string | null;
  lastPaymentAt: string | null;
  paidTotalCents: number;
}

export interface PlatformPayment {
  id: string;
  orgId: string;
  orgName: string;
  amountCents: number;
  status: PaymentStatus;
  method: string | null;
  paidAt: string;
  periodStart: string | null;
  periodEnd: string | null;
  reference: string | null;
  notes: string | null;
}

export interface PlatformOverview {
  superAdmin: boolean;
  me: { name: string | null; email: string | null } | null;
  orgs: PlatformOrg[];
  plans: PlatformPlan[];
  payments: PlatformPayment[];
  totals: {
    orgs: number;
    active: number;
    trial: number;
    overdue: number;
    monthRevenueCents: number;
  };
}

const emptyOverview: PlatformOverview = {
  superAdmin: false,
  me: null,
  orgs: [],
  plans: [],
  payments: [],
  totals: { orgs: 0, active: 0, trial: 0, overdue: 0, monthRevenueCents: 0 },
};

async function currentUserId(): Promise<string | null> {
  const { data } = await getSupabase().auth.getSession();
  return data.session?.user.id ?? null;
}

/** Somente quem tem is_super_admin no perfil enxerga a plataforma. */
export async function isSuperAdmin(): Promise<boolean> {
  const uid = await currentUserId();
  if (!uid) return false;
  const { data, error } = await getSupabase()
    .from("profiles")
    .select("is_super_admin")
    .eq("user_id", uid)
    .maybeSingle();
  if (error) return false;
  return Boolean((data as any)?.is_super_admin);
}

function toPlan(row: any): PlatformPlan {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    priceCents: Number(row.price_cents ?? 0),
    billingInterval: row.billing_interval === "year" ? "year" : "month",
    trialDays: Number(row.trial_days ?? 0),
    description: row.description ?? null,
    active: Boolean(row.active),
  };
}

/** Visão geral da plataforma: empresas, assinaturas, planos e pagamentos. */
export async function platformOverview(): Promise<PlatformOverview> {
  const uid = await currentUserId();
  if (!uid) return emptyOverview;

  const supabase = getSupabase();
  const { data: me, error: meError } = await supabase
    .from("profiles")
    .select("full_name, email, is_super_admin")
    .eq("user_id", uid)
    .maybeSingle();
  if (meError) throw new Error(meError.message);
  if (!me || !(me as any).is_super_admin) return emptyOverview;

  const [orgsRes, subsRes, plansRes, paymentsRes, membersRes, profilesRes] = await Promise.all([
    supabase.from("organizations").select("id, name, created_at").order("created_at"),
    supabase
      .from("subscriptions")
      .select("id, org_id, plan_id, status, current_period_end, notes, plan:plans(id, name, price_cents)"),
    supabase.from("plans").select("*").order("sort_order").order("name"),
    supabase
      .from("billing_payments")
      .select(
        "id, org_id, amount_cents, status, method, paid_at, period_start, period_end, reference, notes, org:organizations(name)",
      )
      .order("paid_at", { ascending: false })
      .limit(100),
    supabase.from("org_members").select("user_id, org_id, role, email, name"),
    supabase.from("profiles").select("user_id, full_name, email"),
  ]);

  for (const res of [orgsRes, subsRes, plansRes, paymentsRes, membersRes, profilesRes]) {
    if (res.error) throw new Error(res.error.message);
  }

  const profiles = new Map<string, { name: string | null; email: string | null }>();
  for (const row of ((profilesRes.data ?? []) as any[])) {
    profiles.set(row.user_id, { name: row.full_name ?? null, email: row.email ?? null });
  }

  const ownerByOrg = new Map<string, string>();
  for (const row of ((membersRes.data ?? []) as any[])) {
    const owner = row.role === "owner" ? row : null;
    if (owner && !ownerByOrg.has(row.org_id)) ownerByOrg.set(row.org_id, row.user_id);
  }

  const players = ((paymentsRes.data ?? []) as any[]).map<PlatformPayment>((row) => ({
    id: row.id,
    orgId: row.org_id,
    orgName: row.org?.name ?? "—",
    amountCents: Number(row.amount_cents ?? 0),
    status: (row.status ?? "paid") as PaymentStatus,
    method: row.method ?? null,
    paidAt: row.paid_at,
    periodStart: row.period_start ?? null,
    periodEnd: row.period_end ?? null,
    reference: row.reference ?? null,
    notes: row.notes ?? null,
  }));

  const subsByOrg = new Map<string, any>();
  for (const row of ((subsRes.data ?? []) as any[])) subsByOrg.set(row.org_id, row);

  const orgs = ((orgsRes.data ?? []) as any[]).map<PlatformOrg>((row) => {
    const sub = subsByOrg.get(row.id);
    const ownerId = ownerByOrg.get(row.id);
    const owner = ownerId ? profiles.get(ownerId) : undefined;
    const orgPayments = players.filter((payment) => payment.orgId === row.id && payment.status === "paid");
    return {
      orgId: row.id,
      name: row.name,
      createdAt: row.created_at,
      ownerName: owner?.name ?? null,
      ownerEmail: owner?.email ?? null,
      planId: sub?.plan_id ?? null,
      planName: sub?.plan?.name ?? null,
      status: (sub?.status ?? "trial") as SubscriptionStatus,
      periodEnd: sub?.current_period_end ?? null,
      notes: sub?.notes ?? null,
      lastPaymentAt: orgPayments[0]?.paidAt ?? null,
      paidTotalCents: orgPayments.reduce((sum, payment) => sum + payment.amountCents, 0),
    };
  });

  const monthPrefix = new Date().toISOString().slice(0, 7);
  return {
    superAdmin: true,
    me: { name: (me as any).full_name ?? null, email: (me as any).email ?? null },
    orgs,
    plans: ((plansRes.data ?? []) as any[]).map(toPlan),
    payments: players,
    totals: {
      orgs: orgs.length,
      active: orgs.filter((org) => org.status === "active").length,
      trial: orgs.filter((org) => org.status === "trial").length,
      overdue: orgs.filter((org) => org.status === "past_due" || org.status === "blocked").length,
      monthRevenueCents: players
        .filter((payment) => payment.status === "paid" && payment.paidAt.slice(0, 7) === monthPrefix)
        .reduce((sum, payment) => sum + payment.amountCents, 0),
    },
  };
}
