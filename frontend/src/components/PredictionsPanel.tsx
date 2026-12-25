import { useEffect, useState } from 'react';
import { Trophy, Target } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { BallEvent, LeaderboardEntry, PredictionItem, User } from '../types';

interface Props {
  matchId: string;
  latestBall?: BallEvent;
  user: User | null;
  onRequireAuth: () => void;
}

export function PredictionsPanel({ matchId, latestBall, user, onRequireAuth }: Props) {
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [myPredictions, setMyPredictions] = useState<PredictionItem[]>([]);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const currentInnings = latestBall?.inningsNumber ?? 1;
  const currentOver = latestBall?.overNumber ?? 1;
  const targetOver = currentOver + 1;

  async function loadData() {
    try {
      const lb = await apiFetch<{ leaderboard: LeaderboardEntry[] }>(`/api/matches/${matchId}/leaderboard`);
      setLeaderboard(lb.leaderboard);
      if (user) {
        const mine = await apiFetch<{ predictions: PredictionItem[] }>(`/api/matches/${matchId}/predictions/me`);
        setMyPredictions(mine.predictions);
      }
    } catch {
      // Ignore transient fetch errors
    }
  }

  useEffect(() => {
    void loadData();
    const id = setInterval(() => void loadData(), 5000);
    return () => clearInterval(id);
  }, [matchId, user]);

  async function submitPrediction(bucket: '0-5' | '6-10' | '11+') {
    if (!user) {
      onRequireAuth();
      return;
    }
    setErrorMsg('');
    setStatusMsg('');
    try {
      await apiFetch(`/api/matches/${matchId}/predictions`, {
        method: 'POST',
        body: JSON.stringify({ innings: currentInnings, over: targetOver, bucket }),
      });
      setStatusMsg(`Locked in "${bucket}" for Innings ${currentInnings}, Over ${targetOver}!`);
      await loadData();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Prediction failed');
    }
  }

  return (
    <div className="space-y-5">
      <div className="glass-card rounded-2xl p-5">
        <div className="flex items-center justify-between">
          <h3 className="flex items-center gap-2 text-sm font-black uppercase tracking-wider text-[#A3FF12]">
            <Target className="h-4 w-4" /> Predict Over {targetOver} (Innings {currentInnings})
          </h3>
          <span className="text-xs text-slate-400">Exact: 10 pts • Adjacent: 3 pts</span>
        </div>
        <p className="mt-1 text-xs text-slate-400">
          Submissions lock automatically as soon as Over {targetOver} begins.
        </p>

        <div className="mt-4 grid grid-cols-3 gap-3">
          {(['0-5', '6-10', '11+'] as const).map((bucket) => (
            <button
              key={bucket}
              onClick={() => void submitPrediction(bucket)}
              className="rounded-xl border border-white/15 bg-white/5 py-3 text-sm font-black text-white hover:border-[#A3FF12] hover:bg-[#A3FF12] hover:text-black transition"
            >
              {bucket} Runs
            </button>
          ))}
        </div>

        {statusMsg && <p className="mt-3 text-xs font-semibold text-[#A3FF12]">{statusMsg}</p>}
        {errorMsg && <p className="mt-3 text-xs font-semibold text-red-400">{errorMsg}</p>}

        {myPredictions.length > 0 && (
          <div className="mt-4 space-y-1.5 border-t border-white/10 pt-3">
            <div className="text-xs font-bold text-slate-400">Your Recent Predictions</div>
            {myPredictions.slice(0, 5).map((p) => (
              <div key={p.id} className="flex items-center justify-between text-xs">
                <span className="text-slate-300">
                  Inn {p.innings} • Over {p.over}: <strong>{p.bucket}</strong>
                </span>
                <span className={p.status === 'SCORED' ? 'text-[#A3FF12] font-bold' : 'text-amber-300'}>
                  {p.status === 'SCORED' ? `+${p.pointsAwarded} pts (${p.actualRuns} runs)` : 'Pending'}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Leaderboard */}
      <div className="glass-card rounded-2xl p-5">
        <h3 className="flex items-center gap-2 text-sm font-black uppercase tracking-wider text-white mb-3">
          <Trophy className="h-4 w-4 text-[#A3FF12]" /> Match Leaderboard
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-white/10 text-slate-400">
                <th className="pb-2">#</th>
                <th className="pb-2">Fan</th>
                <th className="pb-2 text-right">Pts</th>
                <th className="pb-2 text-right">Acc</th>
                <th className="pb-2 text-right">Streak</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {leaderboard.map((row) => (
                <tr key={row.userId}>
                  <td className="py-2 font-black text-[#A3FF12]">{row.rank}</td>
                  <td className="py-2 font-semibold text-white">{row.name}</td>
                  <td className="py-2 text-right font-black">{row.points}</td>
                  <td className="py-2 text-right text-slate-300">{row.accuracy}%</td>
                  <td className="py-2 text-right text-amber-300">{row.currentStreak}🔥</td>
                </tr>
              ))}
              {leaderboard.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-4 text-center text-slate-400">
                    No scored predictions yet. Be the first!
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
