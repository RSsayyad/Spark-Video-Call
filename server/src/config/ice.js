import { env } from './env.js';
import { logger } from '../utils/logger.js';

const DEFAULT_STUN_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' }
];

/**
 * Returns STUN/TURN ICE server configuration for WebRTC peer connections.
 * Never exposes TURN credentials in client bundle; fetched only via authenticated/guest API.
 */
export function getIceServers() {
  if (env.iceServersJson) {
    try {
      const parsed = JSON.parse(env.iceServersJson);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    } catch (error) {
      logger.warn('Failed to parse ICE_SERVERS_JSON, falling back to defaults', { error: error.message });
    }
  }

  const servers = [...DEFAULT_STUN_SERVERS];

  if (env.turnUrl) {
    const turnEntry = { urls: env.turnUrl };
    if (env.turnUsername && env.turnCredential) {
      turnEntry.username = env.turnUsername;
      turnEntry.credential = env.turnCredential;
    }
    servers.push(turnEntry);
  }

  return servers;
}
