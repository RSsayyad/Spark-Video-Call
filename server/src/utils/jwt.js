import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';

export const AUTH_COOKIE_NAME = 'spark_token';
export const GUEST_COOKIE_NAME = 'spark_guest_token';

export function signAuthToken(userId) {
  return jwt.sign({ sub: String(userId), type: 'user' }, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn
  });
}

export function signGuestToken({ guestId, displayName, meetingCode }) {
  return jwt.sign(
    { sub: guestId, displayName, meetingCode, type: 'guest' },
    env.jwtSecret,
    { expiresIn: '12h' }
  );
}

export function verifyToken(token) {
  return jwt.verify(token, env.jwtSecret);
}

export function getCookieOptions(maxAgeMs = 7 * 24 * 60 * 60 * 1000) {
  return {
    httpOnly: true,
    secure: env.cookieSecure,
    sameSite: env.cookieSecure ? 'none' : 'lax',
    maxAge: maxAgeMs,
    path: '/'
  };
}
