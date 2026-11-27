import { useEffect, useRef } from 'react';
import { Mic, MicOff, Monitor, VideoOff, WifiOff } from 'lucide-react';
import type { ConnectionHealth } from '../../services/rtc/types';

interface VideoTileProps {
  displayName: string;
  stream: MediaStream | null;
  isLocal?: boolean;
  isAudioMuted: boolean;
  isVideoOff: boolean;
  isScreenSharing: boolean;
  isActiveSpeaker: boolean;
  role?: 'host' | 'participant' | 'guest';
  connectionHealth?: ConnectionHealth;
  compact?: boolean;
}

export function VideoTile({
  displayName,
  stream,
  isLocal = false,
  isAudioMuted,
  isVideoOff,
  isScreenSharing,
  isActiveSpeaker,
  role,
  connectionHealth,
  compact = false
}: VideoTileProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hasVideoTrack = Boolean(stream && stream.getVideoTracks().some((t) => t.readyState === 'live'));
  const showVideo = hasVideoTrack && (!isVideoOff || isScreenSharing);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    if (el.srcObject !== stream) {
      el.srcObject = stream;
    }
  }, [stream, showVideo]);

  const initials = displayName
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');

  return (
    <div
      className={`relative w-full h-full min-h-[160px] rounded-2xl overflow-hidden bg-slate-900 border-2 transition-all duration-200 flex items-center justify-center ${
        isActiveSpeaker && !isAudioMuted
          ? 'border-orange-500 shadow-[0_0_0_2px_rgba(249,115,22,0.28)]'
          : 'border-slate-800/90 dark:border-slate-800'
      }`}
    >
      {/* Hidden audio playback element when video is hidden so remote audio still plays */}
      {stream && (
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted={isLocal}
          className={`w-full h-full ${
            isScreenSharing ? 'object-contain bg-black' : 'object-cover'
          } ${isLocal && !isScreenSharing ? '-scale-x-100' : ''} ${showVideo ? 'block' : 'hidden'}`}
        />
      )}

      {!showVideo && (
        <div className="flex flex-col items-center justify-center gap-2.5 p-4 select-none">
          <div
            className={`${
              compact ? 'w-12 h-12 text-base' : 'w-16 h-16 sm:w-20 sm:h-20 text-xl sm:text-2xl'
            } rounded-full bg-gradient-to-br from-orange-500 to-amber-500 text-white font-bold flex items-center justify-center shadow-lg`}
          >
            {initials || '?'}
          </div>
          <span className="inline-flex items-center gap-1 text-xs text-slate-400">
            <VideoOff className="w-3.5 h-3.5" />
            Camera off
          </span>
        </div>
      )}

      {/* Top status badges */}
      <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2 pointer-events-none">
        <div className="flex items-center gap-1.5">
          {isScreenSharing && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-orange-600/90 text-white text-[11px] font-semibold backdrop-blur-md">
              <Monitor className="w-3 h-3" />
              Presenting
            </span>
          )}
          {connectionHealth && (connectionHealth === 'reconnecting' || connectionHealth === 'failed') && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-500/90 text-slate-950 text-[11px] font-semibold backdrop-blur-md">
              <WifiOff className="w-3 h-3" />
              {connectionHealth === 'failed' ? 'Reconnecting...' : 'Poor signal'}
            </span>
          )}
        </div>

        {isActiveSpeaker && !isAudioMuted && (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-orange-500/90 text-white text-[11px] font-semibold">
            <span className="w-1.5 h-1.5 rounded-full bg-white animate-ping" />
            Speaking
          </span>
        )}
      </div>

      {/* Bottom participant name + mic pill */}
      <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between gap-2 pointer-events-none">
        <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-xl bg-black/60 backdrop-blur-md text-white text-xs font-medium max-w-[85%]">
          <span className="truncate">
            {displayName}
            {isLocal ? ' (You)' : ''}
          </span>
          {role === 'host' && (
            <span className="px-1.5 py-0.2 rounded bg-orange-500/30 text-orange-300 text-[10px] font-semibold">
              Host
            </span>
          )}
          {role === 'guest' && (
            <span className="px-1.5 py-0.2 rounded bg-slate-600/60 text-slate-200 text-[10px]">
              Guest
            </span>
          )}
        </div>

        <span
          className={`w-7 h-7 rounded-full flex items-center justify-center backdrop-blur-md ${
            isAudioMuted ? 'bg-rose-600/90 text-white' : 'bg-black/55 text-emerald-400'
          }`}
        >
          {isAudioMuted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
        </span>
      </div>
    </div>
  );
}
