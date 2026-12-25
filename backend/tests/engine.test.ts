import { describe, expect, it } from 'vitest';
import { calculatePredictionPoints, getBucketForRuns } from '../src/services/prediction';
import { checkChatRateLimit } from '../src/utils/rateLimiter';
import { buildGroundedFallbackAnswer, moderateChatMessage } from '../src/services/ai';

describe('Prediction Engine', () => {
  it('maps runs to correct buckets', () => {
    expect(getBucketForRuns(0)).toBe('0-5');
    expect(getBucketForRuns(5)).toBe('0-5');
    expect(getBucketForRuns(6)).toBe('6-10');
    expect(getBucketForRuns(10)).toBe('6-10');
    expect(getBucketForRuns(11)).toBe('11+');
  });

  it('awards 10 for exact, 3 for adjacent, 0 for miss', () => {
    expect(calculatePredictionPoints('0-5', 4)).toBe(10);
    expect(calculatePredictionPoints('0-5', 8)).toBe(3);
    expect(calculatePredictionPoints('0-5', 14)).toBe(0);
    expect(calculatePredictionPoints('6-10', 12)).toBe(3);
  });
});

describe('Chat Rate Limiter & Moderation', () => {
  it('allows up to 5 messages per 10 seconds', () => {
    const uid = 'test-user-rate';
    for (let i = 0; i < 5; i++) {
      expect(checkChatRateLimit(uid, 5, 10_000)).toBe(true);
    }
    expect(checkChatRateLimit(uid, 5, 10_000)).toBe(false);
  });

  it('blocks abusive messages in fallback moderation', async () => {
    const blocked = await moderateChatMessage('you are an idiot');
    expect(blocked.allowed).toBe(false);
    const ok = await moderateChatMessage('What a six by Kohli!');
    expect(ok.allowed).toBe(true);
  });
});

describe('Grounded Ask the Match', () => {
  it('answers strictly from provided match stats', () => {
    const answer = buildGroundedFallbackAnswer('Who is the top scorer?', {
      matchTitle: 'India vs Australia',
      status: 'LIVE',
      currentInnings: 1,
      battingTeam: 'IND',
      bowlingTeam: 'AUS',
      score: '85/2',
      overs: '10.0',
      runRate: 8.5,
      target: null,
      topScorer: { name: 'V. Kohli', runs: 42, balls: 24 },
      currentBowler: { name: 'P. Cummins', runs: 18, wickets: 1 },
      previousOverSummary: 'Over 9: 11 runs, 0 wicket(s).',
      totalBallsRecorded: 60,
    });
    expect(answer).toContain('V. Kohli');
    expect(answer).toContain('42');
  });
});
