export interface User {
  id: string;
  email: string;
  name: string;
  role: 'fan' | 'admin';
}

export interface Innings {
  id: string;
  matchId: string;
  inningsNumber: number;
  battingTeam: string;
  bowlingTeam: string;
  runs: number;
  wickets: number;
  legalBalls: number;
  overs: string;
  runRate: number;
  target: number | null;
  isCompleted: boolean;
}

export interface Match {
  id: string;
  title: string;
  teamA: string;
  teamB: string;
  teamAShort: string;
  teamBShort: string;
  venue: string;
  status: 'LIVE' | 'UPCOMING' | 'COMPLETED';
  format: string;
  oversLimit: number;
  currentInnings: number;
  simulatorRunning: boolean;
  innings: Innings[];
}

export interface BallEvent {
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
  runRate?: number;
  battingTeam?: string;
  bowlingTeam?: string;
  target?: number | null;
  commentary: string | null;
  createdAt: string;
}

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  name: string;
  points: number;
  exactHits: number;
  adjacentHits: number;
  totalPredictions: number;
  accuracy: number;
  currentStreak: number;
  bestStreak: number;
}

export interface ChatMessage {
  id: string;
  matchId: string;
  userId: string;
  username: string;
  text: string;
  createdAt: string;
}

export interface PredictionItem {
  id: string;
  innings: number;
  over: number;
  bucket: '0-5' | '6-10' | '11+';
  actualRuns: number | null;
  pointsAwarded: number;
  status: 'PENDING' | 'SCORED';
}
