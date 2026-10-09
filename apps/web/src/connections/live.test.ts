import { describe, expect, it } from 'vitest';
import {
  bySeverity,
  countStatuses,
  devicesLabel,
  hasProblem,
  networkLabel,
  sparkline,
  statusCount,
} from './live';

describe('bySeverity', () => {
  it('põe os problemas primeiro e, dentro de cada grupo, ordena por nome', () => {
    const people = [
      { name: 'Ana', status: 'boa' },
      { name: 'Bruno', status: 'instavel' },
      { name: 'Carla', status: 'caiu' },
      { name: 'Diego', status: 'sem-telemetria' },
      { name: 'Érica', status: 'segundo-plano' },
      { name: 'Abel', status: 'caiu' },
      { name: 'Zeca', status: 'boa' },
      { name: 'Álvaro', status: 'boa' },
    ] as const;

    expect(bySeverity(people).map((p) => p.name)).toEqual([
      'Abel',
      'Carla',
      'Érica',
      'Bruno',
      'Diego',
      'Álvaro',
      'Ana',
      'Zeca',
    ]);
  });

  it('não mexe na lista original', () => {
    const people = [
      { name: 'Ana', status: 'boa' as const },
      { name: 'Bruno', status: 'caiu' as const },
    ];
    bySeverity(people);
    expect(people.map((p) => p.name)).toEqual(['Ana', 'Bruno']);
  });
});

describe('hasProblem', () => {
  it('só quem está boa fica de fora do filtro', () => {
    expect(hasProblem({ status: 'boa' })).toBe(false);
    expect(hasProblem({ status: 'instavel' })).toBe(true);
    expect(hasProblem({ status: 'sem-telemetria' })).toBe(true);
  });
});

describe('countStatuses', () => {
  it('conta só os status que existem, do mais grave ao normal', () => {
    const people = [
      { status: 'boa' },
      { status: 'instavel' },
      { status: 'boa' },
      { status: 'caiu' },
    ] as const;
    expect(countStatuses(people)).toEqual([
      { status: 'caiu', count: 1 },
      { status: 'instavel', count: 1 },
      { status: 'boa', count: 2 },
    ]);
  });
});

describe('statusCount', () => {
  it('concorda em número com a quantidade', () => {
    expect(statusCount('caiu', 1)).toBe('1 caiu');
    expect(statusCount('caiu', 2)).toBe('2 caíram');
    expect(statusCount('instavel', 1)).toBe('1 instável');
    expect(statusCount('instavel', 3)).toBe('3 instáveis');
    expect(statusCount('boa', 2)).toBe('2 boas');
    expect(statusCount('segundo-plano', 2)).toBe('2 em segundo plano');
    expect(statusCount('sem-telemetria', 1)).toBe('1 sem telemetria');
  });
});

describe('networkLabel', () => {
  it('diz o tipo em português e a velocidade entre parênteses', () => {
    expect(networkLabel({ type: 'wifi', speed: '4g' })).toBe('Wi-Fi (4g)');
    expect(networkLabel({ type: 'cellular', speed: '3g' })).toBe('celular (3g)');
    expect(networkLabel({ type: 'ethernet', speed: null })).toBe('cabo');
  });

  it('no computador o Chrome só informa a velocidade', () => {
    expect(networkLabel({ type: null, speed: '4g' })).toBe('4g');
  });

  it('tipo desconhecido aparece cru; sem rede informada, nada', () => {
    expect(networkLabel({ type: 'satelite', speed: null })).toBe('satelite');
    expect(networkLabel(null)).toBeNull();
    expect(networkLabel({ type: null, speed: null })).toBeNull();
  });
});

describe('devicesLabel', () => {
  it('lista os aparelhos em uso, cada um com o seu tipo', () => {
    expect(devicesLabel({ microphone: 'xpto', camera: 'FaceTime HD', speaker: null })).toBe(
      'microfone: xpto · câmera: FaceTime HD',
    );
    expect(devicesLabel({ microphone: null, camera: null, speaker: null })).toBeNull();
  });
});

describe('sparkline', () => {
  it('espalha as leituras pela largura, a mais nova na borda direita', () => {
    const [segment] = sparkline([150, 150, 150], 3);
    expect(segment).toEqual([
      { x: 0, y: 2 },
      { x: 32, y: 2 },
      { x: 64, y: 2 },
    ]);
  });

  it('a escala começa no limite de atenção: latência baixa não vira pico', () => {
    // 75 ms é metade de 150, o limite de atenção: fica no meio da altura.
    expect(sparkline([75, 75], 2)).toEqual([
      [
        { x: 0, y: 11.5 },
        { x: 64, y: 11.5 },
      ],
    ]);
  });

  it('acima do limite, a escala vai até o maior valor', () => {
    expect(sparkline([150, 300], 2)).toEqual([
      [
        { x: 0, y: 11.5 },
        { x: 64, y: 2 },
      ],
    ]);
  });

  it('leitura sem RTT interrompe o traço em vez de ligar os pontos', () => {
    const segments = sparkline([100, 100, null, 100, 100], 5);
    expect(segments).toHaveLength(2);
    expect(segments.map((s) => s.map((p) => p.x))).toEqual([
      [0, 16],
      [48, 64],
    ]);
  });

  it('com menos leituras que o espaço, elas ficam à direita', () => {
    expect(sparkline([150], 12)).toEqual([[{ x: 64, y: 2 }]]);
  });

  it('sem nenhuma leitura com RTT, não há traço', () => {
    expect(sparkline([], 12)).toEqual([]);
    expect(sparkline([null, null], 12)).toEqual([]);
  });
});
