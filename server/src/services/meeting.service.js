import crypto from 'crypto';
import { Meeting } from '../models/Meeting.js';
import { MeetingParticipant } from '../models/MeetingParticipant.js';
import { MeetingHistory } from '../models/MeetingHistory.js';
import { ChatMessage } from '../models/ChatMessage.js';
import { AppError } from '../utils/AppError.js';
import { generateMeetingCode, normalizeMeetingCode } from '../utils/meetingCode.js';
import { signGuestToken } from '../utils/jwt.js';

export async function createMeeting({ hostId, title }) {
  let code = generateMeetingCode();
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const exists = await Meeting.exists({ code });
    if (!exists) break;
    code = generateMeetingCode();
  }

  const meeting = await Meeting.create({
    code,
    title: title || 'Spark Meeting',
    hostId,
    status: 'active',
    startedAt: new Date()
  });

  await MeetingHistory.create({
    userId: hostId,
    meetingId: meeting._id,
    meetingCode: meeting.code,
    meetingTitle: meeting.title,
    role: 'host',
    joinedAt: new Date()
  });

  return serializeMeeting(meeting);
}

export async function getMeetingByCode(rawCode) {
  const code = normalizeMeetingCode(rawCode);
  const meeting = await Meeting.findOne({ code }).populate('hostId', 'name avatarColor');
  if (!meeting) {
    throw new AppError('Meeting not found. Please verify the meeting code.', 404, 'MEETING_NOT_FOUND');
  }

  const activeCount = await MeetingParticipant.countDocuments({
    meetingId: meeting._id,
    isActive: true
  });

  return serializeMeeting(meeting, activeCount);
}

export async function validateMeetingJoinable(rawCode) {
  const code = normalizeMeetingCode(rawCode);
  const meeting = await Meeting.findOne({ code });
  if (!meeting) {
    throw new AppError('Meeting not found. Please verify the meeting code.', 404, 'MEETING_NOT_FOUND');
  }
  if (meeting.status === 'ended') {
    throw new AppError('This meeting has already ended.', 410, 'MEETING_ENDED');
  }
  if (meeting.isLocked) {
    throw new AppError('This meeting is currently locked by the host.', 403, 'MEETING_LOCKED');
  }
  return meeting;
}

export async function createGuestSession({ displayName, meetingCode }) {
  const meeting = await validateMeetingJoinable(meetingCode);
  const guestId = `guest_${crypto.randomUUID()}`;
  const token = signGuestToken({
    guestId,
    displayName,
    meetingCode: meeting.code
  });

  return {
    guest: {
      guestId,
      displayName,
      meetingCode: meeting.code
    },
    meeting: serializeMeeting(meeting),
    token
  };
}

export async function recordParticipantJoin({ meeting, actor, socketId, isAudioMuted = false, isVideoOff = false }) {
  const isHost = actor.type === 'user' && String(meeting.hostId) === String(actor.id);
  const role = actor.type === 'guest' ? 'guest' : isHost ? 'host' : 'participant';

  // Clean up any stale active entries for the same user/guest/socket in this room
  const staleFilter =
    actor.type === 'user'
      ? { meetingId: meeting._id, userId: actor.id, isActive: true }
      : { meetingId: meeting._id, guestId: actor.id, isActive: true };

  await MeetingParticipant.updateMany(
    { $or: [staleFilter, { socketId, isActive: true }] },
    { $set: { isActive: false, leftAt: new Date() } }
  );

  const participant = await MeetingParticipant.create({
    meetingId: meeting._id,
    userId: actor.type === 'user' ? actor.id : null,
    guestId: actor.type === 'guest' ? actor.id : null,
    displayName: actor.displayName,
    role,
    socketId,
    isAudioMuted,
    isVideoOff,
    isScreenSharing: false,
    isActive: true,
    joinedAt: new Date()
  });

  if (actor.type === 'user') {
    await MeetingHistory.findOneAndUpdate(
      { userId: actor.id, meetingId: meeting._id },
      {
        $setOnInsert: {
          userId: actor.id,
          meetingId: meeting._id,
          meetingCode: meeting.code,
          meetingTitle: meeting.title,
          role: isHost ? 'host' : 'participant'
        },
        $set: {
          joinedAt: new Date(),
          leftAt: null
        }
      },
      { upsert: true, new: true }
    );
  }

  return serializeParticipant(participant);
}

export async function getActiveParticipants(meetingId) {
  const list = await MeetingParticipant.find({ meetingId, isActive: true }).sort({ joinedAt: 1 });
  return list.map(serializeParticipant);
}

export async function updateParticipantMediaState(socketId, updates) {
  const allowed = {};
  if (typeof updates.isAudioMuted === 'boolean') allowed.isAudioMuted = updates.isAudioMuted;
  if (typeof updates.isVideoOff === 'boolean') allowed.isVideoOff = updates.isVideoOff;
  if (typeof updates.isScreenSharing === 'boolean') allowed.isScreenSharing = updates.isScreenSharing;

  const participant = await MeetingParticipant.findOneAndUpdate(
    { socketId, isActive: true },
    { $set: allowed },
    { new: true }
  );
  return participant ? serializeParticipant(participant) : null;
}

