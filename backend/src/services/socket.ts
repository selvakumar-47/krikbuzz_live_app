import { Server as HttpServer } from 'http';
import { Server, Socket } from 'socket.io';
import Redis from 'ioredis';
import { env } from '../config/env';
import { prisma } from '../lib/prisma';

let io: Server | null = null;
let redisPub: Redis | null = null;
let redisSub: Redis | null = null;

export interface BallEventPayload {
  type: 'ball';
  matchId: string;
  seq: number;
  inningsNumber: number;
  overNumber: number;
  ballInOver: number;
  legalBallNumber: number;
  batter: string;
  nonStriker: string;
  bowler: string;
  runsBatter: number;
  runsExtras: number;
  totalRuns: number;
  extraType: string | null;
  isLegal: boolean;
  isWicket: boolean;
  wicketType: string | null;
  dismissedBatter: string | null;
  wagonZone: number;
  totalScore: number;
  totalWickets: number;
  oversDisplay: string;
  runRate: number;
  battingTeam: string;
  bowlingTeam: string;
  target: number | null;
  commentary: string | null;
  createdAt: string;
}

export function getIO(): Server | null {
  return io;
}

export function initSocketServer(httpServer: HttpServer): Server {
  io = new Server(httpServer, {
    path: '/ws',
    cors: {
      origin: env.corsOrigin === '*' ? '*' : env.corsOrigin.split(','),
      methods: ['GET', 'POST'],
      credentials: true,
    },
  });

  if (env.redisUrl) {
    redisPub = new Redis(env.redisUrl);
    redisSub = new Redis(env.redisUrl);
    redisSub.subscribe('krikbuzz:events').catch(() => {});
    redisSub.on('message', (_channel, raw) => {
      try {
        const parsed = JSON.parse(raw) as { room: string; event: string; payload: unknown };
        io?.to(parsed.room).emit(parsed.event, parsed.payload);
      } catch {
        // Ignore malformed pubsub payload
      }
    });
  }

  io.on('connection', async (socket: Socket) => {
    const matchId = String(socket.handshake.query.matchId || 'demo');
    const sinceParam = Number(socket.handshake.query.since ?? 0);
    const since = Number.isFinite(sinceParam) && sinceParam >= 0 ? Math.floor(sinceParam) : 0;
    const room = `match:${matchId}`;

    // Buffer live events during replay so missed balls arrive strictly before newer live balls
    let replaying = true;
    const liveQueue: Array<{ seq: number; payload: BallEventPayload }> = [];

    const onLiveBall = (payload: BallEventPayload) => {
      if (replaying) {
        liveQueue.push({ seq: payload.seq, payload });
      }
    };

    socket.data.onLiveBall = onLiveBall;

    try {
      const missedBalls = await prisma.ball.findMany({
        where: { matchId, seq: { gt: since } },
        orderBy: { seq: 'asc' },
        include: { commentary: true },
        take: 500,
      });

      const inningsList = await prisma.innings.findMany({ where: { matchId } });
      const inningsMap = new Map(inningsList.map((inn) => [inn.inningsNumber, inn]));

      let lastSentSeq = since;
      for (const b of missedBalls) {
        const inn = inningsMap.get(b.inningsNumber);
        const payload: BallEventPayload = {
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
          runRate: inn?.runRate ?? 0,
          battingTeam: inn?.battingTeam ?? 'IND',
          bowlingTeam: inn?.bowlingTeam ?? 'AUS',
          target: inn?.target ?? null,
          commentary: b.commentary?.text ?? null,
          createdAt: b.createdAt.toISOString(),
        };
        socket.emit('ball', payload);
        lastSentSeq = b.seq;
      }

      await socket.join(room);
      replaying = false;

      for (const queued of liveQueue.sort((a, b) => a.seq - b.seq)) {
        if (queued.seq > lastSentSeq) {
          socket.emit('ball', queued.payload);
          lastSentSeq = queued.seq;
        }
      }
    } catch {
      await socket.join(room);
    }
  });

  return io;
}

export function broadcastToMatch(matchId: string, event: string, payload: unknown): void {
  const room = `match:${matchId}`;
  if (redisPub) {
    redisPub.publish('krikbuzz:events', JSON.stringify({ room, event, payload })).catch(() => {
      io?.to(room).emit(event, payload);
    });
    return;
  }
  io?.to(room).emit(event, payload);
}
