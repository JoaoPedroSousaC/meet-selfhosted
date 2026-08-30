import { useEffect, useState, type JSX } from 'react';
import { BrowserRouter, Route, Routes, useNavigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './auth/AuthContext';
import { LoginPage } from './auth/LoginPage';
import { StatusPage } from './health/StatusPage';
import { HomePage } from './rooms/HomePage';
import { SalaPage } from './rooms/SalaPage';
import { criarSala, listarSalas, type RoomView } from './rooms/api';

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

function Inicio(): JSX.Element {
  const { user, loading, login } = useAuth();
  if (loading) return <p className="p-8 text-slate-500">Carregando…</p>;
  if (!user) return <LoginPage onLogin={login} />;
  return <Home />;
}

function Conteudo(): JSX.Element {
  return (
    <Routes>
      <Route path="/" element={<Inicio />} />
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
