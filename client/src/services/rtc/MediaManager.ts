import type { MediaAcquireResult } from './types';

function describeMediaError(err: unknown): { message: string; denied: boolean } {
  const domErr = err as DOMException | undefined;
  const name = domErr?.name || '';

  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    return {
      message: 'Camera or microphone permission was denied. Allow access in your browser site settings to broadcast audio/video.',
      denied: true
    };
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return {
      message: 'No camera or microphone device was detected on this system.',
      denied: false
    };
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return {
      message: 'Your camera or microphone is currently in use by another application.',
      denied: false
    };
  }
  return {
    message: domErr?.message || 'Unable to access camera or microphone.',
    denied: false
  };
}

export class MediaManager {
  private cameraStream: MediaStream | null = null;
  private screenStream: MediaStream | null = null;

  async acquireLocalMedia(wantAudio = true, wantVideo = true): Promise<MediaAcquireResult> {
    this.stopCameraStream();

    if (!navigator.mediaDevices?.getUserMedia) {
      return {
        stream: null,
        hasAudio: false,
        hasVideo: false,
        error: 'WebRTC media devices require HTTPS or localhost.',
        permissionDenied: false
      };
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: wantAudio
          ? { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
          : false,
        video: wantVideo
          ? { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } }
          : false
      });
      this.cameraStream = stream;
      return {
        stream,
        hasAudio: stream.getAudioTracks().length > 0,
        hasVideo: stream.getVideoTracks().length > 0,
        error: null,
        permissionDenied: false
      };
    } catch (err) {
      // Fallback to audio-only if video device failed/missing while audio was wanted
      if (wantAudio && wantVideo) {
        try {
          const audioOnly = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
          this.cameraStream = audioOnly;
          const described = describeMediaError(err);
          return {
            stream: audioOnly,
            hasAudio: true,
            hasVideo: false,
            error: `Joined with microphone only (${described.message})`,
            permissionDenied: described.denied
          };
        } catch (audioErr) {
          const described = describeMediaError(audioErr);
          return {
            stream: null,
            hasAudio: false,
            hasVideo: false,
            error: described.message,
            permissionDenied: described.denied
          };
        }
      }

      const described = describeMediaError(err);
      return {
        stream: null,
        hasAudio: false,
        hasVideo: false,
        error: described.message,
        permissionDenied: described.denied
      };
    }
  }

  getCameraStream(): MediaStream | null {
    return this.cameraStream;
  }

  getScreenStream(): MediaStream | null {
    return this.screenStream;
  }

  getActiveVideoTrack(): MediaStreamTrack | null {
    if (this.screenStream) {
      return this.screenStream.getVideoTracks()[0] || null;
    }
    return this.cameraStream?.getVideoTracks()[0] || null;
  }

  getAudioTrack(): MediaStreamTrack | null {
    return this.cameraStream?.getAudioTracks()[0] || null;
  }

  setAudioEnabled(enabled: boolean): boolean {
    const tracks = this.cameraStream?.getAudioTracks() || [];
    for (const t of tracks) {
      t.enabled = enabled;
    }
    return tracks.length > 0 && enabled;
  }

  setVideoEnabled(enabled: boolean): boolean {
    const tracks = this.cameraStream?.getVideoTracks() || [];
    for (const t of tracks) {
      t.enabled = enabled;
    }
    return tracks.length > 0 && enabled;
  }

  async startScreenShare(onBrowserStop: () => void): Promise<MediaStream> {
    if (!navigator.mediaDevices?.getDisplayMedia) {
      throw new Error('Screen sharing is not supported in this browser.');
    }

    const stream = await navigator.mediaDevices.getDisplayMedia({
      video: { frameRate: { ideal: 30 } },
      audio: false
    });

    this.stopScreenShare();
    this.screenStream = stream;

    const [videoTrack] = stream.getVideoTracks();
    if (videoTrack) {
      videoTrack.addEventListener('ended', () => {
        this.stopScreenShare();
        onBrowserStop();
      });
    }

    return stream;
  }

  stopScreenShare(): void {
    if (this.screenStream) {
      for (const track of this.screenStream.getTracks()) {
        track.stop();
      }
      this.screenStream = null;
    }
  }

  stopCameraStream(): void {
    if (this.cameraStream) {
      for (const track of this.cameraStream.getTracks()) {
        track.stop();
      }
      this.cameraStream = null;
    }
  }

  dispose(): void {
    this.stopScreenShare();
    this.stopCameraStream();
  }
}
