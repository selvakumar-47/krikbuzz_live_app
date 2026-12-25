import { useEffect, useState } from 'react';
import { Activity, LayoutDashboard, LogOut, Shield, Target, Tv, User as UserIcon } from 'lucide-react';
import { apiFetch, getToken, setToken } from './lib/api';
import { useMatchSocket } from './hooks/useMatchSocket';
import { Match, User } from './types';
import { LandingPage } from './components/LandingPage';
import { AuthModal } from './components/AuthModal';
import { ScoreboardPanel } from './components/ScoreboardPanel';
import { PredictionsPanel } from './components/PredictionsPanel';
import { AiInsightsPanel } from './components/AiInsightsPanel';
import { AdminPanel } from './components/AdminPanel';

type Tab = 'live' | 'dashboard' | 'predictions' | 'admin';

export default function App() {
  const [showLanding, setShowLanding] = useState(true);
  const [activeTab, setActiveTab] = useState<Tab>('live');
  const [user, setUser] = useState<User | null>(null);
  const [authOpen, setAuthOpen] = useState(false);
  const [matches, setMatches] = useState<Match[]>([]);

  const matchId = 'demo';
  const { balls, chatMessages, connected } = useMatchSocket(matchId);
  const latestBall = balls[balls.length - 1];

  useEffect(() => {
    if (getToken()) {
      apiFetch<{ user: User }>('/api/auth/me')
        .then((res) => setUser(res.user))
        .catch(() => setToken(null));
    }
    apiFetch<{ matches: Match[] }>('/api/matches')
      .then((res) => setMatches(res.matches))
      .catch(() => {});
  }, []);

  function handleLogout() {
    setToken(null);
    setUser(null);
    if (activeTab === 'admin') setActiveTab('live');
  }

  if (showLanding) {
    return (
      <>
        <LandingPage
          latestBall={latestBall}
          onEnterMatch={() => setShowLanding(false)}
          onOpenAuth={() => setAuthOpen(true)}
        />
        <AuthModal open={authOpen} onClose={() => setAuthOpen(false)} onSuccess={setUser} />
      </>
    );
  }

  const navItems: Array<{ id: Tab; label: string; icon: typeof Tv; adminOnly?: boolean }> = [
    { id: 'live', label: 'Live Match', icon: Tv },
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'predictions', label: 'Predictions', icon: Target },
    { id: 'admin', label: 'Admin', icon: Shield, adminOnly: true },
  ];

  return (
    <div className="min-h-screen bg-[#060B16] text-white pb-20 lg:pb-0">
      <div className="mx-auto flex max-w-[1600px] flex-col lg:flex-row">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:justify-between lg:border-r lg:border-white/10 lg:p-5 lg:min-h-screen lg:sticky lg:top-0">
          <div className="space-y-8">
            <button onClick={() => setShowLanding(true)} className="flex items-center gap-2.5 text-left">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#A3FF12] font-black text-black">
                KB
              </div>
              <div>
                <div className="font-black tracking-tight">KRIKBUZZ</div>
                <div className="text-[10px] font-bold tracking-widest text-[#A3FF12]">LIVE CENTRE</div>
              </div>
            </button>

            <nav className="space-y-1.5">
              {navItems
                .filter((item) => !item.adminOnly || user?.role === 'admin')
                .map((item) => (
                  <button
                    key={item.id}
                    onClick={() => setActiveTab(item.id)}
                    className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-bold transition ${
                      activeTab === item.id
                        ? 'bg-[#A3FF12] text-black'
                        : 'text-slate-400 hover:bg-white/5 hover:text-white'
                    }`}
                  >
                    <item.icon className="h-4 w-4" />
                    {item.label}
                  </button>
                ))}
            </nav>
          </div>

          <div className="glass-card rounded-2xl p-3.5">
            {user ? (
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="truncate text-xs font-bold">{user.name}</div>
                  <div className="truncate text-[10px] uppercase text-[#A3FF12]">{user.role}</div>
                </div>
                <button
                  onClick={handleLogout}
                  title="Logout"
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <button
                onClick={() => setAuthOpen(true)}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-white/10 py-2 text-xs font-bold hover:bg-[#A3FF12] hover:text-black transition"
              >
                <UserIcon className="h-3.5 w-3.5" /> Sign In / Sign Up
              </button>
            )}
          </div>
        </aside>

        {/* Mobile Top Bar */}
        <header className="flex items-center justify-between border-b border-white/10 px-4 py-3 lg:hidden">
          <button onClick={() => setShowLanding(true)} className="flex items-center gap-2 font-black">
            <span className="rounded-lg bg-[#A3FF12] px-2 py-0.5 text-xs text-black">KB</span>
            <span>KRIKBUZZ LIVE</span>
          </button>
          {user ? (
            <button onClick={handleLogout} className="text-xs font-bold text-slate-300">
              {user.name} (Logout)
            </button>
          ) : (
            <button
              onClick={() => setAuthOpen(true)}
              className="rounded-lg bg-[#A3FF12] px-3 py-1.5 text-xs font-black text-black"
            >
              Sign In
            </button>
          )}
        </header>

        {/* Central Content */}
        <main className="flex-1 p-4 sm:p-6 min-w-0">
          {activeTab === 'live' && <ScoreboardPanel balls={balls} connected={connected} />}

          {activeTab === 'dashboard' && (
            <div className="space-y-4">
              <h2 className="text-lg font-black flex items-center gap-2">
                <Activity className="h-5 w-5 text-[#A3FF12]" /> Match Centre Dashboard
              </h2>
              <div className="grid gap-4 sm:grid-cols-2">
                {matches.map((m) => (
                  <div key={m.id} className="glass-card rounded-2xl p-5 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold uppercase text-[#A3FF12]">{m.status}</span>
                      <span className="text-xs text-slate-400">{m.format}</span>
                    </div>
                    <div className="text-base font-black">{m.title}</div>
                    <div className="text-xs text-slate-400">{m.venue}</div>
                    {m.id === 'demo' && (
                      <button
                        onClick={() => setActiveTab('live')}
                        className="mt-2 rounded-xl bg-[#A3FF12] px-3 py-1.5 text-xs font-black text-black"
                      >
                        Open Live Stream
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === 'predictions' && (
            <PredictionsPanel
              matchId={matchId}
              latestBall={latestBall}
              user={user}
              onRequireAuth={() => setAuthOpen(true)}
            />
          )}

          {activeTab === 'admin' && <AdminPanel matchId={matchId} />}
        </main>

        {/* Right-side AI Insights & Fan Chat */}
        <aside className="w-full lg:w-96 lg:border-l lg:border-white/10 p-4 sm:p-6">
          <AiInsightsPanel
            matchId={matchId}
            balls={balls}
            chatMessages={chatMessages}
            user={user}
            onRequireAuth={() => setAuthOpen(true)}
          />
        </aside>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="fixed bottom-0 inset-x-0 z-40 flex items-center justify-around border-t border-white/10 bg-[#060B16]/95 py-2 backdrop-blur-md lg:hidden">
        {navItems
          .filter((item) => !item.adminOnly || user?.role === 'admin')
          .map((item) => (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className={`flex flex-col items-center gap-1 px-3 py-1 text-[11px] font-bold ${
                activeTab === item.id ? 'text-[#A3FF12]' : 'text-slate-400'
              }`}
            >
              <item.icon className="h-4 w-4" />
              {item.label}
            </button>
          ))}
      </nav>

      <AuthModal open={authOpen} onClose={() => setAuthOpen(false)} onSuccess={setUser} />
    </div>
  );
}
