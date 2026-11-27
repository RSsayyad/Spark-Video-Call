export type ConnectionHealth = 'connecting' | 'connected' | 'reconnecting' | 'disconnected' | 'failed';

export interface MediaAcquireResult {
  stream: MediaStream | null;
  hasAudio: boolean;
  hasVideo: boolean;
  error: string | null;
  permissionDenied: boolean;
}

/**
 * Transport abstraction allowing PeerMeshTransport to be replaced by an SFU transport
 * (e.g., LiveKit / mediasoup) without changing meeting UI components.
 */
export interface RtcTransport {
  initialize(localStream: MediaStream | null, iceServers: RTCIceServer[]): void;
  connectToPeer(remoteSocketId: string): Promise<void>;
  removePeer(remoteSocketId: string): void;
  replaceVideoTrack(track: MediaStreamTrack | null): Promise<void>;
  replaceAudioTrack(track: MediaStreamTrack | null): Promise<void>;
  dispose(): void;
}
