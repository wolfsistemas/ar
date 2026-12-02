"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { login, logout, registerFirstUser, hasAnyUser } from "@/lib/auth";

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
  const res = await login(parsed.data.email, parsed.data.password);
  if (!res.ok) return res;
  redirect("/");
}

export async function logoutAction(): Promise<void> {
  await logout();
  redirect("/login");
}

export async function hasAnyUserAction(): Promise<boolean> {
  return hasAnyUser();
}

export async function registerFirstAction(input: z.input<typeof registerSchema>): Promise<{ ok: boolean; error?: string }> {
  if (await hasAnyUser()) return { ok: false, error: "Já existe usuário cadastrado." };
  const parsed = registerSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Dados inválidos." };
  const res = await registerFirstUser(
    parsed.data.email,
    parsed.data.password,
    parsed.data.name ?? "",
    parsed.data.orgName ?? "",
  );
  if (!res.ok) return res;
  redirect("/");
}
