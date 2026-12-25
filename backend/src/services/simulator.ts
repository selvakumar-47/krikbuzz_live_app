import { prisma } from '../lib/prisma';
import { buildFallbackCommentary, generateBallCommentary } from './ai';
import { scoreOverPredictions } from './prediction';
import { BallEventPayload, broadcastToMatch } from './socket';

const TEAM_A_PLAYERS = [
  'R. Sharma',
  'S. Gill',
  'V. Kohli',
  'S. Yadav',
  'R. Pant',
  'H. Pandya',
  'R. Jadeja',
  'A. Patel',
  'K. Yadav',
  'J. Bumrah',
  'M. Siraj',
];

const TEAM_B_PLAYERS = [
  'T. Head',
  'M. Marsh',
  'S. Smith',
  'G. Maxwell',
  'M. Stoinis',
  'T. David',
  'M. Wade',
  'P. Cummins',
  'M. Starc',
  'A. Zampa',
  'J. Hazlewood',
];

interface SimulatorState {
  matchId: string;
  inningsNumber: number;
  battingTeam: string;
  bowlingTeam: string;
  batters: string[];
  bowlers: string[];
  strikerIdx: number;
  nonStrikerIdx: number;
  nextBatterIdx: number;
  bowlerIdx: number;
  runs: number;
  wickets: number;
  legalBalls: number;
  overRuns: number;
  seq: number;
  target: number | null;
}

let timer: NodeJS.Timeout | null = null;
let simState: SimulatorState | null = null;
let isTicking = false;

function formatOvers(legalBalls: number): string {
  return `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`;
}

function calcRunRate(runs: number, legalBalls: number): number {
  if (legalBalls === 0) return 0;
  return Number(((runs * 6) / legalBalls).toFixed(2));
}

function pickOutcome(): {
  runsBatter: number;
  runsExtras: number;
  extraType: string | null;
  isLegal: boolean;
  isWicket: boolean;
  wicketType: string | null;
} {
  const r = Math.random();
  if (r < 0.30) return { runsBatter: 0, runsExtras: 0, extraType: null, isLegal: true, isWicket: false, wicketType: null };
  if (r < 0.62) return { runsBatter: 1, runsExtras: 0, extraType: null, isLegal: true, isWicket: false, wicketType: null };
  if (r < 0.74) return { runsBatter: 2, runsExtras: 0, extraType: null, isLegal: true, isWicket: false, wicketType: null };
  if (r < 0.76) return { runsBatter: 3, runsExtras: 0, extraType: null, isLegal: true, isWicket: false, wicketType: null };
  if (r < 0.87) return { runsBatter: 4, runsExtras: 0, extraType: null, isLegal: true, isWicket: false, wicketType: null };
  if (r < 0.93) return { runsBatter: 6, runsExtras: 0, extraType: null, isLegal: true, isWicket: false, wicketType: null };
  if (r < 0.96) return { runsBatter: 0, runsExtras: 1, extraType: 'WD', isLegal: false, isWicket: false, wicketType: null };
  if (r < 0.975) return { runsBatter: 1, runsExtras: 1, extraType: 'NB', isLegal: false, isWicket: false, wicketType: null };

  const wicketTypes = ['caught', 'bowled', 'lbw', 'run out'];
  return {
    runsBatter: 0,
    runsExtras: 0,
    extraType: null,
    isLegal: true,
    isWicket: true,
    wicketType: wicketTypes[Math.floor(Math.random() * wicketTypes.length)],
  };
}

