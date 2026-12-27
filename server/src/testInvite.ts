import assert from 'node:assert/strict';
import type { NetworkInterfaceInfoIPv4 } from 'node:os';
import { inviteHost } from './invite';

const ipv4 = (address: string, internal = false): NetworkInterfaceInfoIPv4 => ({
    family: 'IPv4', address, internal, netmask: '255.255.255.0', cidr: address + '/24', mac: '00:00:00:00:00:00'
});
const local = { hostname: 'localhost', socket: { remoteAddress: '::ffff:127.0.0.1' } };
const adapters = () => ({
    lo0: [ipv4('127.0.0.1', true)],
    en0: [ipv4('169.254.2.3')],
    en1: [ipv4('10.31.0.31')],
    utun2: [ipv4('10.0.0.1')],
    docker0: [ipv4('172.17.0.1')],
    bridge0: [ipv4('192.168.20.8')]
});

assert.equal(inviteHost(local, adapters), '10.31.0.31');
assert.equal(inviteHost({ hostname: '[::1]', socket: { remoteAddress: '::1' } }, adapters), '10.31.0.31');
assert.equal(inviteHost({ ...local, hostname: '127.0.0.1' }, adapters), '10.31.0.31');
assert.equal(inviteHost(local, () => ({ ...adapters(), en0: [ipv4('10.31.0.32')] })), undefined);
assert.equal(inviteHost(local, () => ({})), undefined);
for (const address of ['172.15.0.1', '172.32.0.1', '100.64.1.2', '198.51.100.3', '192.168.123.999']) {
    assert.equal(inviteHost(local, () => ({ eth0: [ipv4(address)] })), undefined);
}
for (const name of ['enp0s3', 'wlp1s0', 'Wi-Fi', 'Ethernet 2']) {
    assert.equal(inviteHost(local, () => ({ [name]: [ipv4('172.31.0.4')] })), '172.31.0.4');
}
const noDiscovery = () => assert.fail('Non-local visitors must not trigger interface lookup');
assert.equal(inviteHost({ ...local, hostname: 'forest.example' }, noDiscovery), undefined);
assert.equal(inviteHost({ ...local, socket: { remoteAddress: '::ffff:10.31.0.9' } }, noDiscovery), undefined);
assert.equal(inviteHost({ ...local, socket: { remoteAddress: undefined } }, noDiscovery), undefined);
console.log('Checked local invite discovery, ambiguous networks and room-code fallback.');
