import http from 'http';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { env } from './config/env';
import { authRouter } from './routes/auth';
import { matchesRouter } from './routes/matches';
import { adminRouter } from './routes/admin';
import { initSocketServer } from './services/socket';
import { startSimulator } from './services/simulator';

const app = express();
const server = http.createServer(app);

app.use(helmet());
app.use(
  cors({
    origin: env.corsOrigin === '*' ? '*' : env.corsOrigin.split(','),
    credentials: true,
  })
);
app.use(express.json());

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok' });
});

app.use('/api/auth', authRouter);
app.use('/api/matches', matchesRouter);
app.use('/api/admin', adminRouter);

initSocketServer(server);

server.listen(env.port, () => {
  console.log(`KRIKBUZZ LIVE backend listening on port ${env.port}`);
  startSimulator();
});
