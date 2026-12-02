"use client";

import { useState } from "react";
import { loginAction, registerFirstAction } from "@/server/actions/auth";

export default function LoginForm({ initialHasUser }: { initialHasUser: boolean }) {
  const [mode, setMode] = useState<"login" | "register">(initialHasUser ? "login" : "register");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [orgName, setOrgName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      if (mode === "register") {
        const res = await registerFirstAction({ email, password, name, orgName });
        if (!res.ok) setError(res.error ?? "Falha no cadastro.");
      } else {
        const res = await loginAction({ email, password });
        if (!res.ok) setError(res.error ?? "Falha no login.");
      }
    } catch (err) {
      if (!(err && typeof err === "object" && "digest" in err)) {
        setError("Erro inesperado.");
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 p-4">
      <div className="w-full max-w-md bg-white rounded-xl shadow p-6">
        <h1 className="text-2xl font-bold text-slate-800 mb-1">ClimaOrça</h1>
        <p className="text-sm text-slate-500 mb-6">
          {mode === "login" ? "Entre na sua conta" : "Criar primeira conta (setup)"}
        </p>
        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === "register" && (
            <>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Nome da empresa</label>
                <input value={orgName} onChange={(e) => setOrgName(e.target.value)} className="w-full border rounded-lg px-3 py-2" placeholder="ClimaOrça Serviços" />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Seu nome</label>
                <input value={name} onChange={(e) => setName(e.target.value)} className="w-full border rounded-lg px-3 py-2" />
              </div>
            </>
          )}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">E-mail</label>
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required className="w-full border rounded-lg px-3 py-2" />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Senha</label>
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required className="w-full border rounded-lg px-3 py-2" />
          </div>
          {error && <p className="text-sm text-red-600">{error}</p>}
          <button type="submit" disabled={loading} className="w-full bg-sky-600 text-white rounded-lg py-2 font-medium disabled:opacity-50">
            {loading ? "Aguarde..." : mode === "login" ? "Entrar" : "Criar conta"}
          </button>
        </form>
      </div>
    </div>
  );
}
