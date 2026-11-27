# Spark Video Call

A full-stack real-time WebRTC video calling application built with React, TypeScript, Vite, Tailwind CSS, Node.js, Express, MongoDB, Mongoose, and Socket.IO.

## Architecture

- `client/`: React 19 + TypeScript + Vite + Tailwind CSS v4 frontend
  - `src/services/rtc/`: Modular WebRTC layer (`MediaManager`, `SignalingClient`, `PeerMeshTransport`, `AudioActivityMonitor`) implementing an `RtcTransport` interface designed for future migration to an SFU.
  - `src/pages/`: Landing page, Login, Register, Guest Join, Protected Dashboard (create/join meetings, history, profile), and Meeting Studio (lobby, adaptive video grid, screen share, live chat, participants panel).
- `server/`: Node.js + Express + Mongoose + Socket.IO backend
  - `src/config/`: Environment, MongoDB connection, STUN/TURN ICE server configuration.
  - `src/models/`: `User`, `Meeting`, `MeetingParticipant`, `MeetingHistory`, `ChatMessage`.
  - `src/services/`, `src/controllers/`, `src/routes/`, `src/validators/`, `src/middleware/`, `src/sockets/`.

## Getting Started

1. **Configure environment variables**
   - Copy `server/.env.example` to `server/.env` and set `MONGODB_URI` and a strong `JWT_SECRET` (32+ chars in production).
   - Optionally configure `TURN_URL`, `TURN_USERNAME`, `TURN_CREDENTIAL`, or `ICE_SERVERS_JSON` for NAT traversal behind strict firewalls.
   - Optionally copy `client/.env.example` to `client/.env` if deploying frontend and backend on separate origins.

2. **Install dependencies**
   ```bash
   npm --prefix server install
   npm --prefix client install
   ```

3. **Run in development**
   ```bash
   npm run dev:server
   npm run dev:client
   ```

4. **Run tests & production build**
   ```bash
   npm --prefix server test
   npm --prefix client run build
   ```
