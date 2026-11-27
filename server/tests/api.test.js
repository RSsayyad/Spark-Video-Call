import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import request from 'supertest';
import { io as ioClient } from 'socket.io-client';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { connectDatabase, disconnectDatabase } from '../src/config/db.js';
import { createApp } from '../src/app.js';
import { initSocketServer } from '../src/sockets/index.js';
import { User } from '../src/models/User.js';
import { Meeting } from '../src/models/Meeting.js';
import { MeetingParticipant } from '../src/models/MeetingParticipant.js';
import { MeetingHistory } from '../src/models/MeetingHistory.js';
import { ChatMessage } from '../src/models/ChatMessage.js';

let mongod;
let app;
let httpServer;
let baseUrl;

function extractCookie(setCookieHeaders, name) {
  if (!Array.isArray(setCookieHeaders)) return '';
  const match = setCookieHeaders.find((c) => c.startsWith(`${name}=`));
  return match ? match.split(';')[0] : '';
}

before(async () => {
  process.env.NODE_ENV = 'test';
  mongod = await MongoMemoryServer.create();
  await connectDatabase(mongod.getUri());

  app = createApp();
  httpServer = http.createServer(app);
  const io = initSocketServer(httpServer);
  app.set('io', io);

  await new Promise((resolve) => httpServer.listen(0, '127.0.0.1', resolve));
  const addr = httpServer.address();
  baseUrl = `http://127.0.0.1:${addr.port}`;
});

after(async () => {
  if (httpServer) {
    await new Promise((resolve) => httpServer.close(resolve));
  }
  await disconnectDatabase();
  if (mongod) {
    await mongod.stop();
  }
});

beforeEach(async () => {
  await Promise.all([
    User.deleteMany({}),
    Meeting.deleteMany({}),
    MeetingParticipant.deleteMany({}),
    MeetingHistory.deleteMany({}),
    ChatMessage.deleteMany({})
  ]);
});