export async function ensureDemoMatchInitialized(): Promise<SimulatorState> {
  if (simState) return simState;

  let match = await prisma.match.findUnique({ where: { id: 'demo' } });
  if (!match) {
    match = await prisma.match.create({
      data: {
        id: 'demo',
        title: 'India vs Australia — T20 Live Clash',
        teamA: 'India',
        teamB: 'Australia',
        teamAShort: 'IND',
        teamBShort: 'AUS',
        venue: 'Melbourne Cricket Ground',
        status: 'LIVE',
        format: 'T20',
        oversLimit: 20,
        currentInnings: 1,
        simulatorRunning: true,
      },
    });
  }

  // Also seed upcoming & completed matches for Dashboard richness
  await prisma.match.upsert({
    where: { id: 'eng-sa-2026' },
    create: {
      id: 'eng-sa-2026',
      title: 'England vs South Africa — 2nd T20I',
      teamA: 'England',
      teamB: 'South Africa',
      teamAShort: 'ENG',
      teamBShort: 'SA',
      venue: 'Lord\'s, London',
      status: 'UPCOMING',
      format: 'T20',
      oversLimit: 20,
      currentInnings: 1,
      simulatorRunning: false,
    },
    update: {},
  });

  await prisma.match.upsert({
    where: { id: 'nz-pak-2026' },
    create: {
      id: 'nz-pak-2026',
      title: 'New Zealand vs Pakistan — 1st T20I',
      teamA: 'New Zealand',
      teamB: 'Pakistan',
      teamAShort: 'NZ',
      teamBShort: 'PAK',
      venue: 'Eden Park, Auckland',
      status: 'COMPLETED',
      format: 'T20',
      oversLimit: 20,
      currentInnings: 2,
      simulatorRunning: false,
    },
    update: {},
  });

  const lastBall = await prisma.ball.findFirst({
    where: { matchId: 'demo' },
    orderBy: { seq: 'desc' },
  });

  const currentInningsNum = match.currentInnings;
  let innings = await prisma.innings.findUnique({
    where: { matchId_inningsNumber: { matchId: 'demo', inningsNumber: currentInningsNum } },
  });

  const isTeamABatting = currentInningsNum % 2 === 1;
  if (!innings) {
    innings = await prisma.innings.create({
      data: {
        matchId: 'demo',
        inningsNumber: currentInningsNum,
        battingTeam: isTeamABatting ? 'IND' : 'AUS',
        bowlingTeam: isTeamABatting ? 'AUS' : 'IND',
      },
    });
  }

  simState = {
    matchId: 'demo',
    inningsNumber: currentInningsNum,
    battingTeam: innings.battingTeam,
    bowlingTeam: innings.bowlingTeam,
    batters: isTeamABatting ? TEAM_A_PLAYERS : TEAM_B_PLAYERS,
    bowlers: isTeamABatting ? TEAM_B_PLAYERS.slice(6) : TEAM_A_PLAYERS.slice(6),
    strikerIdx: 0,
    nonStrikerIdx: 1,
    nextBatterIdx: 2,
    bowlerIdx: 0,
    runs: innings.runs,
    wickets: innings.wickets,
    legalBalls: innings.legalBalls,
    overRuns: 0,
    seq: lastBall?.seq ?? 0,
    target: innings.target,
  };

  return simState;
}

