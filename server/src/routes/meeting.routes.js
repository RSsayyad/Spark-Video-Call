import { Router } from 'express';
import * as meetingController from '../controllers/meeting.controller.js';
import { requireAuth, requireMeetingAccess } from '../middleware/auth.js';
import { authLimiter } from '../middleware/rateLimiter.js';

const router = Router();

router.post('/', requireAuth, meetingController.create);
router.get('/history', requireAuth, meetingController.history);
router.post('/guest-join', authLimiter, meetingController.joinAsGuest);
router.get('/ice-servers', requireMeetingAccess, meetingController.iceServers);
router.get('/:code', meetingController.getByCode);
router.post('/:code/end', requireAuth, meetingController.endMeeting);
router.post('/:code/reopen', requireAuth, meetingController.reopenMeeting);
router.patch('/:code/lock', requireAuth, meetingController.setMeetingLock);

export default router;
