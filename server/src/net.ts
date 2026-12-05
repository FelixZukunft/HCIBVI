import os from 'node:os';

export interface LanAddress {
  name: string;
  address: string;
}

/**
 * LAN IPv4 addresses, best candidate for the phones first:
 * iPhone hotspot (172.20.10.x) → Wi-Fi (en0) → other private ranges → anything else.
 */
export function lanAddresses(): LanAddress[] {
  const out: LanAddress[] = [];
  for (const [name, infos] of Object.entries(os.networkInterfaces())) {
    for (const i of infos ?? []) {
      if (i.family !== 'IPv4' || i.internal) continue;
      if (i.address.startsWith('169.254.')) continue; // link-local
      out.push({ name, address: i.address });
    }
  }
  const score = (a: LanAddress) => {
    // VPN tunnels / VMs are unreachable for the phones: always last.
    if (/^(utun|ipsec|ppp|bridge|vmnet|vbox|docker|llw|awdl|anpi)/.test(a.name)) return 9;
    if (a.address.startsWith('172.20.10.')) return 0;
    if (a.name === 'en0') return 1;
    if (/^(192\.168\.|10\.)/.test(a.address)) return 2;
    if (/^172\.(1[6-9]|2\d|3[01])\./.test(a.address)) return 3;
    return 5;
  };
  return out.sort((a, b) => score(a) - score(b));
}
