"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { loginAction, registerFirstAction } from "@/server/actions/auth";
import { supabaseConfigured } from "@/lib/supabase/client";
import { hasSession } from "@/lib/auth";

export default function LoginForm() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [orgName, setOrgName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    hasSession()
      .then((active) => {
        if (active) router.replace("/");
      })
      .catch(() => undefined);
  }, [router]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res =
        mode === "register"
          ? await registerFirstAction({ email, password, name, orgName })
          : await loginAction({ email, password });
      if (!res.ok) {
        setError(res.error ?? "Falha na autenticação.");
        return;
      }
      router.replace("/");
      router.refresh();
    } catch {
      setError("Erro inesperado. Tente novamente.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
      <div className="w-full max-w-md rounded-xl bg-white p-6 shadow">
        <h1 className="mb-1 text-2xl font-bold text-slate-800">ClimaOrça</h1>
        <p className="mb-4 text-sm text-slate-500">
          {mode === "login" ? "Entre na sua conta" : "Criar conta — a primeira conta assume a empresa já configurada"}
        </p>

        <div className="mb-5 grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1 text-sm">
          <button
            type="button"
            onClick={() => {
              setMode("login");
              setError(null);
            }}
            className={`rounded-md py-1.5 font-medium ${mode === "login" ? "bg-white shadow-sm text-slate-800" : "text-slate-500"}`}
          >
            Entrar
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("register");
              setError(null);
            }}
            className={`rounded-md py-1.5 font-medium ${mode === "register" ? "bg-white shadow-sm text-slate-800" : "text-slate-500"}`}
          >
            Criar conta
          </button>
        </div>

        {!supabaseConfigured ? (
          <p className="mb-4 rounded-lg bg-amber-50 px-3 py-2 text-[12px] text-amber-800 ring-1 ring-inset ring-amber-200">
            Supabase não configurado neste build. Defina NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_ANON_KEY.
          </p>
        ) : null}

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === "register" && (
            <>
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">Nome da empresa</label>
                <input
                  value={orgName}
                  onChange={(e) => setOrgName(e.target.value)}
                  className="w-full rounded-lg border px-3 py-2"
                  placeholder="ClimaOrça Serviços"
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">Seu nome</label>
                <input value={name} onChange={(e) => setName(e.target.value)} className="w-full rounded-lg border px-3 py-2" />
              </div>
            </>
          )}
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">E-mail</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoComplete="email"
              className="w-full rounded-lg border px-3 py-2"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">Senha</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={6}
              autoComplete={mode === "login" ? "current-password" : "new-password"}
              className="w-full rounded-lg border px-3 py-2"
            />
          </div>
          {error && <p className="text-sm text-red-600">{error}</p>}
          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-sky-600 py-2 font-medium text-white disabled:opacity-50"
          >
            {loading ? "Aguarde..." : mode === "login" ? "Entrar" : "Criar conta"}
          </button>
        </form>
      </div>
    </div>
  );
}
