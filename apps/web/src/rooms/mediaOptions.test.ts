import { describe, expect, it } from 'vitest';
import { buildRoomOptions } from './mediaOptions';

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
    expect(o.adaptiveStream).toBe(true);
    expect(o.dynacast).toBe(true);
  });

  it('compartilha a tela em Full HD', () => {
    const screen = buildRoomOptions(withDevices).publishDefaults?.screenShareEncoding;
    expect(screen?.maxBitrate).toBe(2_500_000);
    expect(screen?.maxFramerate).toBe(15);
  });

  it('dá uma camada de queda à apresentação', () => {
    const layers = buildRoomOptions(withDevices).publishDefaults?.screenShareSimulcastLayers ?? [];
    expect(layers.length).toBeGreaterThanOrEqual(1);
    expect(layers[0]?.encoding.maxBitrate ?? 0).toBeLessThan(600_000);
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
