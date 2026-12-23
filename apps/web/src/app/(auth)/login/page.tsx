"use client";

import { useState, type FormEvent } from "react";

/**
 * Scaffold da SPEC-07: formulario estruturado; autenticacao real (cookie
 * httpOnly + refresh) na Fase 6 contra POST /api/v1/auth/login.
 * O backend e a fonte de verdade — nada de token em localStorage.
 */
export default function LoginPage() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    // TODO(Fase 6): apiClient.post("/auth/login", { username, password })
  }

  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-sm rounded-lg border border-slate-700 bg-slate-900 p-6"
      >
        <h1 className="mb-1 text-xl font-semibold">NOC — Acesso</h1>
        <p className="mb-4 text-sm text-slate-400">
          Login de operador (scaffold Fase 6)
        </p>
        <label className="mb-3 block text-sm" htmlFor="username">
          Usuario
        </label>
        <input
          id="username"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          required
          className="mb-3 w-full rounded border border-slate-600 bg-slate-800 px-3 py-2"
        />
        <label className="mb-3 block text-sm" htmlFor="password">
          Senha
        </label>
        <input
          id="password"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          className="mb-4 w-full rounded border border-slate-600 bg-slate-800 px-3 py-2"
        />
        <button
          type="submit"
          className="w-full rounded bg-emerald-600 px-3 py-2 font-medium hover:bg-emerald-500"
        >
          Entrar
        </button>
      </form>
    </main>
  );
}