describe('Spark Video Call API & Signaling Integration', () => {
  it('registers, logs in, fetches profile, updates profile, and logs out', async () => {
    const agent = request.agent(app);

    const regRes = await agent.post('/api/auth/register').send({
      name: 'Alice Spark',
      email: 'alice@example.com',
      password: 'Password123!'
    });
    assert.equal(regRes.status, 201);
    assert.equal(regRes.body.user.email, 'alice@example.com');
    assert.ok(extractCookie(regRes.headers['set-cookie'], 'spark_token'));

    const dupRes = await agent.post('/api/auth/register').send({
      name: 'Alice Duplicate',
      email: 'alice@example.com',
      password: 'Password123!'
    });
    assert.equal(dupRes.status, 409);

    const meRes = await agent.get('/api/auth/me');
    assert.equal(meRes.status, 200);
    assert.equal(meRes.body.user.name, 'Alice Spark');

    const patchRes = await agent.patch('/api/auth/profile').send({ name: 'Alice Updated' });
    assert.equal(patchRes.status, 200);
    assert.equal(patchRes.body.user.name, 'Alice Updated');

    const logoutRes = await agent.post('/api/auth/logout');
    assert.equal(logoutRes.status, 200);

    const afterLogout = await agent.get('/api/auth/me');
    assert.equal(afterLogout.status, 401);

    const badLogin = await agent.post('/api/auth/login').send({
      email: 'alice@example.com',
      password: 'WrongPassword'
    });
    assert.equal(badLogin.status, 401);

    const goodLogin = await agent.post('/api/auth/login').send({
      email: 'alice@example.com',
      password: 'Password123!'
    });
    assert.equal(goodLogin.status, 200);
    assert.equal(goodLogin.body.user.name, 'Alice Updated');
  });

  it('creates meetings, validates codes, allows guest join, enforces host permissions, and records history', async () => {
    const hostAgent = request.agent(app);
    const otherAgent = request.agent(app);
    const guestAgent = request.agent(app);

    // Unauthenticated creation must fail
    const unauthCreate = await request(app).post('/api/meetings').send({ title: 'Blocked' });
    assert.equal(unauthCreate.status, 401);

    await hostAgent.post('/api/auth/register').send({
      name: 'Host User',
      email: 'host@example.com',
      password: 'Password123!'
    });
    await otherAgent.post('/api/auth/register').send({
      name: 'Other User',
      email: 'other@example.com',
      password: 'Password123!'
    });

    const createRes = await hostAgent.post('/api/meetings').send({ title: 'Design Sync' });
    assert.equal(createRes.status, 201);
    const code = createRes.body.meeting.code;
    assert.match(code, /^[a-z0-9]{3}-[a-z0-9]{4}-[a-z0-9]{3}$/);

    // Guest joins using full URL or code
    const guestRes = await guestAgent.post('/api/meetings/guest-join').send({
      displayName: 'Guest Bob',
      meetingCode: `https://spark.app/meet/${code}`
    });
    assert.equal(guestRes.status, 200);
    assert.equal(guestRes.body.meeting.code, code);
    assert.ok(extractCookie(guestRes.headers['set-cookie'], 'spark_guest_token'));

    // Guest can fetch ICE servers
    const iceRes = await guestAgent.get('/api/meetings/ice-servers');
    assert.equal(iceRes.status, 200);
    assert.ok(Array.isArray(iceRes.body.iceServers));

    // Non-host cannot end meeting
    const forbiddenEnd = await otherAgent.post(`/api/meetings/${code}/end`);
    assert.equal(forbiddenEnd.status, 403);

    // Host locks and ends meeting
    const lockRes = await hostAgent.patch(`/api/meetings/${code}/lock`).send({ isLocked: true });
    assert.equal(lockRes.status, 200);
    assert.equal(lockRes.body.meeting.isLocked, true);

    const endRes = await hostAgent.post(`/api/meetings/${code}/end`);
    assert.equal(endRes.status, 200);
    assert.equal(endRes.body.meeting.status, 'ended');

    // Host history contains the meeting
    const histRes = await hostAgent.get('/api/meetings/history');
    assert.equal(histRes.status, 200);
    assert.equal(histRes.body.history.length, 1);
    assert.equal(histRes.body.history[0].meetingCode, code);
  });

  it('handles multi-user Socket.IO signaling, WebRTC relay, media states, chat, and cleanup', async () => {
    const hostAgent = request.agent(app);
    const guestAgent = request.agent(app);

    const hostReg = await hostAgent.post('/api/auth/register').send({
      name: 'Host Alice',
      email: 'socket-host@example.com',
      password: 'Password123!'
    });
    const hostCookie = extractCookie(hostReg.headers['set-cookie'], 'spark_token');

    const meetingRes = await hostAgent.post('/api/meetings').send({ title: 'All Hands' });
    const code = meetingRes.body.meeting.code;

    const guestRes = await guestAgent.post('/api/meetings/guest-join').send({
      displayName: 'Guest Charlie',
      meetingCode: code
    });
    const guestCookie = extractCookie(guestRes.headers['set-cookie'], 'spark_guest_token');

    const hostSocket = ioClient(baseUrl, {
      extraHeaders: { cookie: hostCookie },
      transports: ['websocket']
    });
    const guestSocket = ioClient(baseUrl, {
      extraHeaders: { cookie: guestCookie },
      transports: ['websocket']
    });

    await Promise.all([
      new Promise((resolve) => hostSocket.on('connect', resolve)),
      new Promise((resolve) => guestSocket.on('connect', resolve))
    ]);

    const hostJoinAck = await new Promise((resolve) =>
      hostSocket.emit('room:join', { code, isAudioMuted: false, isVideoOff: false }, resolve)
    );
    assert.equal(hostJoinAck.ok, true);
    assert.equal(hostJoinAck.participants.length, 1);

    const joinedNotification = new Promise((resolve) =>
      hostSocket.once('room:participant-joined', resolve)
    );

    const guestJoinAck = await new Promise((resolve) =>
      guestSocket.emit('room:join', { code, isAudioMuted: true, isVideoOff: false }, resolve)
    );
    assert.equal(guestJoinAck.ok, true);
    assert.equal(guestJoinAck.participants.length, 2);

    const notif = await joinedNotification;
    assert.equal(notif.participant.displayName, 'Guest Charlie');

    // WebRTC offer & answer relay
    const offerReceived = new Promise((resolve) => guestSocket.once('webrtc:offer', resolve));
    hostSocket.emit('webrtc:offer', {
      targetSocketId: guestSocket.id,
      sdp: { type: 'offer', sdp: 'v=0-fake-offer' }
    });
    const offerPayload = await offerReceived;
    assert.equal(offerPayload.fromSocketId, hostSocket.id);
    assert.equal(offerPayload.sdp.type, 'offer');

    // Screen share & media state broadcast
    const stateUpdated = new Promise((resolve) =>
      hostSocket.once('room:participant-updated', resolve)
    );
    guestSocket.emit('screen:state', { isScreenSharing: true });
    const updated = await stateUpdated;
    assert.equal(updated.participant.isScreenSharing, true);

    // Real-time chat persistence + broadcast
    const chatReceived = new Promise((resolve) => guestSocket.once('chat:message', resolve));
    const chatAck = await new Promise((resolve) =>
      hostSocket.emit('chat:send', { content: 'Hello Spark!' }, resolve)
    );
    assert.equal(chatAck.ok, true);
    const chatMsg = await chatReceived;
    assert.equal(chatMsg.content, 'Hello Spark!');
    assert.equal(chatMsg.senderName, 'Host Alice');

    // Participant disconnect cleanup
    const leftNotif = new Promise((resolve) =>
      hostSocket.once('room:participant-left', resolve)
    );
    guestSocket.disconnect();
    const leftPayload = await leftNotif;
    assert.equal(leftPayload.remainingCount, 1);

    hostSocket.disconnect();
  });
});
