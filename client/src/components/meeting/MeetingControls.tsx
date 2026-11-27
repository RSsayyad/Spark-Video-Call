import {
  Check,
  Copy,
  MessageSquare,
  Mic,
  MicOff,
  MonitorOff,
  MonitorUp,
  PhoneOff,
  Users,
  Video,
  VideoOff
} from 'lucide-react';

interface MeetingControlsProps {
  isAudioMuted: boolean;
  isVideoOff: boolean;
  isScreenSharing: boolean;
  chatOpen: boolean;
  participantsOpen: boolean;
  unreadCount: number;
  participantCount: number;
  copied: boolean;
  isHost: boolean;
  onToggleAudio: () => void;
  onToggleVideo: () => void;
  onToggleScreenShare: () => void;
  onToggleChat: () => void;
  onToggleParticipants: () => void;
  onCopyInvite: () => void;
  onLeave: () => void;
  onEndForAll: () => void;
}

export function MeetingControls({
  isAudioMuted,
  isVideoOff,
  isScreenSharing,
  chatOpen,
  participantsOpen,
  unreadCount,
  participantCount,
  copied,
  isHost,
  onToggleAudio,
  onToggleVideo,
  onToggleScreenShare,
  onToggleChat,
  onToggleParticipants,
  onCopyInvite,
  onLeave,
  onEndForAll
}: MeetingControlsProps) {
  return (
    <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#0D121B]/95 backdrop-blur-xl flex flex-wrap items-center justify-center gap-2 sm:gap-3">
      <button
        type="button"
        onClick={onToggleAudio}
        aria-label={isAudioMuted ? 'Unmute microphone' : 'Mute microphone'}
        className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl text-sm font-medium transition-colors cursor-pointer ${
          isAudioMuted
            ? 'bg-rose-600 text-white hover:bg-rose-500'
            : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 hover:bg-slate-200 dark:hover:bg-slate-700'
        }`}
      >
        {isAudioMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
        <span className="hidden md:inline">{isAudioMuted ? 'Unmute' : 'Mute'}</span>
      </button>

      <button
        type="button"
        onClick={onToggleVideo}
        aria-label={isVideoOff ? 'Turn camera on' : 'Turn camera off'}
        className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl text-sm font-medium transition-colors cursor-pointer ${
          isVideoOff
            ? 'bg-rose-600 text-white hover:bg-rose-500'
            : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 hover:bg-slate-200 dark:hover:bg-slate-700'
        }`}
      >
        {isVideoOff ? <VideoOff className="w-4 h-4" /> : <Video className="w-4 h-4" />}
        <span className="hidden md:inline">{isVideoOff ? 'Start Video' : 'Stop Video'}</span>
      </button>

      <button
        type="button"
        onClick={onToggleScreenShare}
        aria-label={isScreenSharing ? 'Stop sharing screen' : 'Share screen'}
        className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl text-sm font-medium transition-colors cursor-pointer ${
          isScreenSharing
            ? 'bg-orange-600 text-white hover:bg-orange-500'
            : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 hover:bg-slate-200 dark:hover:bg-slate-700'
        }`}
      >
        {isScreenSharing ? <MonitorOff className="w-4 h-4" /> : <MonitorUp className="w-4 h-4" />}
        <span className="hidden md:inline">{isScreenSharing ? 'Stop Share' : 'Share Screen'}</span>
      </button>

      <div className="h-6 w-px bg-slate-200 dark:bg-slate-800 hidden sm:block" />

      <button
        type="button"
        onClick={onToggleChat}
        aria-label="Toggle chat"
        className={`relative inline-flex items-center gap-2 px-3.5 py-2.5 rounded-2xl text-sm font-medium transition-colors cursor-pointer ${
          chatOpen
            ? 'bg-orange-500/15 text-orange-600 dark:text-orange-400 border border-orange-500/30'
            : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 hover:bg-slate-200 dark:hover:bg-slate-700'
        }`}
      >
        <MessageSquare className="w-4 h-4" />
        <span className="hidden sm:inline">Chat</span>
        {unreadCount > 0 && (
          <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-orange-600 text-white text-[10px] font-bold flex items-center justify-center">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      <button
        type="button"
        onClick={onToggleParticipants}
        aria-label="Toggle participants"
        className={`inline-flex items-center gap-2 px-3.5 py-2.5 rounded-2xl text-sm font-medium transition-colors cursor-pointer ${
          participantsOpen
            ? 'bg-orange-500/15 text-orange-600 dark:text-orange-400 border border-orange-500/30'
            : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 hover:bg-slate-200 dark:hover:bg-slate-700'
        }`}
      >
        <Users className="w-4 h-4" />
        <span className="text-xs font-semibold">{participantCount}</span>
      </button>

      <button
        type="button"
        onClick={onCopyInvite}
        className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 hover:bg-slate-200 dark:hover:bg-slate-700 text-sm font-medium transition-colors cursor-pointer"
      >
        {copied ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
        <span className="hidden lg:inline">{copied ? 'Copied' : 'Invite'}</span>
      </button>

      <div className="h-6 w-px bg-slate-200 dark:bg-slate-800 hidden sm:block" />

      <button
        type="button"
        onClick={onLeave}
        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-rose-600 hover:bg-rose-500 text-white text-sm font-semibold transition-colors cursor-pointer"
      >
        <PhoneOff className="w-4 h-4" />
        <span>Leave</span>
      </button>

      {isHost && (
        <button
          type="button"
          onClick={onEndForAll}
          className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-2xl border border-rose-500/40 bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 text-xs font-semibold transition-colors cursor-pointer"
        >
          End for All
        </button>
      )}
    </div>
  );
}
