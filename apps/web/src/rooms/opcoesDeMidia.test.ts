import { describe, expect, it } from 'vitest';
import { montarOpcoesDaSala } from './opcoesDeMidia';

const comDispositivos = { videoDeviceId: 'cam1', audioDeviceId: 'mic1' };
const semDispositivos = { videoDeviceId: null, audioDeviceId: null };

describe('montarOpcoesDaSala', () => {
  it('captura em 720p', () => {
    const o = montarOpcoesDaSala(comDispositivos);
    expect(o.videoCaptureDefaults?.resolution?.width).toBe(1280);
    expect(o.videoCaptureDefaults?.resolution?.height).toBe(720);
  });

  it('publica vídeo com folga de banda', () => {
    // O padrão do SDK derivava o bitrate do que a câmera entregasse, o que
    // dava transmissão pobre quando ela negociava resolução baixa.
    const encoding = montarOpcoesDaSala(comDispositivos).publishDefaults?.videoEncoding;
    expect(encoding?.maxBitrate ?? 0).toBeGreaterThanOrEqual(1_500_000);
    expect(encoding?.maxFramerate ?? 0).toBeGreaterThanOrEqual(24);
  });

  it('publica camadas menores para quem está com internet ruim', () => {
    // É o simulcast que torna a adaptação possível: o SFU entrega a cada
    // pessoa a camada que a conexão dela aguenta.
    const camadas = montarOpcoesDaSala(comDispositivos).publishDefaults?.videoSimulcastLayers ?? [];
    expect(camadas.length).toBeGreaterThanOrEqual(2);

    const bitrates = camadas.map((c) => c.encoding.maxBitrate);
    expect([...bitrates].sort((a, b) => a - b)).toEqual(bitrates);
    expect(bitrates[0]).toBeLessThan(500_000);
  });

  it('liga adaptiveStream e dynacast', () => {
    // Ambos vêm desligados do SDK. adaptiveStream pede qualidade menor para
    // tiles pequenos; dynacast para de publicar camada que ninguém assiste.
    const o = montarOpcoesDaSala(comDispositivos);
    expect(o.adaptiveStream).toBe(true);
    expect(o.dynacast).toBe(true);
  });

  it('prioriza resolução na tela compartilhada', () => {
    // Apresentação é texto parado: nitidez vale mais que quadros por segundo.
    const tela = montarOpcoesDaSala(comDispositivos).publishDefaults?.screenShareEncoding;
    expect(tela?.maxBitrate ?? 0).toBeGreaterThanOrEqual(1_500_000);
    expect(tela?.maxFramerate ?? 99).toBeLessThanOrEqual(15);
  });

  it('protege o áudio em rede com perda', () => {
    const p = montarOpcoesDaSala(comDispositivos).publishDefaults;
    // dtx economiza banda no silêncio; red repete pacotes contra perda.
    expect(p?.dtx).toBe(true);
    expect(p?.red).toBe(true);
  });

  it('passa os dispositivos escolhidos', () => {
    const o = montarOpcoesDaSala(comDispositivos);
    expect(o.videoCaptureDefaults?.deviceId).toBe('cam1');
    expect(o.audioCaptureDefaults?.deviceId).toBe('mic1');
  });

  it('omite o dispositivo quando entrou sem permissão', () => {
    const o = montarOpcoesDaSala(semDispositivos);
    expect(o.videoCaptureDefaults?.deviceId).toBeUndefined();
    expect(o.audioCaptureDefaults?.deviceId).toBeUndefined();
  });
});
