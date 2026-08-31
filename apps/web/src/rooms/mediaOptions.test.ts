import { afterEach, describe, expect, it } from 'vitest';
import { buildRoomOptions, screenShareResolution } from './mediaOptions';

const withDevices = { videoDeviceId: 'cam1', audioDeviceId: 'mic1' };
const withoutDevices = { videoDeviceId: null, audioDeviceId: null };

describe('buildRoomOptions', () => {
  it('captura em 720p', () => {
    const o = buildRoomOptions(withDevices);
    expect(o.videoCaptureDefaults?.resolution?.width).toBe(1280);
    expect(o.videoCaptureDefaults?.resolution?.height).toBe(720);
  });

  it('publica vídeo com folga de banda', () => {
    const encoding = buildRoomOptions(withDevices).publishDefaults?.videoEncoding;
    expect(encoding?.maxBitrate ?? 0).toBeGreaterThanOrEqual(1_500_000);
    expect(encoding?.maxFramerate ?? 0).toBeGreaterThanOrEqual(24);
  });

  it('publica camadas menores para quem está com internet ruim', () => {
    const layers = buildRoomOptions(withDevices).publishDefaults?.videoSimulcastLayers ?? [];
    expect(layers.length).toBeGreaterThanOrEqual(2);

    const bitrates = layers.map((c) => c.encoding.maxBitrate);
    expect([...bitrates].sort((a, b) => a - b)).toEqual(bitrates);
    expect(bitrates[0]).toBeLessThan(500_000);
  });

  it('liga adaptiveStream e dynacast', () => {
    const o = buildRoomOptions(withDevices);
    expect(o.adaptiveStream).toBeTruthy();
    expect(o.dynacast).toBe(true);
  });

  it('pede a camada pelos pixels reais da tela de quem assiste', () => {
    // Com o padrão do SDK, uma tela retina recebe metade dos pixels que tem.
    expect(buildRoomOptions(withDevices).adaptiveStream).toEqual({ pixelDensity: 'screen' });
  });

  it('dá banda à apresentação para o texto continuar legível ao rolar', () => {
    const screen = buildRoomOptions(withDevices).publishDefaults?.screenShareEncoding;
    expect(screen?.maxBitrate ?? 0).toBeGreaterThanOrEqual(5_000_000);
    expect(screen?.maxFramerate).toBe(15);
  });

  it('prioriza a apresentação sobre a câmera na subida', () => {
    const p = buildRoomOptions(withDevices).publishDefaults;
    expect(p?.screenShareEncoding?.priority).toBe('high');
  });

  it('desce a apresentação por 720p antes de chegar a 360p', () => {
    const layers = buildRoomOptions(withDevices).publishDefaults?.screenShareSimulcastLayers ?? [];
    expect(layers.map((l) => l.height)).toEqual([360, 720]);
  });

  it('protege o áudio em rede com perda', () => {
    const p = buildRoomOptions(withDevices).publishDefaults;
    expect(p?.dtx).toBe(true);
    expect(p?.red).toBe(true);
  });

  it('passa os dispositivos escolhidos', () => {
    const o = buildRoomOptions(withDevices);
    expect(o.videoCaptureDefaults?.deviceId).toBe('cam1');
    expect(o.audioCaptureDefaults?.deviceId).toBe('mic1');
  });

  it('omite o dispositivo quando entrou sem permissão', () => {
    const o = buildRoomOptions(withoutDevices);
    expect(o.videoCaptureDefaults?.deviceId).toBeUndefined();
    expect(o.audioCaptureDefaults?.deviceId).toBeUndefined();
  });
});

describe('screenShareResolution', () => {
  const original = {
    width: window.screen.width,
    height: window.screen.height,
    density: window.devicePixelRatio,
  };

  function pretendScreen(width: number, height: number, density: number): void {
    Object.defineProperty(window.screen, 'width', { value: width, configurable: true });
    Object.defineProperty(window.screen, 'height', { value: height, configurable: true });
    Object.defineProperty(window, 'devicePixelRatio', { value: density, configurable: true });
  }

  afterEach(() => {
    pretendScreen(original.width, original.height, original.density);
  });

  it('captura na resolução nativa em vez de reduzir para 1080p', () => {
    pretendScreen(2560, 1440, 1);
    const r = screenShareResolution();
    expect(r.width).toBe(2560);
    expect(r.height).toBe(1440);
  });

  it('conta os pixels reais de uma tela retina', () => {
    pretendScreen(1280, 800, 2);
    const r = screenShareResolution();
    expect(r.width).toBe(2560);
    expect(r.height).toBe(1600);
  });

  it('não passa do teto de captura, preservando a proporção', () => {
    pretendScreen(3840, 2160, 1);
    const r = screenShareResolution();
    expect(r.width).toBe(2560);
    expect(r.height).toBe(1440);
  });

  it('deixa a captura sem limite quando o navegador não sabe o tamanho da tela', () => {
    pretendScreen(0, 0, 1);
    const r = screenShareResolution();
    expect(r.width).toBe(0);
    expect(r.height).toBe(0);
  });
});
