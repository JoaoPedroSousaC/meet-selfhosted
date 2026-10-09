import { isIPv4, isIPv6 } from 'node:net';

/**
 * A rede de um IP, sem o próprio IP: IPv4 até o /24, IPv6 até o /48.
 *
 * É o que basta para ver alguém trocar de rede (Wi-Fi de casa → 4G → Wi-Fi do
 * escritório) sem guardar o endereço de ninguém — os eventos são permanentes.
 * O nome da rede Wi-Fi não existe aqui: nenhum navegador o expõe.
 */
export function maskIp(ip: string | undefined): string | null {
  if (!ip) return null;
  const v4 = ip.startsWith('::ffff:') ? ip.slice('::ffff:'.length) : ip;
  if (isIPv4(v4)) return `${v4.split('.').slice(0, 3).join('.')}.x`;
  if (!isIPv6(ip)) return null;

  const [head = '', tail] = ip.toLowerCase().split('::');
  const left = head === '' ? [] : head.split(':');
  const right = tail === undefined || tail === '' ? [] : tail.split(':');
  const groups =
    tail === undefined ? left : [...left, ...Array<string>(8 - left.length - right.length).fill('0'), ...right];
  const prefix = groups.slice(0, 3).map((group) => parseInt(group, 16).toString(16));
  return `${prefix.join(':')}::/48`;
}
