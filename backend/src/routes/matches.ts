import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { authenticate, requireAdmin } from '../middleware/auth';
import { answerMatchQuestion, GroundedMatchStats, moderateChatMessage } from '../services/ai';
import { fromPrismaBucket, toPrismaBucket } from '../services/prediction';
import { generateNextBall, isSimulatorRunning, startSimulator, stopSimulator } from '../services/simulator';
import { broadcastToMatch } from '../services/socket';
import { checkChatRateLimit } from '../utils/rateLimiter';

export const matchesRouter = Router();

function getParamId(param: string | string[] | undefined): string {
  if (Array.isArray(param)) {
    return param[0] ?? '';
  }
  return param ?? '';
}

matchesRouter.get('/', async (_req, res) => {
  const matches = await prisma.match.findMany({
    include: {
      innings: { orderBy: { inningsNumber: 'asc' } },
    },
    orderBy: { createdAt: 'asc' },
  });
  res.json({ matches });
});

matchesRouter.get('/:id/balls', async (req, res) => {
  const matchId = getParamId(req.params.id);
  const sinceRaw = Number(req.query.since ?? 0);
  const since = Number.isFinite(sinceRaw) && sinceRaw >= 0 ? Math.floor(sinceRaw) : 0;

  const balls = await prisma.ball.findMany({
    where: { matchId, seq: { gt: since } },
    orderBy: { seq: 'asc' },
    include: { commentary: true },
    take: 500,
  });

  res.json({
    balls: balls.map((b) => ({
      type: 'ball',
      matchId: b.matchId,
      seq: b.seq,
      inningsNumber: b.inningsNumber,
      overNumber: b.overNumber,
      ballInOver: b.ballInOver,
      legalBallNumber: b.legalBallNumber,
      batter: b.batter,
      nonStriker: b.nonStriker,
      bowler: b.bowler,
      runsBatter: b.runsBatter,
      runsExtras: b.runsExtras,
      totalRuns: b.totalRuns,
      extraType: b.extraType,
      isLegal: b.isLegal,
      isWicket: b.isWicket,
      wicketType: b.wicketType,
      dismissedBatter: b.dismissedBatter,
      wagonZone: b.wagonZone,
      totalScore: b.totalScore,
      totalWickets: b.totalWickets,
      oversDisplay: b.oversDisplay,
      commentary: b.commentary?.text ?? null,
      createdAt: b.createdAt.toISOString(),
    })),
  });
});

const predictionSchema = z.object({
  innings: z.number().int().min(1),
  over: z.number().int().min(1).max(50),
  bucket: z.enum(['0-5', '6-10', '11+']),
});

matchesRouter.post('/:id/predictions', authenticate, async (req, res) => {
  const matchId = getParamId(req.params.id);
  const parsed = predictionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid prediction payload', details: parsed.error.flatten() });
    return;
  }

  const { innings, over, bucket } = parsed.data;
  const match = await prisma.match.findUnique({ where: { id: matchId } });
  if (!match) {
    res.status(404).json({ error: 'Match not found' });
    return;
  }

  // Lock predictions once the over has started
  const existingBallInOver = await prisma.ball.findFirst({
    where: { matchId, inningsNumber: innings, overNumber: over },
  });
  if (existingBallInOver || innings < match.currentInnings) {
    res.status(409).json({ error: `Over ${over} in innings ${innings} has already started or completed.` });
    return;
  }

  try {
    const created = await prisma.prediction.create({
      data: {
        matchId,
        userId: req.user!.id,
        innings,
        over,
        bucket: toPrismaBucket(bucket),
      },
    });
    res.status(201).json({
      prediction: {
        ...created,
        bucket: fromPrismaBucket(created.bucket),
      },
    });
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code;
    if (code === 'P2002') {
      res.status(409).json({ error: 'You have already submitted a prediction for this over.' });
      return;
    }
    throw err;
  }
});

matchesRouter.get('/:id/predictions/me', authenticate, async (req, res) => {
  const matchId = getParamId(req.params.id);
  const predictions = await prisma.prediction.findMany({
    where: { matchId, userId: req.user!.id },
    orderBy: [{ innings: 'desc' }, { over: 'desc' }],
    take: 30,
  });
  res.json({
    predictions: predictions.map((p) => ({
      ...p,
      bucket: fromPrismaBucket(p.bucket),
    })),
  });
});

matchesRouter.get('/:id/leaderboard', async (req, res) => {
  const matchId = getParamId(req.params.id);
  const entries = await prisma.leaderboardEntry.findMany({
    where: { matchId },
    orderBy: [{ points: 'desc' }, { exactHits: 'desc' }, { bestStreak: 'desc' }],
    include: { user: { select: { id: true, name: true } } },
    take: 50,
  });

  res.json({
    leaderboard: entries.map((e, idx) => ({
      rank: idx + 1,
      userId: e.userId,
      name: e.user.name,
      points: e.points,
      exactHits: e.exactHits,
      adjacentHits: e.adjacentHits,
      totalPredictions: e.totalPredictions,
      accuracy: e.totalPredictions > 0 ? Math.round((e.exactHits / e.totalPredictions) * 100) : 0,
      currentStreak: e.currentStreak,
      bestStreak: e.bestStreak,
    })),
  });
});

