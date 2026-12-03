import { z } from "zod";
import { login, logout, register } from "@/lib/auth";

const loginSchema = z.object({
  email: z.string().trim().email("E-mail inválido."),
  password: z.string().min(1, "Informe a senha."),
});

const registerSchema = z.object({
  email: z.string().trim().email("E-mail inválido."),
  password: z.string().min(6, "Senha deve ter ao menos 6 caracteres."),
  name: z.string().trim().max(120).optional(),
  orgName: z.string().trim().max(120).optional(),
});

export async function loginAction(input: z.input<typeof loginSchema>): Promise<{ ok: boolean; error?: string }> {
  const parsed = loginSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Dados inválidos." };
  return login(parsed.data.email, parsed.data.password);
}

export async function logoutAction(): Promise<void> {
  await logout();
}

export async function registerFirstAction(
  input: z.input<typeof registerSchema>,
): Promise<{ ok: boolean; error?: string }> {
  const parsed = registerSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Dados inválidos." };
  return register(
    parsed.data.email,
    parsed.data.password,
    parsed.data.name ?? "",
    parsed.data.orgName ?? "",
  );
}
