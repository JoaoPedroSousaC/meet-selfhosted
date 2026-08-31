import { useEffect, useState, type JSX } from 'react';
import { BrowserRouter, Link, Route, Routes, useNavigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './auth/AuthContext';
import { LoginPage } from './auth/LoginPage';
import { StatusPage } from './health/StatusPage';
import { HomePage } from './rooms/HomePage';
import { SalaPage } from './rooms/SalaPage';
import { ModoObservacao } from './rooms/ModoObservacao';
import { criarSala, listarSalas, type RoomView } from './rooms/api';
import { PainelPage } from './painel/PainelPage';

function Home(): JSX.Element {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [salas, setSalas] = useState<RoomView[]>([]);

  useEffect(() => {
    let ativo = true;
    listarSalas()
      .then((encontradas) => {
        if (ativo) setSalas(Array.isArray(encontradas) ? encontradas : []);
      })
      .catch(() => {
        if (ativo) setSalas([]);
      });
    return () => {
      ativo = false;
    };
  }, []);

  return (
    <main className="mx-auto max-w-2xl p-8">
      <header className="mb-8 flex items-center justify-between">
        <h1 className="text-2xl font-semibold text-slate-900">Meet</h1>
        <div className="flex items-center gap-4">
          {user?.role === 'ADMIN' && (
            <Link to="/painel" className="text-sm text-slate-500 underline">
              Painel
            </Link>
          )}
          <span className="text-slate-700">{user?.name}</span>
          <button onClick={() => void logout()} className="text-sm text-slate-500 underline">
            Sair
          </button>
        </div>
      </header>
      <HomePage salas={salas} onCriar={criarSala} onNavegar={(c) => navigate(c)} />
      {user?.role === 'ADMIN' && (
        <section className="mt-10 border-t border-slate-200 pt-4">
          <StatusPage />
        </section>
      )}
    </main>
  );
}

function ExigeSessao({ children }: { children: JSX.Element }): JSX.Element {
  const { user, loading, login } = useAuth();
  if (loading) return <p className="p-8 text-slate-500">Carregando…</p>;
  if (!user) return <LoginPage onLogin={login} />;
  return children;
}

function Conteudo(): JSX.Element {
  return (
    <Routes>
      <Route
        path="/"
        element={
          <ExigeSessao>
            <Home />
          </ExigeSessao>
        }
      />
      <Route
        path="/painel"
        element={
          <ExigeSessao>
            <PainelPage />
          </ExigeSessao>
        }
      />
      <Route
        path="/observar/:slug"
        element={
          <ExigeSessao>
            <ModoObservacao />
          </ExigeSessao>
        }
      />
      {/* A sala não exige sessão: quem tem o link entra digitando o nome. */}
      <Route path="/sala/:slug" element={<SalaPage />} />
    </Routes>
  );
}

export function App(): JSX.Element {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Conteudo />
      </AuthProvider>
    </BrowserRouter>
  );
}
