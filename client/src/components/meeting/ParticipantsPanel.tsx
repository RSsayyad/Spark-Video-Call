import { Lock, Mic, MicOff, Monitor, Unlock, Video, VideoOff, X } from 'lucide-react';
import type { Participant } from '../../types';

interface ParticipantsPanelProps {
  participants: Participant[];
  selfSocketId: string;
  isHost: boolean;
  isLocked: boolean;
  onToggleLock: () => void;
  onClose: () => void;
}

export function ParticipantsPanel({
  participants,
  selfSocketId,
  isHost,
  isLocked,
  onToggleLock,
  onClose
}: ParticipantsPanelProps) {
  return (
    <aside className="w-full sm:w-80 h-full flex flex-col border-l border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111824]">
      <div className="px-4 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Participants ({participants.length})
          </h3>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">Live room roster</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close participants"
          className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {isHost && (
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-900/50">
          <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
            {isLocked ? 'Room is locked' : 'Room is open'}
          </span>
          <button
            type="button"
            onClick={onToggleLock}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
          >
            {isLocked ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
            {isLocked ? 'Unlock' : 'Lock'}
          </button>
        </div>
      )}

      <div className="flex-1 overflow-y-auto p-3 space-y-2">
        {participants.map((p) => {
          const isSelf = p.socketId === selfSocketId;
          return (
            <div
              key={p.socketId}
              className="p-2.5 rounded-xl border border-slate-200/80 dark:border-slate-800/80 flex items-center justify-between gap-2"
            >
              <div className="min-w-0">
                <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                  {p.displayName} {isSelf ? '(You)' : ''}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 capitalize">{p.role}</p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {p.isScreenSharing && (
                  <span className="p-1 rounded-md bg-orange-500/15 text-orange-500" title="Sharing screen">
                    <Monitor className="w-3.5 h-3.5" />
                  </span>
                )}
                <span
                  className={`p-1 rounded-md ${
                    p.isAudioMuted
                      ? 'bg-rose-500/15 text-rose-500'
                      : 'bg-emerald-500/15 text-emerald-500'
                  }`}
                >
                  {p.isAudioMuted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                </span>
                <span
                  className={`p-1 rounded-md ${
                    p.isVideoOff
                      ? 'bg-slate-200 dark:bg-slate-800 text-slate-500'
                      : 'bg-sky-500/15 text-sky-500'
                  }`}
                >
                  {p.isVideoOff ? <VideoOff className="w-3.5 h-3.5" /> : <Video className="w-3.5 h-3.5" />}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </aside>
  );
}
