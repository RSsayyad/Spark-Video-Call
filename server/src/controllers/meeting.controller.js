import {
  createMeetingSchema,
  guestJoinSchema,
  meetingCodeParamSchema,
  validatePayload
} from '../validators/meeting.validator.js';
import {
  createMeeting,
  getMeetingByCode,
  createGuestSession,
  endMeetingForHost,
  reopenMeetingForHost,
  toggleMeetingLock,
  getUserMeetingHistory
} from '../services/meeting.service.js';
import { getIceServers } from '../config/ice.js';
import { GUEST_COOKIE_NAME, getCookieOptions } from '../utils/jwt.js';
import { AppError } from '../utils/AppError.js';

export async function create(req, res, next) {
  try {
    const parsed = validatePayload(createMeetingSchema, req.body || {});
    if (!parsed.ok) {
      throw new AppError('Validation failed', 400, 'VALIDATION_ERROR', parsed.errors);
    }
    const meeting = await createMeeting({
      hostId: req.user._id,
      title: parsed.data.title
    });
    res.status(201).json({ meeting });
  } catch (err) {
    next(err);
  }
}

export async function getByCode(req, res, next) {
  try {
    const parsed = validatePayload(meetingCodeParamSchema, req.params);
    if (!parsed.ok) {
      throw new AppError('Invalid meeting code format', 400, 'INVALID_MEETING_CODE', parsed.errors);
    }
    const meeting = await getMeetingByCode(parsed.data.code);
    res.json({ meeting });
  } catch (err) {
    next(err);
  }
}

export async function joinAsGuest(req, res, next) {
  try {
    const parsed = validatePayload(guestJoinSchema, req.body);
    if (!parsed.ok) {
      throw new AppError('Validation failed', 400, 'VALIDATION_ERROR', parsed.errors);
    }

    const { guest, meeting, token } = await createGuestSession(parsed.data);
    res.cookie(GUEST_COOKIE_NAME, token, getCookieOptions(12 * 60 * 60 * 1000));
    res.status(200).json({ guest, meeting });
  } catch (err) {
    next(err);
  }
}

export async function endMeeting(req, res, next) {
  try {
    const parsed = validatePayload(meetingCodeParamSchema, req.params);
    if (!parsed.ok) {
      throw new AppError('Invalid meeting code format', 400, 'INVALID_MEETING_CODE', parsed.errors);
    }
    const meeting = await endMeetingForHost(parsed.data.code, req.user._id);

    const io = req.app.get('io');
    if (io) {
      io.to(meeting.code).emit('meeting:ended', {
        code: meeting.code,
        endedBy: req.user.name
      });
    }

    res.json({ meeting });
  } catch (err) {
    next(err);
  }
}

export async function reopenMeeting(req, res, next) {
  try {
    const parsed = validatePayload(meetingCodeParamSchema, req.params);
    if (!parsed.ok) {
      throw new AppError('Invalid meeting code format', 400, 'INVALID_MEETING_CODE', parsed.errors);
    }
    const meeting = await reopenMeetingForHost(parsed.data.code, req.user._id);
    res.json({ meeting });
  } catch (err) {
    next(err);
  }
}

export async function setMeetingLock(req, res, next) {
  try {
    const parsed = validatePayload(meetingCodeParamSchema, req.params);
    if (!parsed.ok) {
      throw new AppError('Invalid meeting code format', 400, 'INVALID_MEETING_CODE', parsed.errors);
    }
    const meeting = await toggleMeetingLock(parsed.data.code, req.user._id, req.body?.isLocked);

    const io = req.app.get('io');
    if (io) {
      io.to(meeting.code).emit('meeting:lock-changed', {
        code: meeting.code,
        isLocked: meeting.isLocked
      });
    }

    res.json({ meeting });
  } catch (err) {
    next(err);
  }
}

export async function history(req, res, next) {
  try {
    const items = await getUserMeetingHistory(req.user._id);
    res.json({ history: items });
  } catch (err) {
    next(err);
  }
}

export async function iceServers(_req, res) {
  res.json({ iceServers: getIceServers() });
}
