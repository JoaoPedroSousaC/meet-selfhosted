import { useCallback, useEffect, useState, type JSX, type ReactNode } from 'react';
import { BrowserRouter, Link, Route, Routes, useNavigate, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './auth/AuthContext';
import { LoginPage } from './auth/LoginPage';
import { HomePage } from './rooms/HomePage';
import { RoomPage } from './rooms/RoomPage';
import { ObservationMode } from './rooms/ObservationMode';
import { createRoom, listRooms, removeRoom, type RoomView } from './rooms/api';
import { DashboardPage } from './dashboard/DashboardPage';
import { ConnectionsPage } from './connections/ConnectionsPage';
import { ParticipantDetailPage } from './connections/ParticipantDetailPage';
import { MeetingPage } from './connections/MeetingPage';

export function SidebarLayout({ children }: { children: ReactNode }): JSX.Element {
  const { user, logout } = useAuth();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const isHome = location.pathname === '/';
  const isDashboard = location.pathname === '/dashboard';
  const isConnections =
    location.pathname.startsWith('/connections') || location.pathname.startsWith('/meetings');
  
  // Fechar menu mobile ao mudar de rota
  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname]);

  return (
    <div className="flex h-screen overflow-hidden bg-[#111111] text-[#e8eaed] relative">
      {/* Overlay Mobile */}
      {mobileMenuOpen && (
        <div 
          className="fixed inset-0 bg-black/60 z-40 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside className={`fixed inset-y-0 left-0 z-50 w-[240px] flex-shrink-0 bg-[#161616] flex flex-col border-r border-[#222] h-full transform transition-transform duration-300 ease-in-out lg:relative lg:translate-x-0 ${mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="px-4 py-4 flex items-center justify-between">
          <span className="text-sm font-semibold text-[#e8eaed]">Meet project</span>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" className="w-4 h-4 text-gray-500">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 9l4-4 4 4m0 6l-4 4-4-4" />
          </svg>
        </div>
        
        <nav className="flex-1 px-3 space-y-1 mt-2 overflow-y-auto custom-scrollbar">
          <Link
            to="/"
            className={`flex items-center gap-3 px-3 py-2 rounded-xl text-sm transition ${
              isHome
                ? 'font-medium text-[#e8eaed] bg-white/10 hover:bg-white/20'
                : 'text-[#a1a1aa] hover:bg-white/5 hover:text-[#e8eaed]'
            }`}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" className="w-4 h-4">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
            </svg>
            Início
          </Link>
          {user?.role === 'ADMIN' && (
            <Link
              to="/dashboard"
              className={`flex items-center gap-3 px-3 py-2 rounded-xl text-sm transition ${
                isDashboard
                  ? 'font-medium text-[#e8eaed] bg-white/10 hover:bg-white/20'
                  : 'text-[#a1a1aa] hover:bg-white/5 hover:text-[#e8eaed]'
              }`}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" className="w-4 h-4">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z" />
              </svg>
              Painel
            </Link>
          )}
          {user?.role === 'ADMIN' && (
            <Link
              to="/connections"
              className={`flex items-center gap-3 px-3 py-2 rounded-xl text-sm transition ${
                isConnections
                  ? 'font-medium text-[#e8eaed] bg-white/10 hover:bg-white/20'
                  : 'text-[#a1a1aa] hover:bg-white/5 hover:text-[#e8eaed]'
              }`}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" className="w-4 h-4" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 20v-3M9 20v-7M14 20V9M19 20V4" />
              </svg>
              Conexões
            </Link>
          )}
        </nav>
        
        <div className="p-3 mb-2 space-y-1">
          <div className="px-3 py-2 text-xs text-[#a1a1aa] truncate">{user?.name}</div>
          <button
            onClick={() => void logout()}
            className="w-full text-left flex items-center gap-3 px-3 py-2 rounded-xl text-sm text-[#a1a1aa] hover:bg-white/5 hover:text-[#e8eaed] transition"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" className="w-4 h-4">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
            </svg>
            Sair
          </button>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Header Mobile */}
        <header className="lg:hidden flex items-center justify-between px-4 py-3 border-b border-[#222] bg-[#161616]">
          <span className="text-sm font-semibold text-[#e8eaed]">Meet project</span>
          <button 
            onClick={() => setMobileMenuOpen(true)}
            className="p-1.5 text-gray-400 hover:text-white transition"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" className="w-6 h-6">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </button>
        </header>

        <main className="flex-1 overflow-y-auto custom-scrollbar">
          {children}
        </main>
      </div>
    </div>
  );
}

function Home(): JSX.Element {
  const navigate = useNavigate();
  const [rooms, setRooms] = useState<RoomView[]>([]);

  const reload = useCallback((): void => {
    listRooms()
      .then((found) => setRooms(Array.isArray(found) ? found : []))
      .catch(() => setRooms([]));
  }, []);

  useEffect(() => reload(), [reload]);

  return (
    <SidebarLayout>
      <div className="mx-auto max-w-5xl px-4 md:px-8 py-8 md:py-12">
        <HomePage
          rooms={rooms}
          onCreate={createRoom}
          onNavigate={(path) => window.open(path, '_blank')}
          onRemove={async (slug) => {
            await removeRoom(slug);
            reload();
          }}
        />
      </div>
    </SidebarLayout>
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
        path="/connections"
        element={
          <RequireSession>
            <ConnectionsPage />
          </RequireSession>
        }
      />
      <Route
        path="/connections/:roomSid/:identity"
        element={
          <RequireSession>
            <ParticipantDetailPage />
          </RequireSession>
        }
      />
      <Route
        path="/meetings/:roomSid"
        element={
          <RequireSession>
            <MeetingPage />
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
