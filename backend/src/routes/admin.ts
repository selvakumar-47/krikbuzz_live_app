import { Router } from 'express';
import { prisma } from '../lib/prisma';
import { authenticate, requireAdmin } from '../middleware/auth';
import { isSimulatorRunning } from '../services/simulator';

export const adminRouter = Router();

adminRouter.use(authenticate, requireAdmin);

adminRouter.get('/overview', async (_req, res) => {
  const [usersCount, ballsCount, predictionsCount, chatCount, users] = await Promise.all([
    prisma.user.count(),
    prisma.ball.count(),
    prisma.prediction.count(),
    prisma.chatMessage.count(),
    prisma.user.findMany({
      select: { id: true, name: true, email: true, role: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
      take: 25,
    }),
  ]);

  res.json({
    stats: {
      usersCount,
      ballsCount,
      predictionsCount,
      chatCount,
      simulatorRunning: isSimulatorRunning(),
    },
    users,
  });
});
