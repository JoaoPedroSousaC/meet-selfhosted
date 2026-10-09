import { deriveStatus } from './connection-status';

const NOW = new Date('2026-10-01T15:00:00.000Z');
const ago = (seconds: number): Date => new Date(NOW.getTime() - seconds * 1000);

describe('deriveStatus', () => {
  it('sem-telemetria para quem nunca reportou', () => {
    expect(
      deriveStatus({ lastReportAt: null, lastConnectivity: null, quality: null, now: NOW }),
    ).toBe('sem-telemetria');
  });

  it('boa com reporte recente e qualidade boa', () => {
    expect(
      deriveStatus({ lastReportAt: ago(5), lastConnectivity: null, quality: 'good', now: NOW }),
    ).toBe('boa');
  });

  it('caiu quando o último reporte tem mais de 30 s', () => {
    // É o sinal ao vivo de queda: o navegador não consegue nem avisar.
    expect(
      deriveStatus({ lastReportAt: ago(31), lastConnectivity: null, quality: 'good', now: NOW }),
    ).toBe('caiu');
  });

  it('ainda não caiu com exatamente 30 s', () => {
    expect(
      deriveStatus({ lastReportAt: ago(30), lastConnectivity: null, quality: 'good', now: NOW }),
    ).toBe('boa');
  });

  it.each(['reconnecting', 'network_offline'] as const)(
    'caiu quando o último evento de conexão é %s, mesmo com reporte recente',
    (lastConnectivity) => {
      // A pessoa alcança a API mas não o SFU: para a reunião, ela caiu.
      expect(
        deriveStatus({ lastReportAt: ago(2), lastConnectivity, quality: 'good', now: NOW }),
      ).toBe('caiu');
    },
  );

  it.each(['reconnected', 'network_online'] as const)('não está mais caída depois de %s', (lastConnectivity) => {
    expect(
      deriveStatus({ lastReportAt: ago(2), lastConnectivity, quality: 'good', now: NOW }),
    ).toBe('boa');
  });

  it.each(['poor', 'lost'])('instavel com qualidade %s', (quality) => {
    expect(
      deriveStatus({ lastReportAt: ago(2), lastConnectivity: null, quality, now: NOW }),
    ).toBe('instavel');
  });

  it('em segundo plano, e não caiu, quando o silêncio vem depois de a tela sair de vista', () => {
    // No celular o navegador congela a aba fora de vista: parar de reportar é
    // o esperado, não uma queda.
    expect(
      deriveStatus({
        lastReportAt: ago(45),
        lastConnectivity: null,
        quality: 'good',
        hidden: true,
        now: NOW,
      }),
    ).toBe('segundo-plano');
  });

  it('com a tela fora de vista mas ainda reportando, segue pela qualidade', () => {
    // No computador a aba escondida continua mandando: nada mudou para a reunião.
    expect(
      deriveStatus({
        lastReportAt: ago(5),
        lastConnectivity: null,
        quality: 'good',
        hidden: true,
        now: NOW,
      }),
    ).toBe('boa');
  });

  it('queda avisada vence a tela fora de vista', () => {
    expect(
      deriveStatus({
        lastReportAt: ago(45),
        lastConnectivity: 'reconnecting',
        quality: 'good',
        hidden: true,
        now: NOW,
      }),
    ).toBe('caiu');
  });

  it('queda vence qualidade ruim', () => {
    expect(
      deriveStatus({ lastReportAt: ago(60), lastConnectivity: null, quality: 'poor', now: NOW }),
    ).toBe('caiu');
  });
});
