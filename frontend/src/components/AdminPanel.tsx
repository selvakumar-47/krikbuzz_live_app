import { useEffect, useState } from 'react';
import { Play, Pause, StepForward, Shield } from 'lucide-react';
import { apiFetch } from '../lib/api';

interface OverviewData {
  stats: {
    usersCount: number;
    ballsCount: number;
    predictionsCount: number;
    chatCount: number;
    simulatorRunning: boolean;
  };
  users: Array<{ id: string; name: string; email: string; role: string; createdAt: string }>;
}

export function AdminPanel({ matchId }: { matchId: string }) {
  const [data, setData] = useState<OverviewData | null>(null);
  const [error, setError] = useState('');

  async function loadOverview() {
    try {
      const res = await apiFetch<OverviewData>('/api/admin/overview');
      setData(res);
      setError('');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Admin access required');
    }
  }

  useEffect(() => {
    void loadOverview();
  }, []);

  async function controlSimulator(action: 'start' | 'stop' | 'step') {
    await apiFetch(`/api/matches/${matchId}/simulate`, {
      method: 'POST',
      body: JSON.stringify({ action }),
    });
    await loadOverview();
  }

  if (error) {
    return (
      <div className="glass-card rounded-2xl p-6 text-sm text-red-400">
        {error}
      </div>
    );
  }

  if (!data) {
    return <div className="glass-card rounded-2xl p-6 text-sm text-slate-400">Loading admin console...</div>;
  }

  return (
    <div className="space-y-5">
      <div className="glass-card rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h3 className="flex items-center gap-2 text-sm font-black uppercase tracking-wider text-[#A3FF12]">
            <Shield className="h-4 w-4" /> Simulator & Platform Control
          </h3>
          <div className="flex gap-2">
            <button
              onClick={() => void controlSimulator('start')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#A3FF12] px-3 py-2 text-xs font-black text-black"
            >
              <Play className="h-3.5 w-3.5" /> Start
            </button>
            <button
              onClick={() => void controlSimulator('stop')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3 py-2 text-xs font-bold text-white"
            >
              <Pause className="h-3.5 w-3.5" /> Stop
            </button>
            <button
              onClick={() => void controlSimulator('step')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3 py-2 text-xs font-bold text-white"
            >
              <StepForward className="h-3.5 w-3.5" /> Step 1 Ball
            </button>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl bg-black/40 p-3">
            <div className="text-xs text-slate-400">Users</div>
            <div className="text-xl font-black">{data.stats.usersCount}</div>
          </div>
          <div className="rounded-xl bg-black/40 p-3">
            <div className="text-xs text-slate-400">Balls Stored</div>
            <div className="text-xl font-black">{data.stats.ballsCount}</div>
          </div>
          <div className="rounded-xl bg-black/40 p-3">
            <div className="text-xs text-slate-400">Predictions</div>
            <div className="text-xl font-black">{data.stats.predictionsCount}</div>
          </div>
          <div className="rounded-xl bg-black/40 p-3">
            <div className="text-xs text-slate-400">Simulator</div>
            <div className={`text-xl font-black ${data.stats.simulatorRunning ? 'text-[#A3FF12]' : 'text-amber-400'}`}>
              {data.stats.simulatorRunning ? 'RUNNING' : 'PAUSED'}
            </div>
          </div>
        </div>
      </div>

      <div className="glass-card rounded-2xl p-5">
        <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">Registered Users</h4>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-white/10 text-slate-400">
                <th className="pb-2">Name</th>
                <th className="pb-2">Email</th>
                <th className="pb-2">Role</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {data.users.map((u) => (
                <tr key={u.id}>
                  <td className="py-2 font-semibold">{u.name}</td>
                  <td className="py-2 text-slate-300">{u.email}</td>
                  <td className="py-2 uppercase font-bold text-[#A3FF12]">{u.role}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
