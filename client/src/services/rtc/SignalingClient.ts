import { io, type Socket } from 'socket.io-client';
import type { ChatMessage, Meeting, Participant } from '../../types';

const SOCKET_URL = (import.meta.env.VITE_SOCKET_URL || '').replace(/\/$/, '') || undefined;

export interface RoomJoinResponse {
  ok: boolean;
  error?: string;
  meeting?: Meeting;
  self?: Participant;
  participants?: Participant[];
  chatHistory?: ChatMessage[];
}

export class SignalingClient {
  private socket: Socket | null = null;

  connect(): Socket {
    if (this.socket && this.socket.connected) {
      return this.socket;
    }

    this.socket = io(SOCKET_URL, {
      withCredentials: true,
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: 8,
      reconnectionDelay: 1000
    });

    return this.socket;
  }

  getSocket(): Socket | null {
    return this.socket;
  }

  getSocketId(): string | undefined {
    return this.socket?.id;
  }

  joinRoom(
    code: string,
    initialMedia: { isAudioMuted: boolean; isVideoOff: boolean }
  ): Promise<RoomJoinResponse> {
    return new Promise((resolve) => {
      if (!this.socket) {
        resolve({ ok: false, error: 'Socket not connected' });
        return;
      }
      this.socket.emit('room:join', { code, ...initialMedia }, (resp: RoomJoinResponse) => {
        resolve(resp);
      });
    });
  }

  leaveRoom(): Promise<void> {
    return new Promise((resolve) => {
      if (!this.socket || !this.socket.connected) {
        resolve();
        return;
      }
      this.socket.emit('room:leave', {}, () => resolve());
    });
  }

  sendOffer(targetSocketId: string, sdp: RTCSessionDescriptionInit): void {
    this.socket?.emit('webrtc:offer', { targetSocketId, sdp });
  }

  sendAnswer(targetSocketId: string, sdp: RTCSessionDescriptionInit): void {
    this.socket?.emit('webrtc:answer', { targetSocketId, sdp });
  }

  sendIceCandidate(targetSocketId: string, candidate: RTCIceCandidateInit): void {
    this.socket?.emit('webrtc:ice-candidate', { targetSocketId, candidate });
  }

  updateMediaState(state: { isAudioMuted?: boolean; isVideoOff?: boolean }): void {
    this.socket?.emit('media:state', state);
  }

  updateScreenState(isScreenSharing: boolean): void {
    this.socket?.emit('screen:state', { isScreenSharing });
  }

  sendChatMessage(content: string): Promise<{ ok: boolean; error?: string; message?: ChatMessage }> {
    return new Promise((resolve) => {
      if (!this.socket) {
        resolve({ ok: false, error: 'Disconnected from chat' });
        return;
      }
      this.socket.emit('chat:send', { content }, resolve);
    });
  }

  endMeeting(): Promise<{ ok: boolean; error?: string }> {
    return new Promise((resolve) => {
      if (!this.socket) {
        resolve({ ok: false, error: 'Not connected' });
        return;
      }
      this.socket.emit('meeting:end', {}, resolve);
    });
  }

  disconnect(): void {
    if (this.socket) {
      this.socket.removeAllListeners();
      this.socket.disconnect();
      this.socket = null;
    }
  }
}
