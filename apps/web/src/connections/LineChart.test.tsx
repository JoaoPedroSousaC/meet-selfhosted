import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { LineChart, linePath, niceMax } from './LineChart';

const T0 = Date.parse('2026-10-01T15:00:00.000Z');
const times = [T0, T0 + 10_000, T0 + 20_000];

describe('niceMax', () => {
  it.each([
    [0, 1],
    [1.3, 2],
    [42, 50],
    [180, 200],
    [1000, 1000],
    [2200, 5000],
  ])('%d → %d', (max, expected) => {
    expect(niceMax(max)).toBe(expected);
  });
});

describe('linePath', () => {
  it('liga os pontos em sequência', () => {
    expect(linePath([{ x: 0, y: 10 }, { x: 5, y: 20 }])).toBe('M0 10 L5 20');
  });

  it('quebra a linha onde não houve leitura, em vez de ligar por cima', () => {
    expect(linePath([{ x: 0, y: 10 }, null, { x: 10, y: 30 }, { x: 15, y: 40 }])).toBe(
      'M0 10 L0 10 M10 30 L15 40',
    );
  });

  it('ponto isolado ainda aparece', () => {
    // Um subcaminho de comprimento zero com ponta arredondada vira um ponto.
    expect(linePath([null, { x: 5, y: 5 }, null])).toBe('M5 5 L5 5');
  });
});

describe('LineChart', () => {
  const two = [
    { label: 'Envio', color: '#3987e5', values: [1, null, 3] },
    { label: 'Recebimento', color: '#d95926', values: [0, 0.5, 1] },
  ];

  it('com duas séries, mostra a legenda', () => {
    render(<LineChart title="Perda de pacotes (%)" unit="%" times={times} series={two} />);
    expect(screen.getByText('Envio')).toBeInTheDocument();
    expect(screen.getByText('Recebimento')).toBeInTheDocument();
  });

  it('com uma série só, o título basta: sem legenda', () => {
    render(
      <LineChart
        title="Latência (ms)"
        unit="ms"
        times={times}
        series={[{ label: 'RTT', color: '#3987e5', values: [40, 42, 300] }]}
      />,
    );
    expect(screen.getByText('Latência (ms)')).toBeInTheDocument();
    expect(screen.queryByText('RTT')).not.toBeInTheDocument();
  });

  it('desenha uma linha por série', () => {
    const { container } = render(
      <LineChart title="Perda de pacotes (%)" unit="%" times={times} series={two} />,
    );
    expect(container.querySelectorAll('path[data-series]')).toHaveLength(2);
  });

  it('pelo teclado, lê todas as séries de cada instante', () => {
    render(<LineChart title="Perda de pacotes (%)" unit="%" times={times} series={two} />);
    const chart = screen.getByRole('img', { name: 'Perda de pacotes (%)' });

    fireEvent.keyDown(chart, { key: 'ArrowRight' });
    expect(screen.getByRole('status')).toHaveTextContent('1 %');
    expect(screen.getByRole('status')).toHaveTextContent('0 %');

    fireEvent.keyDown(chart, { key: 'ArrowRight' });
    // Nesta leitura o envio não foi medido.
    expect(screen.getByRole('status')).toHaveTextContent('—');
    expect(screen.getByRole('status')).toHaveTextContent('0,5 %');

    fireEvent.keyDown(chart, { key: 'Escape' });
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('sem nenhuma leitura, diz isso em vez de desenhar um gráfico vazio', () => {
    render(
      <LineChart
        title="Latência (ms)"
        unit="ms"
        times={times}
        series={[{ label: 'RTT', color: '#3987e5', values: [null, null, null] }]}
      />,
    );
    expect(screen.getByText('Sem leituras neste período.')).toBeInTheDocument();
  });
});
