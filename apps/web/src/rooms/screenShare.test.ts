import { afterEach, describe, expect, it } from 'vitest';
import { canShareScreen } from './screenShare';

function setMediaDevices(value: object | undefined): void {
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value });
}

afterEach(() => {
  setMediaDevices(undefined);
});

describe('canShareScreen', () => {
  it('não há como apresentar sem mediaDevices', () => {
    setMediaDevices(undefined);
    expect(canShareScreen()).toBe(false);
  });

  it('não há como apresentar no navegador de celular, que não tem getDisplayMedia', () => {
    setMediaDevices({ getUserMedia: () => undefined });
    expect(canShareScreen()).toBe(false);
  });

  it('apresenta onde o navegador sabe capturar a tela', () => {
    setMediaDevices({ getUserMedia: () => undefined, getDisplayMedia: () => undefined });
    expect(canShareScreen()).toBe(true);
  });
});
