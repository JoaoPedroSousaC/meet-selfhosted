import { describe, expect, it } from 'vitest';
import type { TelemetryValue } from '@meet/shared';
import { describeEvent } from './timeline';

function text(type: string, data: Record<string, TelemetryValue> = {}): string {
  return describeEvent({ id: 'e', type, at: '2026-10-01T15:00:00.000Z', data });
}

describe('describeEvent', () => {
  it('troca de aparelho mostra o de antes e o de depois', () => {
    expect(text('device_changed', { kind: 'microphone', from: 'c3po', to: 'xpto' })).toBe(
      'microfone: c3po → xpto',
    );
  });

  it('primeiro aparelho não tem "de"', () => {
    expect(text('device_changed', { kind: 'camera', from: null, to: 'FaceTime HD' })).toBe(
      'câmera: FaceTime HD',
    );
    expect(text('device_changed', { kind: 'speaker', from: null, to: 'Alto-falantes' })).toBe(
      'saída de som: Alto-falantes',
    );
  });

  it('aparelho removido', () => {
    expect(text('device_lost', { kind: 'microphone', name: 'c3po' })).toBe(
      'microfone removido: c3po',
    );
  });

  it('queda e volta', () => {
    expect(text('reconnecting')).toBe('conexão caiu — reconectando…');
    expect(text('reconnected', { durationMs: 8000 })).toBe('reconectou em 8 s');
    expect(text('reconnected', { durationMs: 450 })).toBe('reconectou em 450 ms');
    expect(text('reconnected', { durationMs: null })).toBe('reconectou');
  });

  it('rede pública, vista pela API', () => {
    expect(text('public_network_changed', { from: null, to: '187.45.1.x' })).toBe(
      'rede pública: 187.45.1.x',
    );
    expect(text('public_network_changed', { from: '187.45.1.x', to: '189.12.3.x' })).toBe(
      'trocou de rede: 187.45.1.x → 189.12.3.x',
    );
  });

  it('tela fora de vista e de volta', () => {
    expect(text('page_hidden')).toBe('saiu da tela — app em segundo plano ou aba escondida');
    expect(text('page_visible')).toBe('voltou para a tela');
  });

  it('rede do navegador', () => {
    expect(text('network_offline')).toBe('navegador ficou sem rede');
    expect(text('network_online')).toBe('rede do navegador voltou');
  });

  it('qualidade', () => {
    expect(text('quality_changed', { quality: 'excellent' })).toBe('qualidade: boa');
    expect(text('quality_changed', { quality: 'poor' })).toBe('qualidade: instável');
    expect(text('quality_changed', { quality: 'lost' })).toBe('qualidade: sem conexão');
  });

  it('saída, com o motivo em português quando é conhecido', () => {
    expect(text('disconnected', { reason: 'CLIENT_INITIATED' })).toBe('saiu da reunião');
    expect(text('disconnected', { reason: 'ROOM_DELETED' })).toBe('desconectou: reunião encerrada');
    expect(text('disconnected', { reason: 'ALGO_NOVO' })).toBe('desconectou: ALGO_NOVO');
    expect(text('disconnected', { reason: null })).toBe('desconectou');
  });

  it('erro de mídia, com a causa em português quando é conhecida', () => {
    expect(text('media_error', { kind: 'camera', error: 'NotAllowedError', message: null })).toBe(
      'erro ao abrir a câmera: permissão negada',
    );
    expect(text('media_error', { kind: 'microphone', error: 'NotReadableError', message: 'x' })).toBe(
      'erro ao abrir o microfone: em uso por outro programa',
    );
    expect(text('media_error', { kind: null, error: 'EsquisitoError', message: null })).toBe(
      'erro ao abrir câmera ou microfone: EsquisitoError',
    );
  });

  it('microfone, câmera e apresentação ligando e desligando', () => {
    expect(text('track_toggled', { source: 'microphone', on: false })).toBe('microfone desligado');
    expect(text('track_toggled', { source: 'camera', on: true })).toBe('câmera ligada');
    expect(text('track_toggled', { source: 'screen', on: true })).toBe('apresentação iniciada');
    expect(text('track_toggled', { source: 'screen', on: false })).toBe('apresentação encerrada');
  });

  it('caminho da mídia', () => {
    expect(text('path_changed', { from: null, to: 'udp' })).toBe('caminho da mídia: UDP direto');
    expect(text('path_changed', { from: 'udp', to: 'relay' })).toBe(
      'caminho da mídia: UDP direto → Relay (TURN)',
    );
  });

  it('troca de rede', () => {
    expect(
      text('network_changed', { fromType: 'wifi', toType: 'cellular', fromSpeed: '4g', toSpeed: '3g' }),
    ).toBe('rede: Wi-Fi (4g) → celular (3g)');
    // No desktop o navegador não diz o tipo, só a classe de velocidade.
    expect(
      text('network_changed', { fromType: null, toType: null, fromSpeed: '4g', toSpeed: '2g' }),
    ).toBe('velocidade da rede: 4g → 2g');
    expect(
      text('network_changed', { fromType: 'ethernet', toType: 'wifi', fromSpeed: null, toSpeed: null }),
    ).toBe('rede: cabo → Wi-Fi');
  });

  it('entrada, com o ambiente', () => {
    expect(
      text('client_info', { browser: 'Chrome 126', os: 'macOS', mobile: false, connectMs: 1200 }),
    ).toBe('entrou · Chrome 126 · macOS · conectou em 1,2 s');
    expect(text('client_info', {})).toBe('entrou');
  });

  it('tipo desconhecido aparece cru em vez de sumir', () => {
    expect(text('evento_do_futuro')).toBe('evento_do_futuro');
  });
});
