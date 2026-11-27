import { SignalingClient } from './SignalingClient';
import type { ConnectionHealth, RtcTransport } from './types';

interface PeerEntry {
  pc: RTCPeerConnection;
  remoteStream: MediaStream;
  makingOffer: boolean;
  ignoreOffer: boolean;
  polite: boolean;
  pendingCandidates: RTCIceCandidateInit[];
  restartTimer: number | null;
}

export interface PeerMeshCallbacks {
  onRemoteStream: (socketId: string, stream: MediaStream) => void;
  onRemoteRemoved: (socketId: string) => void;
  onPeerHealthChange: (socketId: string, health: ConnectionHealth) => void;
}

/**
 * Full-mesh WebRTC transport using RTCPeerConnection with Perfect Negotiation
 * and automatic ICE restart recovery. Implements RtcTransport for clean SFU migration.
 */
export class PeerMeshTransport implements RtcTransport {
  private peers = new Map<string, PeerEntry>();
  private localStream: MediaStream | null = null;
  private activeVideoTrack: MediaStreamTrack | null = null;
  private iceServers: RTCIceServer[] = [];
  private signaling: SignalingClient;
  private callbacks: PeerMeshCallbacks;

  constructor(signaling: SignalingClient, callbacks: PeerMeshCallbacks) {
    this.signaling = signaling;
    this.callbacks = callbacks;
  }

  initialize(localStream: MediaStream | null, iceServers: RTCIceServer[]): void {
    this.localStream = localStream;
    this.activeVideoTrack = localStream?.getVideoTracks()[0] || null;
    this.iceServers = iceServers;
  }

