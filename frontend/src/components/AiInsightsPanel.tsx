import { useEffect, useRef, useState } from 'react';
import { Bot, MessageSquare, Send, Sparkles } from 'lucide-react';
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { apiFetch } from '../lib/api';
import { BallEvent, ChatMessage, User } from '../types';

interface Props {
  matchId: string;
  balls: BallEvent[];
  chatMessages: ChatMessage[];
  user: User | null;
  onRequireAuth: () => void;
}

export function AiInsightsPanel({ matchId, balls, chatMessages, user, onRequireAuth }: Props) {
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  const [asking, setAsking] = useState(false);

  const [chatText, setChatText] = useState('');
  const [chatError, setChatError] = useState('');
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages]);

  // Compute win probability series from ball-by-ball run rate & wickets
  const winProbData = balls.slice(-15).map((b) => {
    const rr = b.legalBallNumber > 0 ? (b.totalScore * 6) / b.legalBallNumber : 7;
    const raw = 50 + (rr - 7.5) * 4 - b.totalWickets * 3.5;
    const batWin = Math.max(10, Math.min(92, Math.round(raw)));
    return {
      over: `${b.overNumber - 1}.${b.ballInOver}`,
      winProb: batWin,
    };
  });

  async function handleAsk(e: React.FormEvent) {
    e.preventDefault();
    if (!question.trim()) return;
    setAsking(true);
    try {
      const res = await apiFetch<{ answer: string }>(`/api/matches/${matchId}/ask`, {
        method: 'POST',
        body: JSON.stringify({ question }),
      });
      setAnswer(res.answer);
    } catch (err: unknown) {
      setAnswer(err instanceof Error ? err.message : 'Unable to answer right now.');
    } finally {
      setAsking(false);
    }
  }

  async function handleSendChat(e: React.FormEvent) {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }
    if (!chatText.trim()) return;
    setChatError('');
    try {
      await apiFetch(`/api/matches/${matchId}/chat`, {
        method: 'POST',
        body: JSON.stringify({ text: chatText }),
      });
      setChatText('');
    } catch (err: unknown) {
      setChatError(err instanceof Error ? err.message : 'Message failed');
    }
  }

  return (
    <div className="space-y-5">
      {/* Live Win Probability */}
      <div className="glass-card rounded-2xl p-4">
        <div className="flex items-center justify-between mb-2">
          <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-400">
            <Sparkles className="h-4 w-4 text-[#A3FF12]" /> Live Win Probability
          </h3>
          <span className="text-xs font-black text-[#A3FF12]">
            {winProbData.length > 0 ? `${winProbData[winProbData.length - 1].winProb}%` : '50%'}
          </span>
        </div>
        <div className="h-32 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={winProbData}>
              <defs>
                <linearGradient id="winGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#A3FF12" stopOpacity={0.45} />
                  <stop offset="95%" stopColor="#A3FF12" stopOpacity={0} />
                </linearGradient>
              </defs>
              <XAxis dataKey="over" hide />
              <YAxis domain={[0, 100]} hide />
              <Tooltip
                contentStyle={{ backgroundColor: '#0D1526', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 10 }}
              />
              <Area type="monotone" dataKey="winProb" stroke="#A3FF12" strokeWidth={2} fill="url(#winGrad)" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Ask the Match */}
      <div className="glass-card rounded-2xl p-4 space-y-3">
        <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-400">
          <Bot className="h-4 w-4 text-[#A3FF12]" /> Ask the Match AI
        </h3>
        <form onSubmit={handleAsk} className="flex gap-2">
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Who is the top scorer?"
            className="flex-1 rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-xs text-white outline-none focus:border-[#A3FF12]"
          />
          <button
            type="submit"
            disabled={asking}
            className="rounded-xl bg-[#A3FF12] px-3 py-2 text-xs font-black text-black hover:bg-[#b5ff3b] disabled:opacity-50"
          >
            {asking ? '...' : 'Ask'}
          </button>
        </form>
        {answer && (
          <div className="rounded-xl bg-black/40 p-3 text-xs text-slate-200 border border-white/5 leading-relaxed">
            {answer}
          </div>
        )}
      </div>

      {/* Fan Chat */}
      <div className="glass-card rounded-2xl p-4 flex flex-col h-80">
        <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">
          <MessageSquare className="h-4 w-4 text-[#A3FF12]" /> Live Fan Chat
        </h3>
        <div className="flex-1 space-y-2 overflow-y-auto pr-1">
          {chatMessages.map((m) => (
            <div key={m.id} className="rounded-xl bg-black/35 px-3 py-2 text-xs">
              <span className="font-bold text-[#A3FF12]">{m.username}: </span>
              <span className="text-slate-200">{m.text}</span>
            </div>
          ))}
          {chatMessages.length === 0 && <p className="text-xs text-slate-500">No messages yet. Say hello!</p>}
          <div ref={chatEndRef} />
        </div>
        {chatError && <p className="mt-1.5 text-[11px] text-red-400">{chatError}</p>}
        <form onSubmit={handleSendChat} className="mt-3 flex gap-2">
          <input
            type="text"
            value={chatText}
            onChange={(e) => setChatText(e.target.value)}
            placeholder={user ? 'Cheer for your team...' : 'Sign in to chat...'}
            className="flex-1 rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-xs text-white outline-none focus:border-[#A3FF12]"
          />
          <button
            type="submit"
            className="rounded-xl bg-white/10 px-3 py-2 text-white hover:bg-[#A3FF12] hover:text-black transition"
          >
            <Send className="h-3.5 w-3.5" />
          </button>
        </form>
      </div>
    </div>
  );
}
