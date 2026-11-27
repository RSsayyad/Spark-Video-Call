import { User } from '../models/User.js';
import { Meeting } from '../models/Meeting.js';
import { AppError } from '../utils/AppError.js';
import {
  AUTH_COOKIE_NAME,
  GUEST_COOKIE_NAME,
  verifyToken
} from '../utils/jwt.js';
import { normalizeMeetingCode } from '../utils/meetingCode.js';

function extractBearer(req) {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  return null;
}

async function resolveUserFromToken(token) {
  if (!token) return null;
  const payload = verifyToken(token);
  if (payload.type !== 'user' || !payload.sub) return null;
  const user = await User.findById(payload.sub);
  return user || null;
}

export async function requireAuth(req, _res, next) {
  try {
    const token = req.cookies?.[AUTH_COOKIE_NAME] || extractBearer(req);
    if (!token) {
      throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
    }

    const user = await resolveUserFromToken(token);
    if (!user) {
      throw new AppError('User session not found', 401, 'UNAUTHORIZED');
    }

    req.user = user;
    next();
  } catch (err) {
    next(err instanceof AppError ? err : new AppError('Invalid or expired session', 401, 'INVALID_TOKEN'));
  }
}

export async function optionalAuth(req, _res, next) {
  try {
    const token = req.cookies?.[AUTH_COOKIE_NAME] || extractBearer(req);
    if (token) {
      req.user = await resolveUserFromToken(token);
    }
  } catch {
    req.user = null;
  }
  next();
}

/**
 * Validates that the caller is either an authenticated user OR holds a valid guest token
 * scoped to the requested meeting code (or general guest token when reading ICE config).
 */
export async function requireMeetingAccess(req, _res, next) {
  try {
    const userToken = req.cookies?.[AUTH_COOKIE_NAME] || extractBearer(req);
    if (userToken) {
      try {
        const user = await resolveUserFromToken(userToken);
        if (user) {
          req.user = user;
          req.actor = {
            type: 'user',
            id: String(user._id),
            displayName: user.name
          };
          return next();
        }
      } catch {
        // Fall through to guest token check
      }
    }

    const guestToken = req.cookies?.[GUEST_COOKIE_NAME] || req.headers['x-guest-token'];
    if (!guestToken) {
      throw new AppError('Sign in or join as a guest to access this meeting', 401, 'MEETING_AUTH_REQUIRED');
    }

    const payload = verifyToken(guestToken);
    if (payload.type !== 'guest' || !payload.sub || !payload.meetingCode) {
      throw new AppError('Invalid guest session', 401, 'INVALID_GUEST_TOKEN');
    }

    const targetCode = req.params.code ? normalizeMeetingCode(req.params.code) : null;
    if (targetCode && payload.meetingCode !== targetCode) {
      throw new AppError('Guest session is not authorized for this meeting', 403, 'MEETING_FORBIDDEN');
    }

    const meeting = await Meeting.findOne({ code: payload.meetingCode });
    if (!meeting || meeting.status === 'ended') {
      throw new AppError('Meeting has ended or does not exist', 404, 'MEETING_NOT_FOUND');
    }

    req.guest = {
      guestId: payload.sub,
      displayName: payload.displayName,
      meetingCode: payload.meetingCode
    };
    req.actor = {
      type: 'guest',
      id: payload.sub,
      displayName: payload.displayName
    };
    next();
  } catch (err) {
    next(err instanceof AppError ? err : new AppError('Meeting access denied', 401, 'MEETING_ACCESS_DENIED'));
  }
}