export async function generateNextBall(): Promise<BallEventPayload | null> {
  if (isTicking) return null;
  isTicking = true;

  try {
    const state = await ensureDemoMatchInitialized();
    const outcome = pickOutcome();

    const batter = state.batters[state.strikerIdx];
    const nonStriker = state.batters[state.nonStrikerIdx];
    const bowler = state.bowlers[state.bowlerIdx];

    const totalRunsOnBall = outcome.runsBatter + outcome.runsExtras;
    state.runs += totalRunsOnBall;
    state.overRuns += totalRunsOnBall;
    if (outcome.isWicket) {
      state.wickets += 1;
    }
    if (outcome.isLegal) {
      state.legalBalls += 1;
    }

    state.seq += 1;
    const overNumber = Math.floor((state.legalBalls - (outcome.isLegal ? 1 : 0)) / 6) + 1;
    const ballInOver = outcome.isLegal ? ((state.legalBalls - 1) % 6) + 1 : (state.legalBalls % 6) + 1;
    const oversDisplay = formatOvers(state.legalBalls);
    const runRate = calcRunRate(state.runs, state.legalBalls);
    const wagonZone = Math.floor(Math.random() * 8);

    const fallbackText = buildFallbackCommentary({
      seq: state.seq,
      inningsNumber: state.inningsNumber,
      overNumber,
      ballInOver,
      batter,
      bowler,
      runsBatter: outcome.runsBatter,
      runsExtras: outcome.runsExtras,
      totalRuns: totalRunsOnBall,
      extraType: outcome.extraType,
      isWicket: outcome.isWicket,
      wicketType: outcome.wicketType,
      totalScore: state.runs,
      totalWickets: state.wickets,
      oversDisplay,
    });

    const createdBall = await prisma.ball.create({
      data: {
        matchId: state.matchId,
        inningsNumber: state.inningsNumber,
        seq: state.seq,
        overNumber,
        ballInOver,
        legalBallNumber: state.legalBalls,
        batter,
        nonStriker,
        bowler,
        runsBatter: outcome.runsBatter,
        runsExtras: outcome.runsExtras,
        totalRuns: totalRunsOnBall,
        extraType: outcome.extraType,
        isLegal: outcome.isLegal,
        isWicket: outcome.isWicket,
        wicketType: outcome.wicketType,
        dismissedBatter: outcome.isWicket ? batter : null,
        wagonZone,
        totalScore: state.runs,
        totalWickets: state.wickets,
        oversDisplay,
      },
    });

    await prisma.commentary.create({
      data: {
        matchId: state.matchId,
        ballId: createdBall.id,
        seq: state.seq,
        text: fallbackText,
        source: 'fallback',
      },
    });

    await prisma.innings.update({
      where: { matchId_inningsNumber: { matchId: state.matchId, inningsNumber: state.inningsNumber } },
      data: {
        runs: state.runs,
        wickets: state.wickets,
        legalBalls: state.legalBalls,
        overs: oversDisplay,
        runRate,
      },
    });

    const payload: BallEventPayload = {
      type: 'ball',
      matchId: state.matchId,
      seq: state.seq,
      inningsNumber: state.inningsNumber,
      overNumber,
      ballInOver,
      legalBallNumber: state.legalBalls,
      batter,
      nonStriker,
      bowler,
      runsBatter: outcome.runsBatter,
      runsExtras: outcome.runsExtras,
      totalRuns: totalRunsOnBall,
      extraType: outcome.extraType,
      isLegal: outcome.isLegal,
      isWicket: outcome.isWicket,
      wicketType: outcome.wicketType,
      dismissedBatter: outcome.isWicket ? batter : null,
      wagonZone,
      totalScore: state.runs,
      totalWickets: state.wickets,
      oversDisplay,
      runRate,
      battingTeam: state.battingTeam,
      bowlingTeam: state.bowlingTeam,
      target: state.target,
      commentary: fallbackText,
      createdAt: createdBall.createdAt.toISOString(),
    };

    broadcastToMatch(state.matchId, 'ball', payload);

    // Async AI commentary upgrade without blocking score updates
    void generateBallCommentary({
      seq: state.seq,
      inningsNumber: state.inningsNumber,
      overNumber,
      ballInOver,
      batter,
      bowler,
      runsBatter: outcome.runsBatter,
      runsExtras: outcome.runsExtras,
      totalRuns: totalRunsOnBall,
      extraType: outcome.extraType,
      isWicket: outcome.isWicket,
      wicketType: outcome.wicketType,
      totalScore: state.runs,
      totalWickets: state.wickets,
      oversDisplay,
    }).then(async (aiRes) => {
      if (aiRes.source === 'gemini') {
        await prisma.commentary.update({
          where: { ballId: createdBall.id },
          data: { text: aiRes.text, source: 'gemini' },
        });
        broadcastToMatch(state.matchId, 'commentary', { seq: createdBall.seq, text: aiRes.text });
      }
    });

    // Striker rotation
    if (outcome.isWicket) {
      if (state.nextBatterIdx < state.batters.length) {
        state.strikerIdx = state.nextBatterIdx;
        state.nextBatterIdx += 1;
      }
    } else if (outcome.runsBatter % 2 === 1) {
      const tmp = state.strikerIdx;
      state.strikerIdx = state.nonStrikerIdx;
      state.nonStrikerIdx = tmp;
    }

    // End of over check
    const isOverComplete = outcome.isLegal && state.legalBalls > 0 && state.legalBalls % 6 === 0;
    if (isOverComplete) {
      const completedOverRuns = state.overRuns;
      state.overRuns = 0;
      const tmp = state.strikerIdx;
      state.strikerIdx = state.nonStrikerIdx;
      state.nonStrikerIdx = tmp;
      state.bowlerIdx = (state.bowlerIdx + 1) % state.bowlers.length;

      await scoreOverPredictions(state.matchId, state.inningsNumber, overNumber, completedOverRuns);
    }

    // Innings completion check (10 wickets or 20 overs)
    if (state.wickets >= 10 || state.legalBalls >= 120) {
      await prisma.innings.update({
        where: { matchId_inningsNumber: { matchId: state.matchId, inningsNumber: state.inningsNumber } },
        data: { isCompleted: true },
      });

      const nextInnings = state.inningsNumber + 1;
      const isTeamABatting = nextInnings % 2 === 1;
      const nextTarget = nextInnings % 2 === 0 ? state.runs + 1 : null;

      await prisma.innings.create({
        data: {
          matchId: state.matchId,
          inningsNumber: nextInnings,
          battingTeam: isTeamABatting ? 'IND' : 'AUS',
          bowlingTeam: isTeamABatting ? 'AUS' : 'IND',
          target: nextTarget,
        },
      });

      await prisma.match.update({
        where: { id: state.matchId },
        data: { currentInnings: nextInnings },
      });

      state.inningsNumber = nextInnings;
      state.battingTeam = isTeamABatting ? 'IND' : 'AUS';
      state.bowlingTeam = isTeamABatting ? 'AUS' : 'IND';
      state.batters = isTeamABatting ? TEAM_A_PLAYERS : TEAM_B_PLAYERS;
      state.bowlers = isTeamABatting ? TEAM_B_PLAYERS.slice(6) : TEAM_A_PLAYERS.slice(6);
      state.strikerIdx = 0;
      state.nonStrikerIdx = 1;
      state.nextBatterIdx = 2;
      state.bowlerIdx = 0;
      state.runs = 0;
      state.wickets = 0;
      state.legalBalls = 0;
      state.overRuns = 0;
      state.target = nextTarget;
    }

    return payload;
  } finally {
    isTicking = false;
  }
}

export function startSimulator(): void {
  if (timer) return;
  void ensureDemoMatchInitialized().then(() => {
    timer = setInterval(() => {
      void generateNextBall();
    }, 3000);
  });
}

export function stopSimulator(): void {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
}

export function isSimulatorRunning(): boolean {
  return timer !== null;
}
