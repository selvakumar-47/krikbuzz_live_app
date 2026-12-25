import { motion } from 'framer-motion';
import { Activity, ArrowRight, Bot, ShieldCheck, Trophy, Zap } from 'lucide-react';
import { BallEvent } from '../types';

interface Props {
  latestBall?: BallEvent;
  onEnterMatch: () => void;
  onOpenAuth: () => void;
}

export function LandingPage({ latestBall, onEnterMatch, onOpenAuth }: Props) {
  return (
    <div className="min-h-screen bg-[#060B16] text-white">
      <header className="mx-auto flex max-w-7xl items-center justify-between px-6 py-5">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#A3FF12] text-black font-black text-lg">
            KB
          </div>
          <div>
            <span className="text-xl font-black tracking-tight">KRIKBUZZ</span>
            <span className="ml-1.5 rounded bg-[#A3FF12]/15 px-2 py-0.5 text-xs font-bold text-[#A3FF12]">LIVE</span>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={onOpenAuth}
            className="rounded-xl border border-white/15 px-4 py-2 text-sm font-semibold text-slate-200 hover:border-[#A3FF12]/60 hover:text-white transition"
          >
            Sign In
          </button>
          <button
            onClick={onEnterMatch}
            className="rounded-xl bg-[#A3FF12] px-4 py-2 text-sm font-bold text-black hover:bg-[#b5ff3b] transition"
          >
            Watch Live
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-6 pt-10 pb-20">
        <div className="grid gap-10 lg:grid-cols-12 lg:items-center">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            className="lg:col-span-7 space-y-6"
          >
            <div className="inline-flex items-center gap-2 rounded-full border border-[#A3FF12]/30 bg-[#A3FF12]/10 px-3.5 py-1 text-xs font-semibold text-[#A3FF12]">
              <span className="h-2 w-2 rounded-full bg-[#A3FF12] animate-pulse" />
              REAL-TIME AI CRICKET BROADCASTING
            </div>
            <h1 className="text-4xl font-black tracking-tight sm:text-6xl leading-[1.08]">
              Every Ball. <br />
              Every Moment. <br />
              <span className="text-[#A3FF12]">Every Prediction.</span>
            </h1>
            <p className="max-w-xl text-base text-slate-400 sm:text-lg">
              Sub-second WebSocket ball-by-ball delivery, Gemini-powered live commentary, grounded Match AI, over-by-over fan predictions, and moderated live stadium chat.
            </p>
            <div className="flex flex-wrap gap-4 pt-2">
              <button
                onClick={onEnterMatch}
                className="inline-flex items-center gap-2 rounded-xl bg-[#A3FF12] px-6 py-3.5 text-sm font-extrabold text-black lime-glow hover:bg-[#b5ff3b] transition"
              >
                Enter Live Match Centre <ArrowRight className="h-4 w-4" />
              </button>
              <button
                onClick={onOpenAuth}
                className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-6 py-3.5 text-sm font-bold text-white hover:bg-white/10 transition"
              >
                Create Fan Account
              </button>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            className="lg:col-span-5"
          >
            <div className="glass-card rounded-3xl p-6 lime-glow">
              <div className="flex items-center justify-between border-b border-white/10 pb-4">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-400">Live Match Preview</span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-red-500/20 px-2.5 py-0.5 text-xs font-bold text-red-400">
                  <span className="h-1.5 w-1.5 rounded-full bg-red-400 animate-ping" /> LIVE
                </span>
              </div>
              <div className="py-6">
                <div className="text-sm font-semibold text-slate-400">India vs Australia • T20</div>
                <div className="mt-2 flex items-baseline justify-between">
                  <div className="text-4xl font-black tracking-tight">
                    {latestBall ? `${latestBall.battingTeam || 'IND'} ${latestBall.totalScore}/${latestBall.totalWickets}` : 'IND 0/0'}
                  </div>
                  <div className="text-lg font-bold text-[#A3FF12]">
                    {latestBall ? `${latestBall.oversDisplay} ov` : '0.0 ov'}
                  </div>
                </div>
                <p className="mt-4 rounded-xl bg-black/40 p-3 text-xs text-slate-300 border border-white/5">
                  {latestBall?.commentary || 'Connecting to live ball-by-ball stream...'}
                </p>
              </div>
              <button
                onClick={onEnterMatch}
                className="w-full rounded-xl bg-white/10 py-2.5 text-xs font-bold uppercase tracking-wider text-white hover:bg-[#A3FF12] hover:text-black transition"
              >
                Open Full Broadcast View
              </button>
            </div>
          </motion.div>
        </div>

        <div className="mt-20 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { icon: Zap, title: 'Sub-Second Sync', desc: 'Sequence-ordered Socket.IO delivery with automatic missed-ball replay.' },
            { icon: Bot, title: 'Grounded Match AI', desc: 'Ask the Match answers strictly from live PostgreSQL match statistics.' },
            { icon: Trophy, title: 'Over Predictions', desc: 'Predict 0-5, 6-10, or 11+ runs every over and climb the leaderboard.' },
            { icon: ShieldCheck, title: 'Moderated Fan Chat', desc: 'Real-time stadium chat with rate limiting and AI toxicity filtering.' },
          ].map((f) => (
            <div key={f.title} className="glass-card rounded-2xl p-5">
              <f.icon className="h-6 w-6 text-[#A3FF12]" />
              <h3 className="mt-3 text-base font-bold">{f.title}</h3>
              <p className="mt-1.5 text-sm text-slate-400">{f.desc}</p>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
