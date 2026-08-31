import { useCallback, useEffect, useState, type JSX } from 'react';
import { BrowserRouter, Link, Route, Routes, useNavigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './auth/AuthContext';
import { LoginPage } from './auth/LoginPage';
import { HomePage } from './rooms/HomePage';
import { RoomPage } from './rooms/RoomPage';
import { ObservationMode } from './rooms/ObservationMode';
import { createRoom, listRooms, removeRoom, type RoomView } from './rooms/api';
import { DashboardPage } from './dashboard/DashboardPage';

function Home(): JSX.Element {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [rooms, setRooms] = useState<RoomView[]>([]);

  const reload = useCallback((): void => {
    listRooms()
      .then((found) => setRooms(Array.isArray(found) ? found : []))
      .catch(() => setRooms([]));
  }, []);

  useEffect(() => reload(), [reload]);

  return (
    <div className="min-h-screen bg-[#202124]">
      <header className="flex items-center justify-between border-b border-[#3c4043] px-6 py-4">
        <span className="text-xl font-medium text-[#e8eaed]">Meet</span>
        <div className="flex items-center gap-4">
          {user?.role === 'ADMIN' && (
            <Link
              to="/dashboard"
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
          rooms={rooms}
          onCreate={createRoom}
          onNavigate={(path) => navigate(path)}
          onRemove={async (slug) => {
            await removeRoom(slug);
            reload();
          }}
        />
      </main>
    </div>
  );
}

function RequireSession({ children }: { children: JSX.Element }): JSX.Element {
  const { user, loading, login } = useAuth();
  if (loading) return <p className="p-8 text-slate-500">Carregando…</p>;
  if (!user) return <LoginPage onLogin={login} />;
  return children;
}

function Content(): JSX.Element {
  return (
    <Routes>
      <Route
        path="/"
        element={
          <RequireSession>
            <Home />
          </RequireSession>
        }
      />
      <Route
        path="/dashboard"
        element={
          <RequireSession>
            <DashboardPage />
          </RequireSession>
        }
      />
      <Route
        path="/watch/:slug"
        element={
          <RequireSession>
            <ObservationMode />
          </RequireSession>
        }
      />
      {/* A sala não exige sessão: quem tem o link entra digitando o nome. */}
      <Route path="/room/:slug" element={<RoomPage />} />
    </Routes>
  );
}

export function App(): JSX.Element {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Content />
      </AuthProvider>
    </BrowserRouter>
  );
}
