import { motion, AnimatePresence } from 'framer-motion';
import { Flame, Radio } from 'lucide-react';
import { BallEvent } from '../types';

interface Props {
  balls: BallEvent[];
  connected: boolean;
}

export function ScoreboardPanel({ balls, connected }: Props) {
  const latest = balls[balls.length - 1];
  const currentInnings = latest?.inningsNumber ?? 1;
  const inningsBalls = balls.filter((b) => b.inningsNumber === currentInnings);

  const battingTeam = latest?.battingTeam || (currentInnings % 2 === 1 ? 'IND' : 'AUS');
  const bowlingTeam = latest?.bowlingTeam || (currentInnings % 2 === 1 ? 'AUS' : 'IND');
  const score = latest?.totalScore ?? 0;
  const wickets = latest?.totalWickets ?? 0;
  const overs = latest?.oversDisplay ?? '0.0';
  const legalBalls = latest?.legalBallNumber ?? 0;
  const crr = legalBalls > 0 ? ((score * 6) / legalBalls).toFixed(2) : '0.00';
  const target = latest?.target ?? null;
  const ballsRemaining = Math.max(0, 120 - legalBalls);
  const rrr = target && ballsRemaining > 0 ? (((target - score) * 6) / ballsRemaining).toFixed(2) : null;

  // Compute batter & bowler stats from innings balls
  const batterStats = new Map<string, { runs: number; balls: number; fours: number; sixes: number }>();
  const bowlerStats = new Map<string, { runs: number; balls: number; wickets: number }>();

  for (const b of inningsBalls) {
    const bat = batterStats.get(b.batter) ?? { runs: 0, balls: 0, fours: 0, sixes: 0 };
    bat.runs += b.runsBatter;
    if (b.isLegal) bat.balls += 1;
    if (b.runsBatter === 4) bat.fours += 1;
    if (b.runsBatter === 6) bat.sixes += 1;
    batterStats.set(b.batter, bat);

    const bowl = bowlerStats.get(b.bowler) ?? { runs: 0, balls: 0, wickets: 0 };
    bowl.runs += b.totalRuns;
    if (b.isLegal) bowl.balls += 1;
    if (b.isWicket) bowl.wickets += 1;
    bowlerStats.set(b.bowler, bowl);
  }

  const strikerName = latest?.batter;
  const nonStrikerName = latest?.nonStriker;
  const bowlerName = latest?.bowler;

  const recentBalls = inningsBalls.slice(-12);

  return (
    <div className="space-y-5">
      {/* Main Broadcast Scoreboard */}
      <div className="glass-card rounded-3xl p-5 sm:p-6 lime-glow">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-red-500/20 px-2.5 py-0.5 text-xs font-bold text-red-400">
              <Radio className="h-3.5 w-3.5 animate-pulse" /> LIVE • INNINGS {currentInnings}
            </span>
            <span className="text-xs text-slate-400">MCG, Melbourne • T20</span>
          </div>
          <span className={`text-xs font-semibold ${connected ? 'text-[#A3FF12]' : 'text-amber-400'}`}>
            {connected ? '● Stream Synced' : '○ Reconnecting...'}
          </span>
        </div>

        <div className="mt-5 flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="text-sm font-bold text-slate-400">
              {battingTeam} vs {bowlingTeam}
            </div>
            <AnimatePresence mode="popLayout">
              <motion.div
                key={`${score}-${wickets}-${overs}`}
                initial={{ opacity: 0.7, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                className="mt-1 flex items-baseline gap-3"
              >
                <span className="text-4xl font-black tracking-tight sm:text-5xl">
                  {battingTeam} {score}/{wickets}
                </span>
                <span className="text-xl font-bold text-[#A3FF12]">({overs} ov)</span>
              </motion.div>
            </AnimatePresence>
          </div>

          <div className="flex gap-4 text-right">
            <div className="rounded-xl bg-black/40 px-3.5 py-2 border border-white/5">
              <div className="text-[11px] uppercase text-slate-400">CRR</div>
              <div className="text-lg font-extrabold text-white">{crr}</div>
            </div>
            {rrr && (
              <div className="rounded-xl bg-black/40 px-3.5 py-2 border border-white/5">
                <div className="text-[11px] uppercase text-slate-400">RRR</div>
                <div className="text-lg font-extrabold text-[#A3FF12]">{rrr}</div>
              </div>
            )}
            {target && (
              <div className="rounded-xl bg-black/40 px-3.5 py-2 border border-white/5">
                <div className="text-[11px] uppercase text-slate-400">Target</div>
                <div className="text-lg font-extrabold text-amber-300">{target}</div>
              </div>
            )}
          </div>
        </div>

        {/* Recent Balls Strip */}
        <div className="mt-5 flex items-center gap-2 overflow-x-auto pb-1">
          <span className="text-xs font-bold uppercase text-slate-400 shrink-0">Recent:</span>
          {recentBalls.map((b) => {
            const label = b.isWicket ? 'W' : b.extraType ? `${b.totalRuns}${b.extraType}` : String(b.totalRuns);
            const cls = b.isWicket
              ? 'bg-red-500 text-white'
              : b.runsBatter === 6
              ? 'bg-[#A3FF12] text-black'
              : b.runsBatter === 4
              ? 'bg-sky-400 text-black'
              : 'bg-white/10 text-slate-200';
            return (
              <span
                key={b.seq}
                className={`flex h-8 min-w-8 items-center justify-center rounded-full px-2 text-xs font-black ${cls}`}
              >
                {label}
              </span>
            );
          })}
        </div>
      </div>

      {/* Batter & Bowler + Wagon Wheel */}
      <div className="grid gap-4 md:grid-cols-3">
        <div className="glass-card rounded-2xl p-4 md:col-span-2 space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">Crease & Bowling</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-white/10 text-xs text-slate-400">
                  <th className="pb-2">Batter</th>
                  <th className="pb-2 text-right">R</th>
                  <th className="pb-2 text-right">B</th>
                  <th className="pb-2 text-right">4s</th>
                  <th className="pb-2 text-right">6s</th>
                  <th className="pb-2 text-right">SR</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {[strikerName, nonStrikerName].filter(Boolean).map((name, idx) => {
                  const s = batterStats.get(name!) ?? { runs: 0, balls: 0, fours: 0, sixes: 0 };
                  const sr = s.balls > 0 ? ((s.runs / s.balls) * 100).toFixed(1) : '0.0';
                  return (
                    <tr key={name}>
                      <td className="py-2 font-bold">
                        {name} {idx === 0 && <span className="text-[#A3FF12]">*</span>}
                      </td>
                      <td className="py-2 text-right font-bold">{s.runs}</td>
                      <td className="py-2 text-right text-slate-300">{s.balls}</td>
                      <td className="py-2 text-right text-slate-300">{s.fours}</td>
                      <td className="py-2 text-right text-slate-300">{s.sixes}</td>
                      <td className="py-2 text-right text-slate-300">{sr}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {bowlerName && (
            <div className="flex items-center justify-between rounded-xl bg-black/35 px-3.5 py-2.5 text-xs border border-white/5">
              <span className="font-bold text-white">Bowler: {bowlerName}</span>
              <span className="text-slate-300">
                {(() => {
                  const bw = bowlerStats.get(bowlerName) ?? { runs: 0, balls: 0, wickets: 0 };
                  return `${Math.floor(bw.balls / 6)}.${bw.balls % 6} ov • ${bw.runs} R • ${bw.wickets} W`;
                })()}
              </span>
            </div>
          )}
        </div>

        {/* Wagon Wheel */}
        <div className="glass-card rounded-2xl p-4 flex flex-col items-center justify-center">
          <h3 className="self-start text-xs font-bold uppercase tracking-wider text-slate-400">Wagon Wheel</h3>
          <svg viewBox="0 0 120 120" className="mt-2 h-32 w-32">
            <circle cx="60" cy="60" r="52" fill="#0A1324" stroke="rgba(255,255,255,0.12)" strokeWidth="2" />
            <circle cx="60" cy="60" r="24" fill="none" stroke="rgba(255,255,255,0.08)" strokeDasharray="3 3" />
            {inningsBalls.slice(-18).map((b) => {
              const angle = (b.wagonZone / 8) * Math.PI * 2;
              const len = b.runsBatter === 6 ? 50 : b.runsBatter === 4 ? 44 : b.runsBatter > 0 ? 28 : 12;
              const x2 = 60 + Math.cos(angle) * len;
              const y2 = 60 + Math.sin(angle) * len;
              const stroke = b.runsBatter === 6 ? '#A3FF12' : b.runsBatter === 4 ? '#38BDF8' : '#64748B';
              return <line key={b.seq} x1="60" y1="60" x2={x2} y2={y2} stroke={stroke} strokeWidth="2" strokeLinecap="round" />;
            })}
            <circle cx="60" cy="60" r="3" fill="#A3FF12" />
          </svg>
        </div>
      </div>

      {/* Ball-by-Ball Commentary Timeline */}
      <div className="glass-card rounded-2xl p-5">
        <div className="flex items-center justify-between mb-3">
          <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-400">
            <Flame className="h-4 w-4 text-[#A3FF12]" /> Live Ball-by-Ball Commentary
          </h3>
          <span className="text-xs text-slate-500">Seq #{latest?.seq ?? 0}</span>
        </div>
        <div className="max-h-72 space-y-2.5 overflow-y-auto pr-1">
          {[...inningsBalls].reverse().slice(0, 25).map((b) => (
            <div
              key={b.seq}
              className="flex items-start gap-3 rounded-xl bg-black/35 p-3 border border-white/5"
            >
              <span className="shrink-0 rounded-lg bg-white/10 px-2 py-1 text-xs font-black text-[#A3FF12]">
                {b.overNumber - 1}.{b.ballInOver}
              </span>
              <p className="text-sm text-slate-200 leading-snug">{b.commentary || 'Delivery recorded.'}</p>
            </div>
          ))}
          {inningsBalls.length === 0 && (
            <p className="text-sm text-slate-400">Waiting for first delivery...</p>
          )}
        </div>
      </div>
    </div>
  );
}
