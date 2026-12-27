import type { Request } from 'express';
import { isIPv4 } from 'node:net';
import { networkInterfaces } from 'node:os';

type InviteRequest = Pick<Request, 'hostname'> & { socket: Pick<Request['socket'], 'remoteAddress'> };

function loopback(address: string): boolean {
    const ip = address.replace(/^::ffff:/, '');
    return ip === '::1' || (isIPv4(ip) && ip.startsWith('127.'));
}

function privateIPv4(address: string): boolean {
    return isIPv4(address) && /^(10|192\.168|172\.(1[6-9]|2\d|3[01]))\./.test(address);
}

// A forwarded hostname alone cannot establish that a visitor is on this machine.
// Ignore VPNs, bridges and virtual adapters. Several possible LANs mean the
// host should share a room code instead of guessing which network to use.
export function inviteHost(request: InviteRequest, interfaces = networkInterfaces): string | undefined {
    if (!loopback(request.socket.remoteAddress ?? '')) return;
    const hostname = request.hostname?.toLowerCase() ?? '';
    if (!['localhost', 'localhost.', '[::1]', '[::]', '0.0.0.0'].includes(hostname) && !loopback(hostname)) return;

    const addresses = new Set<string>();
    for (const [name, entries] of Object.entries(interfaces())) {
        if (!/^(?:en\d+|eth\d+|wlan\d+|(?:en|wl)[opsx][a-z0-9]+|(?:Ethernet|Wi-Fi)(?: \d+)?)$/i.test(name)) continue;
        for (const item of entries ?? []) {
            if (!item.internal && item.family === 'IPv4' && privateIPv4(item.address)) addresses.add(item.address);
        }
    }
    return addresses.size === 1 ? [...addresses][0] : undefined;
}
