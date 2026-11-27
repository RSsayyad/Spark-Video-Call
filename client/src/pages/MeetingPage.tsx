import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  Copy,
  Flame,
  Lock,
  Mic,
  MicOff,
  RefreshCw,
  Users,
  Video,
  VideoOff
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { ThemeToggleButton } from '../components/Navbar';
import { ApiError, meetingApi } from '../services/api';
import type { ChatMessage, Meeting, Participant } from '../types';
import { getMeetingShareLink, normalizeMeetingCode } from '../utils/meetingCode';
import { MediaManager } from '../services/rtc/MediaManager';
import { SignalingClient } from '../services/rtc/SignalingClient';
import { PeerMeshTransport } from '../services/rtc/PeerMeshTransport';
import { AudioActivityMonitor } from '../services/rtc/AudioActivityMonitor';
import type { ConnectionHealth } from '../services/rtc/types';
import { VideoTile } from '../components/meeting/VideoTile';
import { ChatPanel } from '../components/meeting/ChatPanel';
import { ParticipantsPanel } from '../components/meeting/ParticipantsPanel';
import { MeetingControls } from '../components/meeting/MeetingControls';

function getGridClass(count: number): string {
  if (count <= 1) return 'grid-cols-1 max-w-4xl mx-auto';
  if (count === 2) return 'grid-cols-1 md:grid-cols-2';
  if (count <= 4) return 'grid-cols-1 sm:grid-cols-2';
  if (count <= 6) return 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3';
  return 'grid-cols-2 lg:grid-cols-3 xl:grid-cols-4';
}

