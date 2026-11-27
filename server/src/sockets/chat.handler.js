import { chatMessageSchema, validatePayload } from '../validators/meeting.validator.js';
import { saveChatMessage } from '../services/meeting.service.js';
import { logger } from '../utils/logger.js';

export function registerChatHandlers(io, socket) {
  socket.on('chat:send', async (payload, ack) => {
    try {
      const meetingId = socket.data.meetingId;
      const meetingCode = socket.data.meetingCode;
      if (!meetingId || !meetingCode) {
        ack?.({ ok: false, error: 'You are not in an active meeting room' });
        return;
      }

      const parsed = validatePayload(chatMessageSchema, payload);
      if (!parsed.ok) {
        ack?.({ ok: false, error: parsed.errors[0]?.message || 'Invalid message' });
        return;
      }

      const actor = socket.data.actor;
      const saved = await saveChatMessage({
        meetingId,
        senderId: actor.id,
        senderName: actor.displayName,
        isGuest: actor.type === 'guest',
        content: parsed.data.content
      });

      io.to(meetingCode).emit('chat:message', saved);
      ack?.({ ok: true, message: saved });
    } catch (err) {
      logger.error('Failed to handle chat:send', { error: err.message });
      ack?.({ ok: false, error: 'Failed to send message' });
    }
  });
}
