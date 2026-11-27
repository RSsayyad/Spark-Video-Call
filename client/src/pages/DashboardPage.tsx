import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Calendar,
  Check,
  Clock,
  Copy,
  ExternalLink,
  History,
  Link2,
  Plus,
  RefreshCw,
  User as UserIcon,
  Video
} from 'lucide-react';
import { Navbar } from '../components/Navbar';
import { useAuth } from '../context/AuthContext';
import { ApiError, meetingApi } from '../services/api';
import type { Meeting, MeetingHistoryItem } from '../types';
import { formatDuration, getMeetingShareLink, isValidMeetingCode, normalizeMeetingCode } from '../utils/meetingCode';

export function DashboardPage() {
  const { user, updateProfile } = useAuth();
  const navigate = useNavigate();

  const [meetingTitle, setMeetingTitle] = useState('');
  const [creating, setCreating] = useState(false);
  const [createdMeeting, setCreatedMeeting] = useState<Meeting | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const [joinInput, setJoinInput] = useState('');
  const [joinError, setJoinError] = useState('');
  const [joining, setJoining] = useState(false);

  const [history, setHistory] = useState<MeetingHistoryItem[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyError, setHistoryError] = useState('');

  const [profileName, setProfileName] = useState(user?.name || '');
  const [profileSaved, setProfileSaved] = useState(false);
  const [profileSaving, setProfileSaving] = useState(false);

  const loadHistory = useCallback(async () => {
    setHistoryLoading(true);
    setHistoryError('');
    try {
      const data = await meetingApi.history();
      setHistory(data.history);
    } catch (err) {
      setHistoryError(err instanceof ApiError ? err.message : 'Unable to load meeting history');
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  const copyText = async (text: string, key: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const handleCreateMeeting = async (e: FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      const data = await meetingApi.create({
        title: meetingTitle.trim() || undefined
      });
      setCreatedMeeting(data.meeting);
      setMeetingTitle('');
      void loadHistory();
    } catch (err) {
      setJoinError(err instanceof ApiError ? err.message : 'Failed to create meeting');
    } finally {
      setCreating(false);
    }
  };

  const handleJoinMeeting = async (e: FormEvent) => {
    e.preventDefault();
    setJoinError('');
    const normalized = normalizeMeetingCode(joinInput);
    if (!isValidMeetingCode(normalized)) {
      setJoinError('Enter a valid meeting code (xxx-xxxx-xxx) or shareable link.');
      return;
    }

    setJoining(true);
    try {
      const data = await meetingApi.getByCode(normalized);
      if (data.meeting.status === 'ended') {
        setJoinError('This meeting has ended. If you are the host, reopen it from history.');
        return;
      }
      navigate(`/meet/${data.meeting.code}`);
    } catch (err) {
      setJoinError(err instanceof ApiError ? err.message : 'Meeting could not be found.');
    } finally {
      setJoining(false);
    }
  };

  const handleReopenOrJoin = async (item: MeetingHistoryItem) => {
    try {
      if (item.status === 'ended' && item.role === 'host') {
        await meetingApi.reopen(item.meetingCode);
      }
      navigate(`/meet/${item.meetingCode}`);
    } catch (err) {
      setHistoryError(err instanceof ApiError ? err.message : 'Failed to open meeting');
    }
  };

  const handleProfileSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!profileName.trim() || profileName.trim().length < 2) return;
    setProfileSaving(true);
    setProfileSaved(false);
    try {
      await updateProfile(profileName.trim());
      setProfileSaved(true);
      setTimeout(() => setProfileSaved(false), 2500);
    } finally {
      setProfileSaving(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-[#090D14]">
      <Navbar />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        {/* Welcome Banner */}
        <section className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111824] p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-orange-600 dark:text-orange-400">
              Studio Workspace
            </p>
            <h1 className="mt-1 text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
              Welcome back, {user?.name}
            </h1>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
              Launch an instant room, join via code, or pick up where you left off.
            </p>
          </div>
          <button
            type="button"
            disabled={creating}
            onClick={() =>
              void (async () => {
                setCreating(true);
                try {
                  const data = await meetingApi.create({});
                  navigate(`/meet/${data.meeting.code}`);
                } finally {
                  setCreating(false);
                }
              })()
            }
            className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-orange-600 hover:bg-orange-500 disabled:opacity-60 text-white font-semibold text-sm shadow-lg shadow-orange-600/25 transition-colors cursor-pointer shrink-0"
          >
            <Video className="w-4 h-4" />
            Start Instant Call
          </button>
        </section>

        {/* Action Cards */}
        <div className="grid lg:grid-cols-12 gap-6">
          {/* Create Meeting */}
          <section className="lg:col-span-6 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111824] p-6 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-orange-500/10 text-orange-600 dark:text-orange-400 flex items-center justify-center">
                <Plus className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Create New Meeting</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">Generate a unique code and shareable link</p>
              </div>
            </div>

            <form onSubmit={handleCreateMeeting} className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                value={meetingTitle}
                onChange={(e) => setMeetingTitle(e.target.value)}
                placeholder="Optional title (e.g. Weekly Sync)"
                maxLength={120}
                className="flex-1 px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
              <button
                type="submit"
                disabled={creating}
                className="px-5 py-2.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-sm font-semibold hover:opacity-90 disabled:opacity-60 transition-opacity cursor-pointer"
              >
                {creating ? 'Creating...' : 'Create Link'}
              </button>
            </form>

            {createdMeeting && (
              <div className="p-4 rounded-2xl bg-orange-50 dark:bg-orange-950/20 border border-orange-200 dark:border-orange-900/50 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-orange-700 dark:text-orange-300">
                      {createdMeeting.title}
                    </p>
                    <p className="font-mono text-base font-bold text-slate-900 dark:text-white">
                      {createdMeeting.code}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate(`/meet/${createdMeeting.code}`)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold cursor-pointer"
                  >
                    Join Now
                    <ExternalLink className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    readOnly
                    value={getMeetingShareLink(createdMeeting.code)}
                    className="flex-1 px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-orange-200 dark:border-slate-700 font-mono text-xs text-slate-600 dark:text-slate-300"
                  />
                  <button
                    type="button"
                    onClick={() => copyText(getMeetingShareLink(createdMeeting.code), 'created-link')}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-orange-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    {copiedKey === 'created-link' ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedKey === 'created-link' ? 'Copied' : 'Copy Link'}
                  </button>
                </div>
              </div>
            )}
          </section>

          {/* Join Existing Meeting */}
          <section className="lg:col-span-6 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111824] p-6 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-sky-500/10 text-sky-600 dark:text-sky-400 flex items-center justify-center">
                <Link2 className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Join Existing Meeting</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">Enter a meeting code or paste a Spark invite URL</p>
              </div>
            </div>

            <form onSubmit={handleJoinMeeting} className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                required
                value={joinInput}
                onChange={(e) => {
                  setJoinInput(e.target.value);
                  if (joinError) setJoinError('');
                }}
                placeholder="abc-defg-hij or meeting URL"
                className="flex-1 px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 font-mono text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
              <button
                type="submit"
                disabled={joining}
                className="px-5 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-500 disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                {joining ? 'Checking...' : 'Join Room'}
              </button>
            </form>

            {joinError && <p className="text-xs text-rose-500">{joinError}</p>}
          </section>
        </div>

        {/* History + Profile */}
        <div className="grid lg:grid-cols-12 gap-6">
          <section className="lg:col-span-8 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111824] p-6">
            <div className="flex items-center justify-between mb-5">
              <div className="flex items-center gap-2.5">
                <History className="w-5 h-5 text-orange-500" />
                <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Recent Meeting History</h2>
              </div>
              <button
                type="button"
                onClick={() => void loadHistory()}
                className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                aria-label="Refresh history"
              >
                <RefreshCw className={`w-4 h-4 ${historyLoading ? 'animate-spin' : ''}`} />
              </button>
            </div>

            {historyError && <p className="text-sm text-rose-500 mb-4">{historyError}</p>}

            {historyLoading ? (
              <div className="py-10 flex justify-center">
                <div className="w-6 h-6 border-2 border-orange-500 border-t-transparent rounded-full animate-spin" />
              </div>
            ) : history.length === 0 ? (
              <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                No meetings yet. Create or join a room to see it listed here.
              </div>
            ) : (
              <div className="space-y-3">
                {history.map((item) => {
                  const joined = new Date(item.joinedAt);
                  const canReopen = item.status === 'active' || item.role === 'host';
                  return (
                    <div
                      key={item.id}
                      className="rounded-2xl border border-slate-200 dark:border-slate-800 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:border-slate-300 dark:hover:border-slate-700 transition-colors"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-semibold text-sm text-slate-900 dark:text-white">
                            {item.meetingTitle}
                          </span>
                          <span className="font-mono text-xs px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                            {item.meetingCode}
                          </span>
                          <span
                            className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                              item.status === 'active'
                                ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                                : 'bg-slate-200/70 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                            }`}
                          >
                            {item.status === 'active' ? 'Active' : 'Ended'}
                          </span>
                        </div>
                        <div className="flex items-center gap-4 text-xs text-slate-500 dark:text-slate-400 flex-wrap">
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="w-3.5 h-3.5" />
                            {joined.toLocaleDateString()} · {joined.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5" />
                            {formatDuration(item.durationSeconds)}
                          </span>
                          <span className="capitalize">{item.role}</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => copyText(getMeetingShareLink(item.meetingCode), item.id)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          {copiedKey === item.id ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                          {copiedKey === item.id ? 'Copied' : 'Copy Link'}
                        </button>
                        {canReopen && (
                          <button
                            type="button"
                            onClick={() => void handleReopenOrJoin(item)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold cursor-pointer"
                          >
                            {item.status === 'ended' ? 'Reopen' : 'Join'}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* User Profile */}
          <section className="lg:col-span-4 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111824] p-6 h-fit">
            <div className="flex items-center gap-3 mb-5">
              <div
                className="w-11 h-11 rounded-2xl text-white font-bold flex items-center justify-center text-lg"
                style={{ backgroundColor: user?.avatarColor || '#FF5A1F' }}
              >
                {user?.name?.charAt(0).toUpperCase()}
              </div>
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <UserIcon className="w-4 h-4 text-orange-500" />
                  Profile
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">{user?.email}</p>
              </div>
            </div>

            <form onSubmit={handleProfileSubmit} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Display name in meetings
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={80}
                  value={profileName}
                  onChange={(e) => setProfileName(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-orange-500"
                />
              </div>

              <button
                type="submit"
                disabled={profileSaving}
                className="w-full py-2.5 rounded-xl bg-slate-900 dark:bg-slate-800 hover:opacity-90 text-white text-xs font-semibold cursor-pointer"
              >
                {profileSaving ? 'Saving...' : profileSaved ? 'Profile Updated' : 'Save Profile'}
              </button>
            </form>
          </section>
        </div>
      </main>
    </div>
  );
}
