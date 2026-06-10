import { Router, Request, Response } from 'express';

const router = Router();

// In-memory log of received notifications (for dev panel visibility)
const notificationLog: Array<{ received_at: number; payload: any }> = [];

// Mock notification sink — n8n posts here instead of real WhatsApp
router.post('/notify', (req: Request, res: Response) => {
  const payload = req.body;
  const entry = { received_at: Date.now(), payload };
  notificationLog.unshift(entry);
  if (notificationLog.length > 50) notificationLog.pop();

  console.log('[notification-sink] Received:', JSON.stringify(payload, null, 2));
  return res.json({ ok: true, message: 'Notification logged' });
});

router.get('/notify', (_req: Request, res: Response) => {
  return res.json({ notifications: notificationLog });
});

export default router;
