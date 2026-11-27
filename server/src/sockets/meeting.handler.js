import mongoose from 'mongoose';
import {
  validateMeetingJoinable,
  recordParticipantJoin,
  getActiveParticipants,
  updateParticipantMediaState,
  recordParticipantLeave,
  endMeetingForHost,
  getMeetingChatHistory,
  serializeMeeting
} from '../services/meeting.service.js';
import { normalizeMeetingCode, isValidMeetingCode } from '../utils/meetingCode.js';
import { logger } from '../utils/logger.js';

function isTargetInSameRoom(io, meetingCode, targetSocketId) {
  if (!meetingCode || !targetSocketId) return false;
  const room = io.sockets.adapter.rooms.get(meetingCode);
  return Boolean(room && room.has(targetSocketId));
}

async function handleLeave(io, socket) {
  const meetingCode = socket.data.meetingCode;
  if (!meetingCode) return;

  socket.leave(meetingCode);
  socket.data.meetingCode = null;
  socket.data.meetingId = null;

  if (mongoose.connection.readyState !== 1) return;

  const result = await recordParticipantLeave(socket.id);
  if (result) {
    io.to(meetingCode).emit('room:participant-left', {
      socketId: socket.id,
      participantId: result.participant.id,
      displayName: result.participant.displayName,
      remainingCount: result.remainingCount
    });
  }
}

export function registerMeetingHandlers(io, socket) {
  socket.on('room:join', async (payload, ack) => {
    try {
      const code = normalizeMeetingCode(payload?.code || '');
      if (!isValidMeetingCode(code)) {
        ack?.({ ok: false, error: 'Invalid meeting code format' });
        return;
      }

      const actor = socket.data.actor;
      if (actor.type === 'guest' && actor.meetingCode !== code) {
        ack?.({ ok: false, error: 'Guest session is not authorized for this meeting' });
        return;
      }

      if (socket.data.meetingCode && socket.data.meetingCode !== code) {
        await handleLeave(io, socket);
      }

      const meeting = await validateMeetingJoinable(code);
      socket.join(meeting.code);
      socket.data.meetingCode = meeting.code;
      socket.data.meetingId = String(meeting._id);

      const selfParticipant = await recordParticipantJoin({
        meeting,
        actor,
        socketId: socket.id,
        isAudioMuted: Boolean(payload?.isAudioMuted),
        isVideoOff: Boolean(payload?.isVideoOff)
      });

      const [participants, chatHistory] = await Promise.all([
        getActiveParticipants(meeting._id),
        getMeetingChatHistory(meeting._id)
      ]);

      socket.to(meeting.code).emit('room:participant-joined', {
        participant: selfParticipant
      });

      ack?.({
        ok: true,
        meeting: serializeMeeting(meeting, participants.length),
        self: selfParticipant,
        participants,
        chatHistory
      });
    } catch (err) {
      logger.warn('room:join rejected', { socketId: socket.id, error: err.message });
      ack?.({ ok: false, error: err.message || 'Unable to join meeting' });
    }
  });

  socket.on('room:leave', async (_payload, ack) => {
    try {
      await handleLeave(io, socket);
      ack?.({ ok: true });
    } catch (err) {
      logger.error('room:leave error', { error: err.message });
      ack?.({ ok: false, error: 'Failed to leave room' });
    }
  });

  socket.on('webrtc:offer', ({ targetSocketId, sdp }) => {
    const meetingCode = socket.data.meetingCode;
    if (!sdp || !isTargetInSameRoom(io, meetingCode, targetSocketId)) return;
    io.to(targetSocketId).emit('webrtc:offer', {
      fromSocketId: socket.id,
      sdp
    });
  });

  socket.on('webrtc:answer', ({ targetSocketId, sdp }) => {
    const meetingCode = socket.data.meetingCode;
    if (!sdp || !isTargetInSameRoom(io, meetingCode, targetSocketId)) return;
    io.to(targetSocketId).emit('webrtc:answer', {
      fromSocketId: socket.id,
      sdp
    });
  });

  socket.on('webrtc:ice-candidate', ({ targetSocketId, candidate }) => {
    const meetingCode = socket.data.meetingCode;
    if (!candidate || !isTargetInSameRoom(io, meetingCode, targetSocketId)) return;
    io.to(targetSocketId).emit('webrtc:ice-candidate', {
      fromSocketId: socket.id,
      candidate
    });
  });

  socket.on('media:state', async (payload) => {
    const meetingCode = socket.data.meetingCode;
    if (!meetingCode) return;

    const updated = await updateParticipantMediaState(socket.id, {
      isAudioMuted: payload?.isAudioMuted,
      isVideoOff: payload?.isVideoOff
    });

    if (updated) {
      io.to(meetingCode).emit('room:participant-updated', { participant: updated });
    }
  });

  socket.on('screen:state', async (payload) => {
    const meetingCode = socket.data.meetingCode;
    if (!meetingCode) return;

    const updated = await updateParticipantMediaState(socket.id, {
      isScreenSharing: Boolean(payload?.isScreenSharing)
    });

    if (updated) {
      io.to(meetingCode).emit('room:participant-updated', { participant: updated });
    }
  });

  socket.on('meeting:end', async (_payload, ack) => {
    try {
      const meetingCode = socket.data.meetingCode;
      const actor = socket.data.actor;
      if (!meetingCode || actor.type !== 'user') {
        ack?.({ ok: false, error: 'Only the host can end the meeting' });
        return;
      }

      const meeting = await endMeetingForHost(meetingCode, actor.id);
      io.to(meeting.code).emit('meeting:ended', {
        code: meeting.code,
        endedBy: actor.displayName
      });
      ack?.({ ok: true });
    } catch (err) {
      ack?.({ ok: false, error: err.message || 'Failed to end meeting' });
    }
  });

  socket.on('disconnect', async () => {
    try {
      await handleLeave(io, socket);
    } catch (err) {
      logger.error('Error cleaning up disconnected socket', { socketId: socket.id, error: err.message });
    }
  });
}