export async function recordParticipantLeave(socketId) {
  const participant = await MeetingParticipant.findOneAndUpdate(
    { socketId, isActive: true },
    { $set: { isActive: false, isScreenSharing: false, leftAt: new Date() } },
    { new: true }
  );

  if (!participant) return null;

  if (participant.userId) {
    const durationSeconds = Math.max(
      1,
      Math.round((Date.now() - new Date(participant.joinedAt).getTime()) / 1000)
    );
    const existing = await MeetingHistory.findOne({
      userId: participant.userId,
      meetingId: participant.meetingId
    });
    if (existing) {
      existing.leftAt = new Date();
      existing.durationSeconds = (existing.durationSeconds || 0) + durationSeconds;
      await existing.save();
    }
  }

  const remainingCount = await MeetingParticipant.countDocuments({
    meetingId: participant.meetingId,
    isActive: true
  });

  return {
    participant: serializeParticipant(participant),
    meetingId: String(participant.meetingId),
    remainingCount
  };
}

export async function endMeetingForHost(rawCode, userId) {
  const code = normalizeMeetingCode(rawCode);
  const meeting = await Meeting.findOne({ code });
  if (!meeting) {
    throw new AppError('Meeting not found', 404, 'MEETING_NOT_FOUND');
  }
  if (String(meeting.hostId) !== String(userId)) {
    throw new AppError('Only the meeting host can end this meeting for everyone', 403, 'FORBIDDEN_HOST_ONLY');
  }

  const now = new Date();
  meeting.status = 'ended';
  meeting.endedAt = now;
  await meeting.save();

  const activeParticipants = await MeetingParticipant.find({
    meetingId: meeting._id,
    isActive: true
  });

  await MeetingParticipant.updateMany(
    { meetingId: meeting._id, isActive: true },
    { $set: { isActive: false, isScreenSharing: false, leftAt: now } }
  );

  for (const p of activeParticipants) {
    if (p.userId) {
      const durationSeconds = Math.max(1, Math.round((now.getTime() - new Date(p.joinedAt).getTime()) / 1000));
      await MeetingHistory.updateOne(
        { userId: p.userId, meetingId: meeting._id },
        { $set: { leftAt: now }, $inc: { durationSeconds } }
      );
    }
  }

  return serializeMeeting(meeting, 0);
}

export async function reopenMeetingForHost(rawCode, userId) {
  const code = normalizeMeetingCode(rawCode);
  const meeting = await Meeting.findOne({ code });
  if (!meeting) {
    throw new AppError('Meeting not found', 404, 'MEETING_NOT_FOUND');
  }
  if (String(meeting.hostId) !== String(userId)) {
    throw new AppError('Only the host can reopen this meeting', 403, 'FORBIDDEN_HOST_ONLY');
  }

  if (meeting.status === 'ended') {
    meeting.status = 'active';
    meeting.endedAt = null;
    await meeting.save();
  }

  return serializeMeeting(meeting);
}

export async function toggleMeetingLock(rawCode, userId, isLocked) {
  const code = normalizeMeetingCode(rawCode);
  const meeting = await Meeting.findOne({ code });
  if (!meeting) {
    throw new AppError('Meeting not found', 404, 'MEETING_NOT_FOUND');
  }
  if (String(meeting.hostId) !== String(userId)) {
    throw new AppError('Only the host can lock or unlock this meeting', 403, 'FORBIDDEN_HOST_ONLY');
  }

  meeting.isLocked = Boolean(isLocked);
  await meeting.save();
  return serializeMeeting(meeting);
}

export async function getUserMeetingHistory(userId, limit = 25) {
  const records = await MeetingHistory.find({ userId })
    .sort({ joinedAt: -1 })
    .limit(limit)
    .populate('meetingId', 'status title hostId startedAt endedAt');

  return records.map((item) => ({
    id: String(item._id),
    meetingCode: item.meetingCode,
    meetingTitle: item.meetingId?.title || item.meetingTitle,
    role: item.role,
    status: item.meetingId?.status || 'ended',
    joinedAt: item.joinedAt,
    leftAt: item.leftAt,
    durationSeconds: item.durationSeconds
  }));
}

export async function saveChatMessage({ meetingId, senderId, senderName, isGuest, content }) {
  const msg = await ChatMessage.create({
    meetingId,
    senderId,
    senderName,
    isGuest,
    content
  });

  return {
    id: String(msg._id),
    senderId: msg.senderId,
    senderName: msg.senderName,
    isGuest: msg.isGuest,
    content: msg.content,
    createdAt: msg.createdAt
  };
}

export async function getMeetingChatHistory(meetingId, limit = 100) {
  const messages = await ChatMessage.find({ meetingId })
    .sort({ createdAt: 1 })
    .limit(limit);

  return messages.map((msg) => ({
    id: String(msg._id),
    senderId: msg.senderId,
    senderName: msg.senderName,
    isGuest: msg.isGuest,
    content: msg.content,
    createdAt: msg.createdAt
  }));
}

export function serializeMeeting(meeting, activeParticipants = undefined) {
  const hostObj =
    meeting.hostId && typeof meeting.hostId === 'object' && meeting.hostId._id
      ? {
          id: String(meeting.hostId._id),
          name: meeting.hostId.name,
          avatarColor: meeting.hostId.avatarColor
        }
      : { id: String(meeting.hostId) };

  return {
    id: String(meeting._id),
    code: meeting.code,
    title: meeting.title,
    hostId: hostObj.id,
    host: hostObj,
    status: meeting.status,
    isLocked: meeting.isLocked,
    startedAt: meeting.startedAt,
    endedAt: meeting.endedAt,
    ...(typeof activeParticipants === 'number' ? { activeParticipants } : {})
  };
}

export function serializeParticipant(p) {
  return {
    id: String(p._id),
    socketId: p.socketId,
    userId: p.userId ? String(p.userId) : null,
    guestId: p.guestId || null,
    displayName: p.displayName,
    role: p.role,
    isAudioMuted: p.isAudioMuted,
    isVideoOff: p.isVideoOff,
    isScreenSharing: p.isScreenSharing,
    joinedAt: p.joinedAt
  };
}