matchesRouter.get('/:id/chat', async (req, res) => {
  const matchId = getParamId(req.params.id);
  const messages = await prisma.chatMessage.findMany({
    where: { matchId },
    orderBy: { createdAt: 'desc' },
    take: 50,
  });
  res.json({ messages: messages.reverse() });
});

const chatSchema = z.object({
  text: z.string().min(1).max(300),
});

matchesRouter.post('/:id/chat', authenticate, async (req, res) => {
  const matchId = getParamId(req.params.id);
  const parsed = chatSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Message text must be 1-300 characters' });
    return;
  }

  if (!checkChatRateLimit(req.user!.id, 5, 10_000)) {
    res.status(429).json({ error: 'Rate limit exceeded: max 5 messages per 10 seconds.' });
    return;
  }

  const mod = await moderateChatMessage(parsed.data.text);
  if (!mod.allowed) {
    res.status(422).json({ error: mod.reason || 'Message blocked by moderation' });
    return;
  }

  const msg = await prisma.chatMessage.create({
    data: {
      matchId,
      userId: req.user!.id,
      username: req.user!.name,
      text: parsed.data.text.trim(),
      moderationStatus: 'APPROVED',
    },
  });

  broadcastToMatch(matchId, 'chat', msg);
  res.status(201).json({ message: msg });
});

const askSchema = z.object({
  question: z.string().min(2).max(300),
});

matchesRouter.post('/:id/ask', async (req, res) => {
  const matchId = getParamId(req.params.id);
  const parsed = askSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Question must be 2-300 characters' });
    return;
  }

  const match = await prisma.match.findUnique({ where: { id: matchId } });
  if (!match) {
    res.status(404).json({ error: 'Match not found' });
    return;
  }

  const innings = await prisma.innings.findUnique({
    where: { matchId_inningsNumber: { matchId, inningsNumber: match.currentInnings } },
  });

  const balls = await prisma.ball.findMany({
    where: { matchId, inningsNumber: match.currentInnings },
    orderBy: { seq: 'asc' },
  });

  const batterMap = new Map<string, { runs: number; balls: number }>();
  const bowlerMap = new Map<string, { runs: number; wickets: number }>();
  for (const b of balls) {
    const bat = batterMap.get(b.batter) ?? { runs: 0, balls: 0 };
    bat.runs += b.runsBatter;
    if (b.isLegal) bat.balls += 1;
    batterMap.set(b.batter, bat);

    const bowl = bowlerMap.get(b.bowler) ?? { runs: 0, wickets: 0 };
    bowl.runs += b.totalRuns;
    if (b.isWicket) bowl.wickets += 1;
    bowlerMap.set(b.bowler, bowl);
  }

  let topScorer: GroundedMatchStats['topScorer'] = null;
  for (const [name, s] of batterMap.entries()) {
    if (!topScorer || s.runs > topScorer.runs) {
      topScorer = { name, runs: s.runs, balls: s.balls };
    }
  }

  const lastBall = balls[balls.length - 1];
  const currentBowler = lastBall
    ? { name: lastBall.bowler, ...(bowlerMap.get(lastBall.bowler) ?? { runs: 0, wickets: 0 }) }
    : null;

  let previousOverSummary: string | null = null;
  if (lastBall && lastBall.overNumber > 1) {
    const prevOverNum = lastBall.overNumber - 1;
    const prevBalls = balls.filter((b) => b.overNumber === prevOverNum);
    const prevRuns = prevBalls.reduce((sum, b) => sum + b.totalRuns, 0);
    const prevWickets = prevBalls.filter((b) => b.isWicket).length;
    previousOverSummary = `Over ${prevOverNum}: ${prevRuns} runs, ${prevWickets} wicket(s).`;
  }

  const stats: GroundedMatchStats = {
    matchTitle: match.title,
    status: match.status,
    currentInnings: match.currentInnings,
    battingTeam: innings?.battingTeam ?? match.teamAShort,
    bowlingTeam: innings?.bowlingTeam ?? match.teamBShort,
    score: `${innings?.runs ?? 0}/${innings?.wickets ?? 0}`,
    overs: innings?.overs ?? '0.0',
    runRate: innings?.runRate ?? 0,
    target: innings?.target ?? null,
    topScorer,
    currentBowler,
    previousOverSummary,
    totalBallsRecorded: balls.length,
  };

  const answer = await answerMatchQuestion(parsed.data.question, stats);
  res.json({ answer });
});

matchesRouter.post('/:id/simulate', authenticate, requireAdmin, async (req, res) => {
  const action = (req.body?.action as string) || 'step';
  if (action === 'start') {
    startSimulator();
    res.json({ running: true, message: 'Simulator started' });
    return;
  }
  if (action === 'stop') {
    stopSimulator();
    res.json({ running: false, message: 'Simulator stopped' });
    return;
  }

  const ball = await generateNextBall();
  res.json({ running: isSimulatorRunning(), ball });
});
