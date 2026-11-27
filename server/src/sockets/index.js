import { Server } from 'socket.io';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { AUTH_COOKIE_NAME, GUEST_COOKIE_NAME, verifyToken } from '../utils/jwt.js';
import { registerMeetingHandlers } from './meeting.handler.js';
import { registerChatHandlers } from './chat.handler.js';
import { logger } from '../utils/logger.js';

function parseCookies(cookieHeader = '') {
  const result = {};
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      result[key] = decodeURIComponent(val);
    }
  }
  return result;
}

export function initSocketServer(httpServer) {
  const io = new Server(httpServer, {
    cors: {
      origin: env.clientOrigins,
      credentials: true
    },
    pingInterval: 20000,
    pingTimeout: 25000
  });

  io.use(async (socket, next) => {
    try {
      const cookies = parseCookies(socket.handshake.headers?.cookie || '');
      const userToken = cookies[AUTH_COOKIE_NAME] || socket.handshake.auth?.token;
      const guestToken = cookies[GUEST_COOKIE_NAME] || socket.handshake.auth?.guestToken;

      if (userToken) {
        try {
          const payload = verifyToken(userToken);
          if (payload.type === 'user' && payload.sub) {
            const user = await User.findById(payload.sub);
            if (user) {
              socket.data.actor = {
                type: 'user',
                id: String(user._id),
                displayName: user.name
              };
              return next();
            }
          }
        } catch {
          // Fall through to guest token
        }
      }

      if (guestToken) {
        const payload = verifyToken(guestToken);
        if (payload.type === 'guest' && payload.sub && payload.meetingCode) {
          socket.data.actor = {
            type: 'guest',
            id: payload.sub,
            displayName: payload.displayName,
            meetingCode: payload.meetingCode
          };
          return next();
        }
      }

      return next(new Error('UNAUTHORIZED_SOCKET'));
    } catch (err) {
      logger.warn('Socket auth failed', { error: err.message });
      return next(new Error('UNAUTHORIZED_SOCKET'));
    }
  });

  io.on('connection', (socket) => {
    logger.debug('Socket connected', { socketId: socket.id, actor: socket.data.actor?.type });
    registerMeetingHandlers(io, socket);
    registerChatHandlers(io, socket);
  });

  return io;
}
