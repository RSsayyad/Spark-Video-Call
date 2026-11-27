import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Flame,
  Lock,
  MessageSquare,
  MonitorUp,
  ShieldCheck,
  Sparkles,
  Users,
  Video
} from 'lucide-react';
import { Navbar } from '../components/Navbar';
import { useAuth } from '../context/AuthContext';
import { isValidMeetingCode, normalizeMeetingCode } from '../utils/meetingCode';

const FEATURES = [
  {
    icon: Video,
    title: 'Low-Latency WebRTC Video',
    description: 'Direct peer-to-peer HD video and crystal-clear audio with automatic ICE recovery.'
  },
  {
    icon: MonitorUp,
    title: 'Instant Screen Sharing',
    description: 'Share any screen, window, or browser tab and seamlessly restore your camera afterward.'
  },
  {
    icon: MessageSquare,
    title: 'Real-Time Room Chat',
    description: 'Share links, notes, and timestamps live alongside your call with unread indicators.'
  },
  {
    icon: ShieldCheck,
    title: 'Protected Rooms & Guest Pass',
    description: 'Host controls to lock or end meetings, plus frictionless guest entry with a meeting code.'
  }
];

const STEPS = [
  {
    step: '01',
    title: 'Create or Enter a Code',
    description: 'Spin up a unique room from your dashboard or paste any Spark meeting code or link.'
  },
  {
    step: '02',
    title: 'Check Your Studio Preview',
    description: 'Verify microphone, camera, and permissions in the pre-join lobby before going live.'
  },
  {
    step: '03',
    title: 'Collaborate Without Friction',
    description: 'Switch between adaptive video tiles, screen sharing, and live chat in real time.'
  }
];

