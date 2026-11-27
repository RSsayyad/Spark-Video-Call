export interface User {
  id: string;
  name: string;
  email: string;
  avatarColor: string;
  createdAt: string;
}

export interface Meeting {
  id: string;
  code: string;
  title: string;
  hostId: string;
  host?: {
    id: string;
    name?: string;
    avatarColor?: string;
  };
  status: 'active' | 'ended';
  isLocked: boolean;
  startedAt: string;
  endedAt: string | null;
  activeParticipants?: number;
}

export interface Participant {
  id: string;
  socketId: string;
  userId: string | null;
  guestId: string | null;
  displayName: string;
  role: 'host' | 'participant' | 'guest';
  isAudioMuted: boolean;
  isVideoOff: boolean;
  isScreenSharing: boolean;
  joinedAt: string;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  isGuest: boolean;
  content: string;
  createdAt: string;
}

export interface MeetingHistoryItem {
  id: string;
  meetingCode: string;
  meetingTitle: string;
  role: 'host' | 'participant';
  status: 'active' | 'ended';
  joinedAt: string;
  leftAt: string | null;
  durationSeconds: number;
}

export interface ApiErrorPayload {
  error?: {
    code?: string;
    message?: string;
    details?: Array<{ field: string; message: string }>;
  };
}
