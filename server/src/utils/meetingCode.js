import crypto from 'crypto';

const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';
const CODE_PATTERN = /^[a-z0-9]{3}-[a-z0-9]{4}-[a-z0-9]{3}$/;

function randomSegment(length) {
  const bytes = crypto.randomBytes(length);
  let out = '';
  for (let i = 0; i < length; i += 1) {
    out += ALPHABET[bytes[i] % ALPHABET.length];
  }
  return out;
}

export function generateMeetingCode() {
  return `${randomSegment(3)}-${randomSegment(4)}-${randomSegment(3)}`;
}

/**
 * Normalizes a raw meeting code or shareable URL into xxx-xxxx-xxx format.
 */
export function normalizeMeetingCode(input) {
  if (typeof input !== 'string') return '';
  let candidate = input.trim();

  // Extract last path segment if user pasted a full meeting link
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

export function isValidMeetingCode(code) {
  return CODE_PATTERN.test(normalizeMeetingCode(code));
}
