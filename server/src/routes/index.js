import { Router } from 'express';
import authRoutes from './auth.routes.js';
import meetingRoutes from './meeting.routes.js';

const router = Router();

router.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'spark-video-call-api', timestamp: new Date().toISOString() });
});

router.use('/auth', authRoutes);
router.use('/meetings', meetingRoutes);

export default router;
