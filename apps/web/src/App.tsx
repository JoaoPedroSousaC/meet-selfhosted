import { useCallback, useEffect, useState, type JSX } from 'react';
import { BrowserRouter, Link, Route, Routes, useNavigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './auth/AuthContext';
import { LoginPage } from './auth/LoginPage';
import { HomePage } from './rooms/HomePage';
import { SalaPage } from './rooms/SalaPage';
import { ModoObservacao } from './rooms/ModoObservacao';
import { criarSala, listarSalas, removerSala, type RoomView } from './rooms/api';
import { PainelPage } from './painel/PainelPage';

function Home(): JSX.Element {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [salas, setSalas] = useState<RoomView[]>([]);

  const recarregar = useCallback((): void => {
    listarSalas()
      .then((encontradas) => setSalas(Array.isArray(encontradas) ? encontradas : []))
      .catch(() => setSalas([]));
  }, []);

  useEffect(() => recarregar(), [recarregar]);

  return (
    <div className="min-h-screen bg-[#202124]">
      <header className="flex items-center justify-between border-b border-[#3c4043] px-6 py-4">
        <span className="text-xl font-medium text-[#e8eaed]">Meet</span>
        <div className="flex items-center gap-4">
          {user?.role === 'ADMIN' && (
            <Link
              to="/painel"
              className="rounded-full px-3 py-1.5 text-sm text-[#8ab4f8] transition hover:bg-[#8ab4f8]/10"
            >
              Painel
            </Link>
          )}
          <span className="text-sm text-[#9aa0a6]">{user?.name}</span>
          <button
            onClick={() => void logout()}
            className="rounded-full px-3 py-1.5 text-sm text-[#9aa0a6] transition hover:bg-white/5 hover:text-[#e8eaed]"
          >
            Sair
          </button>
        </div>
      </header>
      <main className="mx-auto max-w-4xl px-6 py-12">
        <HomePage
          salas={salas}
          onCriar={criarSala}
          onNavegar={(c) => navigate(c)}
          onRemover={async (slug) => {
            await removerSala(slug);
            recarregar();
          }}
        />
      </main>
    </div>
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
