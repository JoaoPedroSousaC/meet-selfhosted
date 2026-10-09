import { maskIp } from './public-network';

describe('maskIp', () => {
  it('IPv4 vira a rede /24: o último número sai', () => {
    expect(maskIp('187.45.1.203')).toBe('187.45.1.x');
  });

  it('IPv4 embrulhado em IPv6 é tratado como IPv4', () => {
    // É assim que o Node entrega o endereço num socket de pilha dupla.
    expect(maskIp('::ffff:187.45.1.203')).toBe('187.45.1.x');
  });

  it('IPv6 vira o prefixo /48', () => {
    expect(maskIp('2804:14c:5b81:8a2e:1d3:4f:aa:9')).toBe('2804:14c:5b81::/48');
  });

  it('IPv6 abreviado também', () => {
    expect(maskIp('2804:14c::1')).toBe('2804:14c:0::/48');
  });

  it('o que não é IP não vira rede', () => {
    expect(maskIp(undefined)).toBeNull();
    expect(maskIp('')).toBeNull();
    expect(maskIp('não-é-ip')).toBeNull();
  });
});
