import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, ArrowRight, UserCheck } from 'lucide-react';
import { Navbar } from '../components/Navbar';
import { ApiError, meetingApi } from '../services/api';
import { isValidMeetingCode, normalizeMeetingCode } from '../utils/meetingCode';

export function GuestJoinPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const [displayName, setDisplayName] = useState('');
  const [meetingInput, setMeetingInput] = useState(searchParams.get('code') || '');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');

    const normalized = normalizeMeetingCode(meetingInput);
    if (!isValidMeetingCode(normalized)) {
      setError('Please enter a valid meeting code (e.g. abc-defg-hij) or paste a meeting link.');
      return;
    }

    setSubmitting(true);
    try {
      const data = await meetingApi.joinAsGuest({
        displayName: displayName.trim(),
        meetingCode: normalized
      });
      sessionStorage.setItem(
        `spark_guest_${data.meeting.code}`,
        JSON.stringify(data.guest)
      );
      navigate(`/meet/${data.meeting.code}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to join meeting as guest.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-[#090D14]">
      <Navbar />
      <main className="flex-1 flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-md rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111824] p-7 sm:p-8 shadow-xl shadow-slate-900/5 dark:shadow-black/40">
          <div className="w-11 h-11 rounded-2xl bg-orange-500/10 text-orange-600 dark:text-orange-400 flex items-center justify-center mb-4">
            <UserCheck className="w-5 h-5" />
          </div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Join as Guest</h1>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
            Enter your name and meeting code to jump straight into a call without an account.
          </p>

          {error && (
            <div className="mt-5 p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 text-sm flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label htmlFor="displayName" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Your display name
              </label>
              <input
                id="displayName"
                type="text"
                required
                minLength={2}
                maxLength={80}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Jordan Taylor"
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
            </div>

            <div>
              <label htmlFor="meetingInput" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Meeting code or link
              </label>
              <input
                id="meetingInput"
                type="text"
                required
                value={meetingInput}
                onChange={(e) => setMeetingInput(e.target.value)}
                placeholder="abc-defg-hij or https://..."
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-orange-600 hover:bg-orange-500 disabled:opacity-60 text-white font-semibold text-sm shadow-md shadow-orange-600/20 transition-colors cursor-pointer"
            >
              {submitting ? 'Joining room...' : 'Continue to Meeting'}
              {!submitting && <ArrowRight className="w-4 h-4" />}
            </button>
          </form>

          <div className="mt-6 pt-5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-sm">
            <span className="text-slate-600 dark:text-slate-400">Want to host meetings?</span>
            <Link to="/register" className="font-semibold text-orange-600 dark:text-orange-400 hover:underline">
              Create account
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