  private createPeerEntry(remoteSocketId: string): PeerEntry {
    const existing = this.peers.get(remoteSocketId);
    if (existing) return existing;

    const selfId = this.signaling.getSocketId() || '';
    const polite = selfId < remoteSocketId;

    const pc = new RTCPeerConnection({
      iceServers: this.iceServers,
      iceCandidatePoolSize: 4
    });

    const remoteStream = new MediaStream();

    const entry: PeerEntry = {
      pc,
      remoteStream,
      makingOffer: false,
      ignoreOffer: false,
      polite,
      pendingCandidates: [],
      restartTimer: null
    };

    // Add local audio + active video (camera or screen) transceivers/tracks
    const audioTrack = this.localStream?.getAudioTracks()[0] || null;
    if (audioTrack) {
      pc.addTrack(audioTrack, this.localStream!);
    } else {
      pc.addTransceiver('audio', { direction: 'recvonly' });
    }

    if (this.activeVideoTrack) {
      const sourceStream = this.localStream || new MediaStream([this.activeVideoTrack]);
      pc.addTrack(this.activeVideoTrack, sourceStream);
    } else {
      pc.addTransceiver('video', { direction: 'recvonly' });
    }

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        this.signaling.sendIceCandidate(remoteSocketId, event.candidate.toJSON());
      }
    };

    pc.ontrack = (event) => {
      if (event.streams?.[0]) {
        for (const track of event.streams[0].getTracks()) {
          if (!remoteStream.getTracks().some((t) => t.id === track.id)) {
            remoteStream.addTrack(track);
          }
        }
      } else if (event.track) {
        if (!remoteStream.getTracks().some((t) => t.id === event.track.id)) {
          remoteStream.addTrack(event.track);
        }
      }
      this.callbacks.onRemoteStream(remoteSocketId, remoteStream);
    };

    pc.onnegotiationneeded = async () => {
      try {
        entry.makingOffer = true;
        await pc.setLocalDescription();
        if (pc.localDescription) {
          this.signaling.sendOffer(remoteSocketId, pc.localDescription);
        }
      } catch {
        // Ignore transient negotiation abort during peer teardown
      } finally {
        entry.makingOffer = false;
      }
    };

    pc.oniceconnectionstatechange = () => {
      const state = pc.iceConnectionState;
      if (entry.restartTimer) {
        window.clearTimeout(entry.restartTimer);
        entry.restartTimer = null;
      }

      if (state === 'connected' || state === 'completed') {
        this.callbacks.onPeerHealthChange(remoteSocketId, 'connected');
      } else if (state === 'checking') {
        this.callbacks.onPeerHealthChange(remoteSocketId, 'connecting');
      } else if (state === 'disconnected') {
        this.callbacks.onPeerHealthChange(remoteSocketId, 'reconnecting');
        entry.restartTimer = window.setTimeout(() => {
          void this.attemptIceRestart(remoteSocketId);
        }, 2500);
      } else if (state === 'failed') {
        this.callbacks.onPeerHealthChange(remoteSocketId, 'failed');
        void this.attemptIceRestart(remoteSocketId);
      } else if (state === 'closed') {
        this.callbacks.onPeerHealthChange(remoteSocketId, 'disconnected');
      }
    };

    this.peers.set(remoteSocketId, entry);
    return entry;
  }

  private async attemptIceRestart(remoteSocketId: string): Promise<void> {
    const entry = this.peers.get(remoteSocketId);
    if (!entry) return;
    try {
      entry.makingOffer = true;
      const offer = await entry.pc.createOffer({ iceRestart: true });
      await entry.pc.setLocalDescription(offer);
      if (entry.pc.localDescription) {
        this.signaling.sendOffer(remoteSocketId, entry.pc.localDescription);
      }
    } catch {
      // Ignore if connection closed
    } finally {
      entry.makingOffer = false;
    }
  }

  async connectToPeer(remoteSocketId: string): Promise<void> {
    const entry = this.createPeerEntry(remoteSocketId);
    const selfId = this.signaling.getSocketId() || '';
    // Deterministic initiator: impolite peer initiates offer immediately
    if (selfId > remoteSocketId && entry.pc.signalingState === 'stable') {
      try {
        entry.makingOffer = true;
        await entry.pc.setLocalDescription();
        if (entry.pc.localDescription) {
          this.signaling.sendOffer(remoteSocketId, entry.pc.localDescription);
        }
      } catch {
        // Handled by negotiationneeded fallback
      } finally {
        entry.makingOffer = false;
      }
    }
  }

  async handleRemoteOffer(fromSocketId: string, sdp: RTCSessionDescriptionInit): Promise<void> {
    const entry = this.createPeerEntry(fromSocketId);
    const { pc } = entry;

    const offerCollision = entry.makingOffer || pc.signalingState !== 'stable';
    entry.ignoreOffer = !entry.polite && offerCollision;
    if (entry.ignoreOffer) return;

    try {
      await pc.setRemoteDescription(new RTCSessionDescription(sdp));
      await this.flushPendingCandidates(entry);
      await pc.setLocalDescription();
      if (pc.localDescription) {
        this.signaling.sendAnswer(fromSocketId, pc.localDescription);
      }
    } catch {
      // Ignore transient signaling errors
    }
  }

  async handleRemoteAnswer(fromSocketId: string, sdp: RTCSessionDescriptionInit): Promise<void> {
    const entry = this.peers.get(fromSocketId);
    if (!entry) return;
    try {
      if (entry.pc.signalingState === 'have-local-offer') {
        await entry.pc.setRemoteDescription(new RTCSessionDescription(sdp));
        await this.flushPendingCandidates(entry);
      }
    } catch {
      // Ignore mismatched state
    }
  }

  async handleRemoteIceCandidate(fromSocketId: string, candidate: RTCIceCandidateInit): Promise<void> {
    const entry = this.peers.get(fromSocketId);
    if (!entry) return;
    if (!entry.pc.remoteDescription) {
      entry.pendingCandidates.push(candidate);
      return;
    }
    try {
      await entry.pc.addIceCandidate(new RTCIceCandidate(candidate));
    } catch {
      if (!entry.ignoreOffer) {
        // Ignore stale candidate
      }
    }
  }

  private async flushPendingCandidates(entry: PeerEntry): Promise<void> {
    while (entry.pendingCandidates.length > 0) {
      const next = entry.pendingCandidates.shift();
      if (next) {
        try {
          await entry.pc.addIceCandidate(new RTCIceCandidate(next));
        } catch {
          // Ignore stale candidate
        }
      }
    }
  }

  async replaceVideoTrack(track: MediaStreamTrack | null): Promise<void> {
    this.activeVideoTrack = track;
    for (const entry of this.peers.values()) {
      const videoTransceiver = entry.pc
        .getTransceivers()
        .find((t) => t.sender.track?.kind === 'video' || t.receiver.track?.kind === 'video');

      if (videoTransceiver) {
        if (track && videoTransceiver.direction === 'recvonly') {
          videoTransceiver.direction = 'sendrecv';
        }
        await videoTransceiver.sender.replaceTrack(track);
      }
    }
  }

  async replaceAudioTrack(track: MediaStreamTrack | null): Promise<void> {
    for (const entry of this.peers.values()) {
      const audioTransceiver = entry.pc
        .getTransceivers()
        .find((t) => t.sender.track?.kind === 'audio' || t.receiver.track?.kind === 'audio');

      if (audioTransceiver) {
        if (track && audioTransceiver.direction === 'recvonly') {
          audioTransceiver.direction = 'sendrecv';
        }
        await audioTransceiver.sender.replaceTrack(track);
      }
    }
  }

  removePeer(remoteSocketId: string): void {
    const entry = this.peers.get(remoteSocketId);
    if (!entry) return;
    if (entry.restartTimer) {
      window.clearTimeout(entry.restartTimer);
    }
    entry.pc.onicecandidate = null;
    entry.pc.ontrack = null;
    entry.pc.onnegotiationneeded = null;
    entry.pc.oniceconnectionstatechange = null;
    entry.pc.close();
    this.peers.delete(remoteSocketId);
    this.callbacks.onRemoteRemoved(remoteSocketId);
  }

  dispose(): void {
    for (const socketId of Array.from(this.peers.keys())) {
      this.removePeer(socketId);
    }
    this.localStream = null;
    this.activeVideoTrack = null;
  }
}