export function LandingPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [quickCode, setQuickCode] = useState('');
  const [codeError, setCodeError] = useState('');

  const handleQuickJoin = (e: FormEvent) => {
    e.preventDefault();
    const normalized = normalizeMeetingCode(quickCode);
    if (!isValidMeetingCode(normalized)) {
      setCodeError('Enter a valid code like abc-defg-hij or paste a meeting link.');
      return;
    }
    setCodeError('');
    if (user) {
      navigate(`/meet/${normalized}`);
    } else {
      navigate(`/guest?code=${encodeURIComponent(normalized)}`);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-[#090D14]">
      <Navbar />

      <main className="flex-1">
        {/* Hero */}
        <section className="relative overflow-hidden border-b border-slate-200/70 dark:border-slate-800/70">
          <div className="absolute inset-0 pointer-events-none">
            <div className="absolute -top-24 left-1/2 -translate-x-1/2 w-[780px] h-[380px] rounded-full bg-gradient-to-tr from-orange-500/15 via-amber-400/10 to-sky-500/10 blur-3xl" />
          </div>

          <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-24 grid lg:grid-cols-12 gap-12 items-center">
            <div className="lg:col-span-6 space-y-6">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-orange-500/10 border border-orange-500/20 text-orange-600 dark:text-orange-400 text-xs font-semibold tracking-wide uppercase">
                <Sparkles className="w-3.5 h-3.5" />
                Real-Time WebRTC Video Calling
              </div>

              <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-slate-900 dark:text-white leading-[1.08]">
                Conversations that{' '}
                <span className="bg-gradient-to-r from-orange-500 to-amber-500 bg-clip-text text-transparent">
                  ignite clarity.
                </span>
              </h1>

              <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 max-w-xl leading-relaxed">
                Spark brings people together with fast peer-to-peer video, crisp audio, instant screen sharing, and live chat—whether you host from your account or join in seconds as a guest.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link
                  to={user ? '/dashboard' : '/register'}
                  className="inline-flex items-center gap-2 px-6 py-3.5 rounded-2xl bg-orange-600 hover:bg-orange-500 text-white font-semibold shadow-lg shadow-orange-600/25 transition-all"
                >
                  {user ? 'Open Dashboard' : 'Get Started Free'}
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <Link
                  to="/guest"
                  className="inline-flex items-center gap-2 px-6 py-3.5 rounded-2xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  Join as Guest
                </Link>
              </div>

              <form onSubmit={handleQuickJoin} className="pt-3 max-w-md">
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
                  Have a meeting code?
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={quickCode}
                    onChange={(e) => {
                      setQuickCode(e.target.value);
                      if (codeError) setCodeError('');
                    }}
                    placeholder="e.g. abc-defg-hij or paste link"
                    className="flex-1 px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-500"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-sm font-semibold hover:opacity-90 transition-opacity cursor-pointer"
                  >
                    Join
                  </button>
                </div>
                {codeError && <p className="mt-1.5 text-xs text-rose-500">{codeError}</p>}
              </form>
            </div>

            {/* Studio Stage Preview Card */}
            <div className="lg:col-span-6">
              <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111824] shadow-2xl shadow-slate-900/10 dark:shadow-black/50 p-4 sm:p-5">
                <div className="flex items-center justify-between pb-3 mb-4 border-b border-slate-200 dark:border-slate-800">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
                    <span className="font-mono text-xs text-slate-600 dark:text-slate-300">
                      spk-4920-m8q
                    </span>
                  </div>
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-xs font-medium text-slate-600 dark:text-slate-300">
                    <Users className="w-3.5 h-3.5 text-orange-500" />
                    3 in room
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="relative aspect-video rounded-2xl bg-gradient-to-br from-slate-800 to-slate-900 border-2 border-orange-500 p-3 flex flex-col justify-between overflow-hidden">
                    <div className="flex justify-between items-center">
                      <span className="px-2 py-0.5 rounded-md bg-orange-500/20 text-orange-300 text-[11px] font-semibold">
                        Speaking
                      </span>
                      <span className="w-2 h-2 rounded-full bg-emerald-400" />
                    </div>
                    <div className="self-center w-12 h-12 rounded-full bg-orange-500 text-white font-bold flex items-center justify-center text-lg">
                      M
                    </div>
                    <span className="text-xs font-medium text-white">Maya (Host)</span>
                  </div>

                  <div className="relative aspect-video rounded-2xl bg-gradient-to-br from-slate-800 to-slate-900 border border-slate-700 p-3 flex flex-col justify-between">
                    <div className="flex justify-end">
                      <span className="px-2 py-0.5 rounded-md bg-slate-700/80 text-slate-300 text-[11px]">
                        HD
                      </span>
                    </div>
                    <div className="self-center w-12 h-12 rounded-full bg-sky-500 text-white font-bold flex items-center justify-center text-lg">
                      D
                    </div>
                    <span className="text-xs font-medium text-white">Devon</span>
                  </div>

                  <div className="col-span-2 rounded-2xl bg-slate-100 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 p-3 flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <span className="w-8 h-8 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                        <Lock className="w-4 h-4" />
                      </span>
                      <div>
                        <p className="text-xs font-semibold text-slate-900 dark:text-white">
                          Encrypted Peer Media
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          WebRTC DTLS-SRTP + Socket.IO signaling
                        </p>
                      </div>
                    </div>
                    <span className="text-xs font-mono text-orange-600 dark:text-orange-400 font-semibold">
                      LIVE
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Features */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-20">
          <div className="max-w-2xl mb-12">
            <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
              Everything required for crisp team calls
            </h2>
            <p className="mt-2 text-slate-600 dark:text-slate-400">
              Purpose-built for direct, distraction-free video communication.
            </p>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {FEATURES.map((f) => {
              const Icon = f.icon;
              return (
                <div
                  key={f.title}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111824] p-6 hover:border-orange-500/40 transition-colors"
                >
                  <div className="w-10 h-10 rounded-xl bg-orange-500/10 text-orange-600 dark:text-orange-400 flex items-center justify-center mb-4">
                    <Icon className="w-5 h-5" />
                  </div>
                  <h3 className="text-base font-semibold text-slate-900 dark:text-white mb-2">
                    {f.title}
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                    {f.description}
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        {/* How it works */}
        <section className="border-t border-slate-200/70 dark:border-slate-800/70 bg-white dark:bg-[#0D121B]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-20">
            <div className="max-w-2xl mb-12">
              <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
                How Spark works
              </h2>
              <p className="mt-2 text-slate-600 dark:text-slate-400">
                From link to live call in three quick steps.
              </p>
            </div>

            <div className="grid md:grid-cols-3 gap-6">
              {STEPS.map((item) => (
                <div
                  key={item.step}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#111824] p-6"
                >
                  <span className="font-mono text-xs font-bold text-orange-600 dark:text-orange-400">
                    STEP {item.step}
                  </span>
                  <h3 className="mt-2 text-lg font-semibold text-slate-900 dark:text-white">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                    {item.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 dark:border-slate-800 py-8 bg-slate-50 dark:bg-[#090D14]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-sm text-slate-500 dark:text-slate-400">
          <div className="flex items-center gap-2">
            <Flame className="w-4 h-4 text-orange-500" />
            <span className="font-semibold text-slate-800 dark:text-slate-200">Spark Video Call</span>
          </div>
          <div className="flex items-center gap-5">
            <Link to="/guest" className="hover:text-slate-900 dark:hover:text-white transition-colors">
              Join as Guest
            </Link>
            <Link to="/login" className="hover:text-slate-900 dark:hover:text-white transition-colors">
              Login
            </Link>
            <Link to="/register" className="hover:text-slate-900 dark:hover:text-white transition-colors">
              Register
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
