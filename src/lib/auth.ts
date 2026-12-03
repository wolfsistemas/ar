import { getSupabase } from "./supabase/client";

export type AuthUser = {
  id: string;
  orgId: string;
  email: string;
  name: string | null;
  role: string;
};

let cachedOrgId: string | null = null;

const MESSAGES: Record<string, string> = {
  "Invalid login credentials": "E-mail ou senha inválidos.",
  "Email not confirmed": "Confirme seu e-mail antes de entrar.",
  "User already registered": "Este e-mail já possui conta. Use a aba Entrar.",
  "Password should be at least 6 characters": "A senha precisa ter ao menos 6 caracteres.",
  "Signups not allowed for this instance": "Cadastro desativado neste projeto.",
  "Failed to fetch": "Não foi possível falar com o Supabase. Verifique a conexão e as chaves.",
};

function translate(message: string): string {
  return MESSAGES[message] ?? message;
}

export function clearOrgCache() {
  cachedOrgId = null;
}

/** Organização do usuário logado (RLS garante que só a própria aparece). */
export async function getOrganizationId(): Promise<string> {
  if (cachedOrgId) return cachedOrgId;
  const supabase = getSupabase();
  const { data, error } = await supabase.from("org_members").select("org_id").limit(1).maybeSingle();
  if (error) throw new Error(translate(error.message));
  if (!data?.org_id) throw new Error("Sua conta ainda não está vinculada a uma empresa.");
  cachedOrgId = data.org_id as string;
  return cachedOrgId;
}

export async function getSessionUser(): Promise<AuthUser | null> {
  const supabase = getSupabase();
  const { data } = await supabase.auth.getSession();
  const user = data.session?.user;
  if (!user) return null;
  let orgId: string | null = null;
  try {
    orgId = await getOrganizationId();
  } catch {
    orgId = null;
  }
  return {
    id: user.id,
    orgId: orgId ?? "",
    email: user.email ?? "",
    name: (user.user_metadata?.name as string | undefined) ?? null,
    role: "owner",
  };
}

export async function login(email: string, password: string): Promise<{ ok: boolean; error?: string }> {
  clearOrgCache();
  const supabase = getSupabase();
  const { error } = await supabase.auth.signInWithPassword({
    email: email.trim().toLowerCase(),
    password,
  });
  if (error) return { ok: false, error: translate(error.message) };
  return { ok: true };
}

/**
 * Cria a conta no Supabase Auth e vincula o usuário a uma organização.
 * O primeiro usuário assume a empresa já cadastrada; os demais recebem uma
 * organização nova com o catálogo padrão copiado (multitenant).
 */
export async function register(
  email: string,
  password: string,
  name: string,
  orgName: string,
): Promise<{ ok: boolean; error?: string }> {
  clearOrgCache();
  const supabase = getSupabase();
  const { data, error } = await supabase.auth.signUp({
    email: email.trim().toLowerCase(),
    password,
    options: { data: { name } },
  });
  if (error) return { ok: false, error: translate(error.message) };
  if (!data.session) {
    return {
      ok: false,
      error:
        "A conta foi criada, mas o Supabase exige confirmação de e-mail. Ative a confirmação automática (Authentication → Providers → Email) para entrar direto.",
    };
  }
  const { error: bootError } = await supabase.rpc("bootstrap_org", {
    p_org_name: orgName || null,
    p_name: name || null,
  });
  if (bootError) return { ok: false, error: translate(bootError.message) };
  return { ok: true };
}

export async function logout(): Promise<void> {
  clearOrgCache();
  await getSupabase().auth.signOut();
}

export async function hasSession(): Promise<boolean> {
  const { data } = await getSupabase().auth.getSession();
  return Boolean(data.session);
}
