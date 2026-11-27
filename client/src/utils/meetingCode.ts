const CODE_PATTERN = /^[a-z0-9]{3}-[a-z0-9]{4}-[a-z0-9]{3}$/;

export function normalizeMeetingCode(input: string): string {
  let candidate = input.trim();
  if (candidate.includes('/')) {
    try {
      const url = new URL(candidate.startsWith('http') ? candidate : `https://${candidate}`);
      const parts = url.pathname.split('/').filter(Boolean);
      candidate = parts[parts.length - 1] || '';
    } catch {
      const parts = candidate.split('/').filter(Boolean);
      candidate = parts[parts.length - 1] || '';
    }
  }

  const clean = candidate.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (clean.length === 10) {
    return `${clean.slice(0, 3)}-${clean.slice(3, 7)}-${clean.slice(7, 10)}`;
  }

  return candidate.toLowerCase();
}

export function isValidMeetingCode(input: string): boolean {
  return CODE_PATTERN.test(normalizeMeetingCode(input));
}

export function getMeetingShareLink(code: string): string {
  return `${window.location.origin}/meet/${normalizeMeetingCode(code)}`;
}

export function formatDuration(seconds: number): string {
  if (!seconds || seconds < 1) return '< 1m';
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  if (hrs > 0) return `${hrs}h ${mins}m`;
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
}
