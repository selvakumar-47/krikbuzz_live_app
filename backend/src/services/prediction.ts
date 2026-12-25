import { PredictionBucket } from '@prisma/client';
import { prisma } from '../lib/prisma';

export type BucketString = '0-5' | '6-10' | '11+';

export function toPrismaBucket(bucket: BucketString): PredictionBucket {
  if (bucket === '0-5') return PredictionBucket.B0_5;
  if (bucket === '6-10') return PredictionBucket.B6_10;
  return PredictionBucket.B11_P;
}

export function fromPrismaBucket(bucket: PredictionBucket): BucketString {
  if (bucket === PredictionBucket.B0_5) return '0-5';
  if (bucket === PredictionBucket.B6_10) return '6-10';
  return '11+';
}

export function getBucketForRuns(runs: number): BucketString {
  if (runs <= 5) return '0-5';
  if (runs <= 10) return '6-10';
  return '11+';
}

export function calculatePredictionPoints(predicted: BucketString, actualRuns: number): number {
  const actual = getBucketForRuns(actualRuns);
  if (predicted === actual) return 10;

  const order: BucketString[] = ['0-5', '6-10', '11+'];
  const diff = Math.abs(order.indexOf(predicted) - order.indexOf(actual));
  return diff === 1 ? 3 : 0;
}

export async function scoreOverPredictions(matchId: string, innings: number, over: number, actualRuns: number): Promise<void> {
  const pending = await prisma.prediction.findMany({
    where: { matchId, innings, over, status: 'PENDING' },
  });

  if (pending.length === 0) return;

  for (const pred of pending) {
    const predictedStr = fromPrismaBucket(pred.bucket);
    const points = calculatePredictionPoints(predictedStr, actualRuns);

    await prisma.$transaction(async (tx) => {
      await tx.prediction.update({
        where: { id: pred.id },
        data: {
          actualRuns,
          pointsAwarded: points,
          status: 'SCORED',
        },
      });

      const existing = await tx.leaderboardEntry.findUnique({
        where: { matchId_userId: { matchId, userId: pred.userId } },
      });

      const isExact = points === 10;
      const isAdjacent = points === 3;
      const nextStreak = isExact ? (existing?.currentStreak ?? 0) + 1 : 0;
      const bestStreak = Math.max(existing?.bestStreak ?? 0, nextStreak);

      await tx.leaderboardEntry.upsert({
        where: { matchId_userId: { matchId, userId: pred.userId } },
        create: {
          matchId,
          userId: pred.userId,
          points,
          exactHits: isExact ? 1 : 0,
          adjacentHits: isAdjacent ? 1 : 0,
          totalPredictions: 1,
          currentStreak: nextStreak,
          bestStreak,
        },
        update: {
          points: { increment: points },
          exactHits: { increment: isExact ? 1 : 0 },
          adjacentHits: { increment: isAdjacent ? 1 : 0 },
          totalPredictions: { increment: 1 },
          currentStreak: nextStreak,
          bestStreak,
        },
      });
    });
  }
}
