import type { JSX } from 'react';
import { AuthProvider, useAuth } from './auth/AuthContext';
import { LoginPage } from './auth/LoginPage';
import { StatusPage } from './health/StatusPage';

function Conteudo(): JSX.Element {
  const { user, loading, login, logout } = useAuth();

  if (loading) return <p className="p-8 text-slate-500">Carregando…</p>;
  if (!user) return <LoginPage onLogin={login} />;

  return (
    <main className="mx-auto max-w-2xl p-8">
      <header className="mb-8 flex items-center justify-between">
        <h1 className="text-2xl font-semibold text-slate-900">Meet</h1>
        <div className="flex items-center gap-4">
          <span className="text-slate-700">{user.name}</span>
          <button onClick={() => void logout()} className="text-sm text-slate-500 underline">
            Sair
          </button>
        </div>
      </header>
      <p className="text-slate-600">
        As salas chegam na próxima fatia. Por enquanto, a sessão está ativa.
      </p>
      {/* Estado de infraestrutura e informacao de operacao: so para ADMIN. */}
      {user.role === 'ADMIN' && (
        <section className="mt-8 border-t border-slate-200 pt-4">
          <StatusPage />
        </section>
      )}
    </main>
  );
}

export function App(): JSX.Element {
  return (
    <AuthProvider>
      <Conteudo />
    </AuthProvider>
  );
}
