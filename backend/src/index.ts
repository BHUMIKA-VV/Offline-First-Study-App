import express from 'express';
import cors from 'cors';
import syncRouter from './routes/sync';
import notificationSinkRouter from './routes/notification-sink';
import { getDb } from './db/schema';

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json());

// Initialize DB on startup
getDb();

app.use('/api/sync', syncRouter);
app.use('/api', notificationSinkRouter);

app.get('/health', (_req, res) => res.json({ ok: true, time: Date.now() }));

app.listen(PORT, () => {
  console.log(`Alcovia backend running on http://localhost:${PORT}`);
  console.log(`  Sync endpoint:          POST /api/sync`);
  console.log(`  State endpoint:         GET  /api/sync/state/:studentId`);
  console.log(`  Notification sink:      POST /api/notify`);
  console.log(`  Notification log:       GET  /api/notify`);
});

export default app;
