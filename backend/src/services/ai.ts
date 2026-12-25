import { GoogleGenAI } from '@google/genai';
import { env } from '../config/env';

const genAI = env.geminiApiKey ? new GoogleGenAI({ apiKey: env.geminiApiKey }) : null;

export interface BallContext {
  seq: number;
  inningsNumber: number;
  overNumber: number;
  ballInOver: number;
  batter: string;
  bowler: string;
  runsBatter: number;
  runsExtras: number;
  totalRuns: number;
  extraType: string | null;
  isWicket: boolean;
  wicketType: string | null;
  totalScore: number;
  totalWickets: number;
  oversDisplay: string;
}

export function buildFallbackCommentary(ball: BallContext): string {
  const overLabel = `${ball.overNumber - 1}.${ball.ballInOver}`;
  if (ball.isWicket) {
    return `${overLabel}: OUT! ${ball.bowler} strikes, ${ball.batter} departs (${ball.wicketType || 'caught'})! Score ${ball.totalScore}/${ball.totalWickets}.`;
  }
  if (ball.extraType === 'WD') {
    return `${overLabel}: Wide down the leg side from ${ball.bowler}, ${ball.totalRuns} extra run(s) added.`;
  }
  if (ball.extraType === 'NB') {
    return `${overLabel}: No-ball from ${ball.bowler}! ${ball.batter} takes ${ball.runsBatter} off it.`;
  }
  if (ball.runsBatter === 6) {
    return `${overLabel}: MAXIMUM! ${ball.batter} launches ${ball.bowler} deep into the stands for SIX!`;
  }
  if (ball.runsBatter === 4) {
    return `${overLabel}: CRACKING FOUR! ${ball.batter} pierces the gap off ${ball.bowler}.`;
  }
  if (ball.totalRuns === 0) {
    return `${overLabel}: Tight delivery from ${ball.bowler}, ${ball.batter} defends solidly. Dot ball.`;
  }
  return `${overLabel}: ${ball.batter} works ${ball.bowler} for ${ball.totalRuns} run${ball.totalRuns > 1 ? 's' : ''}.`;
}

export async function generateBallCommentary(ball: BallContext): Promise<{ text: string; source: 'gemini' | 'fallback' }> {
  if (!genAI) {
    return { text: buildFallbackCommentary(ball), source: 'fallback' };
  }

  try {
    const prompt = `You are a live cricket broadcaster. Write ONE crisp, exciting, accurate commentary line (max 22 words) using ONLY these verified facts:
Over: ${ball.overNumber - 1}.${ball.ballInOver}, Bowler: ${ball.bowler}, Batter: ${ball.batter}, Batter Runs: ${ball.runsBatter}, Extras: ${ball.runsExtras} (${ball.extraType || 'none'}), Wicket: ${ball.isWicket ? ball.wicketType || 'out' : 'no'}, Score: ${ball.totalScore}/${ball.totalWickets}.`;

    const response = await genAI.models.generateContent({
      model: env.geminiModel,
      contents: prompt,
    });
    const text = response.text?.trim();
    if (text) {
      return { text: text.replace(/\n+/g, ' '), source: 'gemini' };
    }
  } catch {
    // Fallback below
  }
  return { text: buildFallbackCommentary(ball), source: 'fallback' };
}

const ABUSIVE_PATTERNS = [
  /\b(idiot|stupid|moron|loser|scam|trash|garbage|hate|kill|die|abuse|fuck|shit|bitch|asshole|bastard)\b/i,
];

export async function moderateChatMessage(text: string): Promise<{ allowed: boolean; reason?: string }> {
  const trimmed = text.trim();
  if (!trimmed || trimmed.length > 300) {
    return { allowed: false, reason: 'Message must be between 1 and 300 characters.' };
  }

  for (const pattern of ABUSIVE_PATTERNS) {
    if (pattern.test(trimmed)) {
      return { allowed: false, reason: 'Message blocked by moderation policy.' };
    }
  }

  if (!genAI) {
    return { allowed: true };
  }

  try {
    const response = await genAI.models.generateContent({
      model: env.geminiModel,
      contents: `Classify this live sports fan chat message as SAFE or UNSAFE (abusive, hateful, harassing, spam, or profanity). Reply with only SAFE or UNSAFE.\nMessage: "${trimmed}"`,
    });
    const verdict = response.text?.trim().toUpperCase();
    if (verdict?.includes('UNSAFE')) {
      return { allowed: false, reason: 'Message blocked by AI moderation.' };
    }
  } catch {
    // Fallback already ran above
  }

  return { allowed: true };
}

export interface GroundedMatchStats {
  matchTitle: string;
  status: string;
  currentInnings: number;
  battingTeam: string;
  bowlingTeam: string;
  score: string;
  overs: string;
  runRate: number;
  target: number | null;
  topScorer: { name: string; runs: number; balls: number } | null;
  currentBowler: { name: string; runs: number; wickets: number } | null;
  previousOverSummary: string | null;
  totalBallsRecorded: number;
}

export function buildGroundedFallbackAnswer(question: string, stats: GroundedMatchStats): string {
  const q = question.toLowerCase();

  if (q.includes('top scorer') || q.includes('highest') || q.includes('most runs')) {
    if (!stats.topScorer) return 'No batting data is available yet in the database.';
    return `The top scorer is ${stats.topScorer.name} with ${stats.topScorer.runs} runs off ${stats.topScorer.balls} balls.`;
  }
  if (q.includes('score') && !q.includes('scorer')) {
    return `${stats.battingTeam} are ${stats.score} in ${stats.overs} overs (Innings ${stats.currentInnings}).`;
  }
  if (q.includes('wicket')) {
    const wickets = stats.score.split('/')[1] || '0';
    return `${wickets} wicket(s) have fallen so far in Innings ${stats.currentInnings}.`;
  }
  if (q.includes('bowler') || q.includes('bowling')) {
    if (!stats.currentBowler) return 'No bowler data is available yet.';
    return `${stats.currentBowler.name} is currently bowling (${stats.currentBowler.wickets} wicket(s), ${stats.currentBowler.runs} runs conceded).`;
  }
  if (q.includes('previous over') || q.includes('last over')) {
    return stats.previousOverSummary || 'No completed over is available yet.';
  }
  if (q.includes('run rate') || q.includes('crr')) {
    return `The current run rate is ${stats.runRate.toFixed(2)} runs per over.`;
  }

  return `Based on the stored match data for ${stats.matchTitle}: ${stats.battingTeam} are ${stats.score} in ${stats.overs} overs (RR: ${stats.runRate.toFixed(2)}). I can only answer questions about recorded match scores, wickets, batters, bowlers, run rate, and overs.`;
}

export async function answerMatchQuestion(question: string, stats: GroundedMatchStats): Promise<string> {
  if (!genAI) {
    return buildGroundedFallbackAnswer(question, stats);
  }

  try {
    const prompt = `You are KRIKBUZZ LIVE Match Assistant. Answer the user's question using ONLY the verified PostgreSQL match data below.
If the question cannot be answered from this data (e.g. weather, future outcomes, unrelated topics), politely refuse and state what match data is available. Never invent numbers or names.

VERIFIED MATCH DATA:
${JSON.stringify(stats, null, 2)}

QUESTION: ${question}`;

    const response = await genAI.models.generateContent({
      model: env.geminiModel,
      contents: prompt,
    });
    const text = response.text?.trim();
    if (text) return text;
  } catch {
    // Fallback below
  }

  return buildGroundedFallbackAnswer(question, stats);
}
