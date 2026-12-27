import { apiRequest } from '../services/api';

export async function inviteOrigin(signal: AbortSignal): Promise<string | null> {
  const origin = new URL(location.origin);
  const local = ['localhost', 'localhost.', '[::1]', '[::]', '0.0.0.0'].includes(origin.hostname)
    || /^127\.\d+\.\d+\.\d+$/.test(origin.hostname);
  if (!local) return origin.origin;

  const { host } = await apiRequest<{ host: string | null }>('/api/invite', { signal, cache: 'no-store' });
  if (!host || !/^(?:10\.\d+|192\.168|172\.(?:1[6-9]|2\d|3[01]))\.\d+\.\d+$/.test(host)) return null;
  origin.hostname = host;
  return origin.hostname === host ? origin.origin : null;
}