export function MeetingPage() {
  const { code: rawCode } = useParams<{ code: string }>();
  const code = normalizeMeetingCode(rawCode || '');
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();

  const [phase, setPhase] = useState<'loading' | 'lobby' | 'in-call' | 'ended' | 'error'>('loading');
  const [meeting, setMeeting] = useState<Meeting | null>(null);
  const [errorMessage, setErrorMessage] = useState('');
  const [endedNotice, setEndedNotice] = useState('');

  // Guest name entry if unauthenticated
  const [guestSession, setGuestSession] = useState<{ guestId: string; displayName: string } | null>(() => {
    const raw = sessionStorage.getItem(`spark_guest_${code}`);
    return raw ? (JSON.parse(raw) as { guestId: string; displayName: string }) : null;
  });
  const [guestNameInput, setGuestNameInput] = useState('');
  const [guestJoining, setGuestJoining] = useState(false);

  // Local media state
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [previewStream, setPreviewStream] = useState<MediaStream | null>(null);
  const [mediaNotice, setMediaNotice] = useState<string | null>(null);
  const [isAudioMuted, setIsAudioMuted] = useState(false);
  const [isVideoOff, setIsVideoOff] = useState(false);
  const [isScreenSharing, setIsScreenSharing] = useState(false);

  // Active call state
  const [selfParticipant, setSelfParticipant] = useState<Participant | null>(null);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [remoteStreams, setRemoteStreams] = useState<Record<string, MediaStream>>({});
  const [peerHealth, setPeerHealth] = useState<Record<string, ConnectionHealth>>({});
  const [activeSpeakers, setActiveSpeakers] = useState<Set<string>>(new Set());
  const [socketConnected, setSocketConnected] = useState(true);

  // Panels & UI
  const [chatOpen, setChatOpen] = useState(false);
  const [participantsOpen, setParticipantsOpen] = useState(false);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [copied, setCopied] = useState(false);
  const [joiningRoom, setJoiningRoom] = useState(false);

  const mediaRef = useRef(new MediaManager());
  const signalingRef = useRef(new SignalingClient());
  const transportRef = useRef<PeerMeshTransport | null>(null);
  const audioMonitorRef = useRef<AudioActivityMonitor | null>(null);
  const chatOpenRef = useRef(false);
  const wasVideoOffBeforeShareRef = useRef(false);

  useEffect(() => {
    chatOpenRef.current = chatOpen;
    if (chatOpen) setUnreadCount(0);
  }, [chatOpen]);

  // Load meeting metadata & acquire lobby preview media
  const initLobbyMedia = useCallback(async () => {
    const result = await mediaRef.current.acquireLocalMedia(true, true);
    setLocalStream(result.stream);
    setPreviewStream(result.stream);
    setMediaNotice(result.error);
    if (!result.hasAudio) setIsAudioMuted(true);
    if (!result.hasVideo) setIsVideoOff(true);
  }, []);

  useEffect(() => {
    if (authLoading) return;
    let cancelled = false;

    const load = async () => {
      try {
        const data = await meetingApi.getByCode(code);
        if (cancelled) return;
        setMeeting(data.meeting);

        if (data.meeting.status === 'ended') {
          setEndedNotice('This meeting has already ended.');
          setPhase('ended');
          return;
        }
        if (data.meeting.isLocked) {
          setErrorMessage('This meeting is currently locked by the host.');
          setPhase('error');
          return;
        }

        setPhase('lobby');
        await initLobbyMedia();
      } catch (err) {
        if (cancelled) return;
        setErrorMessage(err instanceof ApiError ? err.message : 'Unable to load meeting.');
        setPhase('error');
      }
    };

    void load();

    return () => {
      cancelled = true;
    };
  }, [authLoading, code, initLobbyMedia]);

  // Full cleanup on unmount
  useEffect(() => {
    const media = mediaRef.current;
    const signaling = signalingRef.current;
    return () => {
      audioMonitorRef.current?.dispose();
      transportRef.current?.dispose();
      void signaling.leaveRoom();
      signaling.disconnect();
      media.dispose();
    };
  }, []);

  const syncPreviewToLocal = useCallback(() => {
    const screen = mediaRef.current.getScreenStream();
    const cam = mediaRef.current.getCameraStream();
    setPreviewStream(screen || cam);
  }, []);

  const handleToggleAudio = () => {
    const nextMuted = !isAudioMuted;
    const hasTrack = Boolean(mediaRef.current.getAudioTrack());
    if (hasTrack) {
      mediaRef.current.setAudioEnabled(!nextMuted);
    }
    setIsAudioMuted(nextMuted);
    if (phase === 'in-call') {
      signalingRef.current.updateMediaState({ isAudioMuted: nextMuted });
      setParticipants((prev) =>
        prev.map((p) => (p.socketId === selfParticipant?.socketId ? { ...p, isAudioMuted: nextMuted } : p))
      );
    }
  };

  const handleToggleVideo = async () => {
    const nextOff = !isVideoOff;
    if (!nextOff && !mediaRef.current.getCameraStream()?.getVideoTracks().length) {
      const res = await mediaRef.current.acquireLocalMedia(!isAudioMuted, true);
      setLocalStream(res.stream);
      if (res.error) setMediaNotice(res.error);
      if (!res.hasVideo) return;
      if (phase === 'in-call' && transportRef.current) {
        await transportRef.current.replaceVideoTrack(res.stream?.getVideoTracks()[0] || null);
        await transportRef.current.replaceAudioTrack(res.stream?.getAudioTracks()[0] || null);
      }
    } else {
      mediaRef.current.setVideoEnabled(!nextOff);
    }

    setIsVideoOff(nextOff);
    if (!isScreenSharing) {
      syncPreviewToLocal();
    }
    if (phase === 'in-call') {
      signalingRef.current.updateMediaState({ isVideoOff: nextOff });
      setParticipants((prev) =>
        prev.map((p) => (p.socketId === selfParticipant?.socketId ? { ...p, isVideoOff: nextOff } : p))
      );
    }
  };

  const stopScreenSharingFlow = useCallback(async () => {
    mediaRef.current.stopScreenShare();
    setIsScreenSharing(false);

    const camTrack = mediaRef.current.getCameraStream()?.getVideoTracks()[0] || null;
    if (camTrack) {
      camTrack.enabled = !wasVideoOffBeforeShareRef.current;
    }
    setIsVideoOff(wasVideoOffBeforeShareRef.current);

    if (transportRef.current) {
      await transportRef.current.replaceVideoTrack(camTrack);
    }
    syncPreviewToLocal();
    signalingRef.current.updateScreenState(false);
    signalingRef.current.updateMediaState({ isVideoOff: wasVideoOffBeforeShareRef.current });
  }, [syncPreviewToLocal]);

  const handleToggleScreenShare = async () => {
    if (isScreenSharing) {
      await stopScreenSharingFlow();
      return;
    }

    try {
      wasVideoOffBeforeShareRef.current = isVideoOff;
      const screenStream = await mediaRef.current.startScreenShare(() => {
        void stopScreenSharingFlow();
      });

      const screenTrack = screenStream.getVideoTracks()[0] || null;
      if (transportRef.current && screenTrack) {
        await transportRef.current.replaceVideoTrack(screenTrack);
      }
      setIsScreenSharing(true);
      setPreviewStream(screenStream);
      signalingRef.current.updateScreenState(true);
    } catch (err) {
      const domErr = err as DOMException | undefined;
      if (domErr?.name !== 'AbortError' && domErr?.name !== 'NotAllowedError') {
        setMediaNotice(domErr?.message || 'Unable to start screen sharing.');
      }
    }
  };

  const enterActiveCall = async () => {
    setJoiningRoom(true);
    setErrorMessage('');

    try {
      const { iceServers } = await meetingApi.iceServers();
      const signaling = signalingRef.current;
      const socket = signaling.connect();

      const monitor = new AudioActivityMonitor((activeIds) => {
        setActiveSpeakers(new Set(activeIds));
      });
      monitor.start();
      audioMonitorRef.current = monitor;

      if (localStream) {
        monitor.setStream('local', localStream);
      }

      const transport = new PeerMeshTransport(signaling, {
        onRemoteStream: (socketId, stream) => {
          setRemoteStreams((prev) => ({ ...prev, [socketId]: stream }));
          monitor.setStream(socketId, stream);
        },
        onRemoteRemoved: (socketId) => {
          setRemoteStreams((prev) => {
            const copy = { ...prev };
            delete copy[socketId];
            return copy;
          });
          monitor.removeStream(socketId);
        },
        onPeerHealthChange: (socketId, health) => {
          setPeerHealth((prev) => ({ ...prev, [socketId]: health }));
        }
      });
      transport.initialize(localStream, iceServers);
      transportRef.current = transport;

      socket.off();
      let hasJoinedOnce = false;
      socket.on('connect', () => {
        setSocketConnected(true);
        if (hasJoinedOnce) {
          void signaling.joinRoom(code, { isAudioMuted, isVideoOff }).then((res) => {
            if (res.ok && res.self && res.participants) {
              setSelfParticipant(res.self);
              setParticipants(res.participants);
            }
          });
        }
      });
      socket.on('disconnect', () => setSocketConnected(false));

      socket.on('room:participant-joined', ({ participant }: { participant: Participant }) => {
        setParticipants((prev) => {
          const exists = prev.some((p) => p.socketId === participant.socketId);
          return exists ? prev.map((p) => (p.socketId === participant.socketId ? participant : p)) : [...prev, participant];
        });
        void transport.connectToPeer(participant.socketId);
      });

      socket.on('room:participant-updated', ({ participant }: { participant: Participant }) => {
        setParticipants((prev) =>
          prev.map((p) => (p.socketId === participant.socketId ? participant : p))
        );
      });

      socket.on('room:participant-left', ({ socketId }: { socketId: string }) => {
        transport.removePeer(socketId);
        setParticipants((prev) => prev.filter((p) => p.socketId !== socketId));
      });

      socket.on('webrtc:offer', ({ fromSocketId, sdp }: { fromSocketId: string; sdp: RTCSessionDescriptionInit }) => {
        void transport.handleRemoteOffer(fromSocketId, sdp);
      });

      socket.on('webrtc:answer', ({ fromSocketId, sdp }: { fromSocketId: string; sdp: RTCSessionDescriptionInit }) => {
        void transport.handleRemoteAnswer(fromSocketId, sdp);
      });

      socket.on('webrtc:ice-candidate', ({ fromSocketId, candidate }: { fromSocketId: string; candidate: RTCIceCandidateInit }) => {
        void transport.handleRemoteIceCandidate(fromSocketId, candidate);
      });

      socket.on('chat:message', (msg: ChatMessage) => {
        setChatMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
        if (!chatOpenRef.current) {
          setUnreadCount((c) => c + 1);
        }
      });

      socket.on('meeting:lock-changed', ({ isLocked }: { isLocked: boolean }) => {
        setMeeting((prev) => (prev ? { ...prev, isLocked } : prev));
      });

      socket.on('meeting:ended', ({ endedBy }: { endedBy?: string }) => {
        mediaRef.current.dispose();
        transport.dispose();
        monitor.dispose();
        signaling.disconnect();
        setEndedNotice(endedBy ? `Meeting ended by ${endedBy}.` : 'This meeting has ended.');
        setPhase('ended');
      });

      if (!socket.connected) {
        await new Promise<void>((resolve, reject) => {
          const timer = window.setTimeout(() => reject(new Error('Signaling connection timed out')), 10000);
          socket.once('connect', () => {
            window.clearTimeout(timer);
            resolve();
          });
          socket.once('connect_error', (err) => {
            window.clearTimeout(timer);
            reject(err);
          });
        });
      }

      const joinRes = await signaling.joinRoom(code, { isAudioMuted, isVideoOff });
      if (!joinRes.ok || !joinRes.self || !joinRes.participants) {
        throw new Error(joinRes.error || 'Could not join meeting room');
      }
      hasJoinedOnce = true;

      setMeeting(joinRes.meeting || meeting);
      setSelfParticipant(joinRes.self);
      setParticipants(joinRes.participants);
      setChatMessages(joinRes.chatHistory || []);
      setPhase('in-call');

      // Initiate connections to participants already in room
      for (const peer of joinRes.participants) {
        if (peer.socketId !== joinRes.self.socketId) {
          void transport.connectToPeer(peer.socketId);
        }
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to enter meeting room');
      setPhase('error');
    } finally {
      setJoiningRoom(false);
    }
  };

  const handleGuestLobbySubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!guestNameInput.trim()) return;
    setGuestJoining(true);
    setErrorMessage('');
    try {
      const data = await meetingApi.joinAsGuest({
        displayName: guestNameInput.trim(),
        meetingCode: code
      });
      sessionStorage.setItem(`spark_guest_${code}`, JSON.stringify(data.guest));
      setGuestSession(data.guest);
    } catch (err) {
      setErrorMessage(err instanceof ApiError ? err.message : 'Unable to verify guest access');
    } finally {
      setGuestJoining(false);
    }
  };

  const handleLeaveCall = async () => {
    audioMonitorRef.current?.dispose();
    transportRef.current?.dispose();
    await signalingRef.current.leaveRoom();
    signalingRef.current.disconnect();
    mediaRef.current.dispose();
    navigate(user ? '/dashboard' : '/');
  };

  const handleEndForAll = async () => {
    await signalingRef.current.endMeeting();
  };

  const handleSendChat = async (content: string) => {
    const res = await signalingRef.current.sendChatMessage(content);
    return res.ok;
  };

  const handleToggleLock = async () => {
    if (!meeting) return;
    const data = await meetingApi.setLock(meeting.code, !meeting.isLocked);
    setMeeting(data.meeting);
  };

  const handleCopyInvite = async () => {
    await navigator.clipboard.writeText(getMeetingShareLink(code));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const isHost = Boolean(user && meeting && user.id === meeting.hostId);
  const selfActorId = user?.id || guestSession?.guestId || '';

  const presenter = useMemo(
    () => participants.find((p) => p.isScreenSharing) || null,
    [participants]
  );

  // Loading / Error / Ended Views
  if (phase === 'loading') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-[#090D14]">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-2 border-orange-500 border-t-transparent rounded-full animate-spin" />
          <p className="text-sm text-slate-500 dark:text-slate-400">Preparing Spark studio...</p>
        </div>
      </div>
    );
  }

  if (phase === 'error' || phase === 'ended') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-[#090D14] px-4">
        <div className="max-w-md w-full rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111824] p-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-orange-500/10 text-orange-500 flex items-center justify-center mx-auto">
            {phase === 'ended' ? <Flame className="w-6 h-6" /> : <AlertCircle className="w-6 h-6" />}
          </div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">
            {phase === 'ended' ? 'Call Ended' : 'Unable to Join Room'}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            {phase === 'ended' ? endedNotice : errorMessage}
          </p>
          <div className="pt-2 flex justify-center gap-3">
            <Link
              to={user ? '/dashboard' : '/'}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-sm font-semibold"
            >
              <ArrowLeft className="w-4 h-4" />
              {user ? 'Back to Dashboard' : 'Back to Home'}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // Pre-Join Lobby
  if (phase === 'lobby') {
    const canEnter = Boolean(user || guestSession);

    return (
      <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-[#090D14]">
        <header className="px-4 sm:px-8 h-16 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
          <Link to={user ? '/dashboard' : '/'} className="inline-flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-slate-200">
            <Flame className="w-5 h-5 text-orange-500" />
            Spark
          </Link>
          <ThemeToggleButton />
        </header>

        <main className="flex-1 max-w-5xl w-full mx-auto px-4 py-10 grid lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-4">
            <div className="aspect-video rounded-3xl overflow-hidden bg-slate-900 border border-slate-800 relative">
              <VideoTile
                displayName={user?.name || guestSession?.displayName || guestNameInput || 'Preview'}
                stream={previewStream}
                isLocal
                isAudioMuted={isAudioMuted}
                isVideoOff={isVideoOff}
                isScreenSharing={false}
                isActiveSpeaker={false}
              />
            </div>

            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={handleToggleAudio}
                className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl text-sm font-medium cursor-pointer ${
                  isAudioMuted
                    ? 'bg-rose-600 text-white'
                    : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100'
                }`}
              >
                {isAudioMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                {isAudioMuted ? 'Mic Muted' : 'Mic On'}
              </button>

              <button
                type="button"
                onClick={() => void handleToggleVideo()}
                className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl text-sm font-medium cursor-pointer ${
                  isVideoOff
                    ? 'bg-rose-600 text-white'
                    : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100'
                }`}
              >
                {isVideoOff ? <VideoOff className="w-4 h-4" /> : <Video className="w-4 h-4" />}
                {isVideoOff ? 'Camera Off' : 'Camera On'}
              </button>

              <button
                type="button"
                onClick={() => void initLobbyMedia()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Retry Devices
              </button>
            </div>

            {mediaNotice && (
              <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 text-xs text-amber-800 dark:text-amber-200 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{mediaNotice}</span>
              </div>
            )}
          </div>

          <div className="lg:col-span-5 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111824] p-7 space-y-5">
            <div>
              <span className="font-mono text-xs px-2.5 py-1 rounded-lg bg-orange-500/10 text-orange-600 dark:text-orange-400 font-semibold">
                {meeting?.code || code}
              </span>
              <h1 className="mt-3 text-2xl font-bold text-slate-900 dark:text-white">
                {meeting?.title || 'Spark Meeting'}
              </h1>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                {meeting?.activeParticipants
                  ? `${meeting.activeParticipants} participant(s) currently in room`
                  : 'Ready when you are'}
              </p>
            </div>

            {!canEnter ? (
              <form onSubmit={handleGuestLobbySubmit} className="space-y-3">
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Joining as a guest? Enter your display name
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={80}
                  value={guestNameInput}
                  onChange={(e) => setGuestNameInput(e.target.value)}
                  placeholder="Your name"
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-orange-500"
                />
                {errorMessage && <p className="text-xs text-rose-500">{errorMessage}</p>}
                <button
                  type="submit"
                  disabled={guestJoining}
                  className="w-full py-3 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-sm font-semibold cursor-pointer"
                >
                  {guestJoining ? 'Preparing guest pass...' : 'Continue as Guest'}
                </button>
                <p className="text-center text-xs text-slate-500">
                  Or{' '}
                  <Link to="/login" state={{ from: `/meet/${code}` }} className="text-orange-600 font-semibold hover:underline">
                    sign in
                  </Link>{' '}
                  with your account
                </p>
              </form>
            ) : (
              <div className="space-y-3">
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300">
                  Joining as <strong className="text-slate-900 dark:text-white">{user?.name || guestSession?.displayName}</strong>
                </div>
                <button
                  type="button"
                  disabled={joiningRoom}
                  onClick={() => void enterActiveCall()}
                  className="w-full py-3.5 rounded-2xl bg-orange-600 hover:bg-orange-500 disabled:opacity-60 text-white font-semibold text-sm shadow-lg shadow-orange-600/25 transition-colors cursor-pointer"
                >
                  {joiningRoom ? 'Connecting to room...' : 'Join Meeting Now'}
                </button>
              </div>
            )}
          </div>
        </main>
      </div>
    );
  }

  // Active Meeting Stage
  const selfSocketId = selfParticipant?.socketId || '';
  const orderedParticipants = [
    ...participants.filter((p) => p.socketId === selfSocketId),
    ...participants.filter((p) => p.socketId !== selfSocketId)
  ];

  const renderTile = (p: Participant, compact = false) => {
    const isSelf = p.socketId === selfSocketId;
    const stream = isSelf ? previewStream : remoteStreams[p.socketId] || null;
    const speakerKey = isSelf ? 'local' : p.socketId;

    return (
      <VideoTile
        key={p.socketId}
        displayName={p.displayName}
        stream={stream}
        isLocal={isSelf}
        isAudioMuted={isSelf ? isAudioMuted : p.isAudioMuted}
        isVideoOff={isSelf ? isVideoOff : p.isVideoOff}
        isScreenSharing={isSelf ? isScreenSharing : p.isScreenSharing}
        isActiveSpeaker={activeSpeakers.has(speakerKey)}
        role={p.role}
        connectionHealth={isSelf ? undefined : peerHealth[p.socketId]}
        compact={compact}
      />
    );
  };

  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden bg-slate-100 dark:bg-[#070A10]">
      {/* Top Meeting Header */}
      <header className="h-14 px-4 flex items-center justify-between border-b border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-[#0D121B]/90 backdrop-blur-xl shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-orange-500 to-amber-500 flex items-center justify-center shrink-0">
            <Flame className="w-4 h-4 text-white" />
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                {meeting?.title || 'Spark Meeting'}
              </h1>
              {meeting?.isLocked && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-400 text-[10px] font-semibold">
                  <Lock className="w-3 h-3" />
                  Locked
                </span>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={() => void handleCopyInvite()}
            className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 font-mono text-xs text-slate-700 dark:text-slate-300 cursor-pointer"
          >
            {code}
            {copied ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
          </button>
        </div>

        <div className="flex items-center gap-2.5">
          {!socketConnected && (
            <span className="px-2.5 py-1 rounded-lg bg-rose-500/15 text-rose-500 text-xs font-semibold">
              Reconnecting signaling...
            </span>
          )}
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-300">
            <Users className="w-3.5 h-3.5 text-orange-500" />
            {participants.length}
          </span>
          <ThemeToggleButton />
        </div>
      </header>

      {/* Main Stage + Sidebars */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        <div className="flex-1 min-w-0 p-3 sm:p-4 overflow-y-auto flex flex-col">
          {presenter ? (
            <div className="flex-1 min-h-0 flex flex-col lg:flex-row gap-3">
              <div className="flex-1 min-h-[260px]">{renderTile(presenter)}</div>
              <div className="lg:w-64 flex lg:flex-col gap-3 overflow-x-auto lg:overflow-y-auto shrink-0">
                {orderedParticipants
                  .filter((p) => p.socketId !== presenter.socketId)
                  .map((p) => (
                    <div key={p.socketId} className="w-48 lg:w-full h-36 shrink-0">
                      {renderTile(p, true)}
                    </div>
                  ))}
              </div>
            </div>
          ) : (
            <div className={`flex-1 min-h-0 grid gap-3 auto-rows-fr ${getGridClass(orderedParticipants.length)}`}>
              {orderedParticipants.map((p) => renderTile(p))}
            </div>
          )}
        </div>

        {chatOpen && (
          <ChatPanel
            messages={chatMessages}
            selfActorId={selfActorId}
            onSend={handleSendChat}
            onClose={() => setChatOpen(false)}
          />
        )}

        {participantsOpen && !chatOpen && (
          <ParticipantsPanel
            participants={orderedParticipants}
            selfSocketId={selfSocketId}
            isHost={isHost}
            isLocked={Boolean(meeting?.isLocked)}
            onToggleLock={() => void handleToggleLock()}
            onClose={() => setParticipantsOpen(false)}
          />
        )}
      </div>

      <MeetingControls
        isAudioMuted={isAudioMuted}
        isVideoOff={isVideoOff}
        isScreenSharing={isScreenSharing}
        chatOpen={chatOpen}
        participantsOpen={participantsOpen}
        unreadCount={unreadCount}
        participantCount={participants.length}
        copied={copied}
        isHost={isHost}
        onToggleAudio={handleToggleAudio}
        onToggleVideo={() => void handleToggleVideo()}
        onToggleScreenShare={() => void handleToggleScreenShare()}
        onToggleChat={() => {
          setParticipantsOpen(false);
          setChatOpen((o) => !o);
        }}
        onToggleParticipants={() => {
          setChatOpen(false);
          setParticipantsOpen((o) => !o);
        }}
        onCopyInvite={() => void handleCopyInvite()}
        onLeave={() => void handleLeaveCall()}
        onEndForAll={() => void handleEndForAll()}
      />
    </div>
  );
}
