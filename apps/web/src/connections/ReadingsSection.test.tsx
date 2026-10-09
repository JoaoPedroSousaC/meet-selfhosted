import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { TELEMETRY_THRESHOLDS, emptySample } from '@meet/shared';
import type { SampleView, TimelineEvent } from './api';
import { formatClock } from './format';
import { ReadingsSection } from './ReadingsSection';

const { id: _id, ...blank } = emptySample('x', '2026-10-01T14:00:00.000Z');

const samples: SampleView[] = [
  {
    ...blank,
    at: '2026-10-01T14:00:10.000Z',
    quality: 'good',
    rttMs: 40,
    limitation: 'none',
    freezeCount: 0,
    freezeMs: 0,
  },
  {
    ...blank,
    at: '2026-10-01T14:00:20.000Z',
    quality: 'poor',
    rttMs: TELEMETRY_THRESHOLDS.rttMs.bad + 10,
    limitation: 'cpu',
    freezeCount: 0,
    freezeMs: 0,
  },
  {
    ...blank,
    at: '2026-10-01T14:00:30.000Z',
    quality: 'good',
    rttMs: 50,
    limitation: 'none',
    freezeCount: 0,
    freezeMs: 0,
  },
];

const events: TimelineEvent[] = [
  { id: 'e2', type: 'reconnecting', at: '2026-10-01T14:00:25.000Z', data: {} },
  {
    id: 'e1',
    type: 'track_toggled',
    at: '2026-10-01T14:00:05.000Z',
    data: { source: 'camera', on: true },
  },
];

function renderReadings(): void {
  render(<ReadingsSection samples={samples} events={events} emptyMessage="Sem leituras." />);
}

function bodyRows(): HTMLElement[] {
  const [, body] = within(screen.getByRole('table', { name: 'Leituras' })).getAllByRole('rowgroup');
  if (!body) throw new Error('a tabela não tem corpo');
  return within(body).getAllByRole('row');
}

/** A hora (das leituras) ou o texto (dos eventos) de cada linha, na ordem da tela. */
function rowSummary(): string[] {
  return bodyRows().map((row) => {
    const header = within(row).queryByRole('rowheader');
    return header ? (header.textContent ?? '') : (row.textContent ?? '');
  });
}

const clock = (iso: string): string => formatClock(iso);

describe('ReadingsSection', () => {
  it('mostra a tabela por padrão, aberta, numa caixa que rola sozinha', () => {
    renderReadings();

    expect(screen.getByRole('button', { name: 'Tabela' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Gráficos' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    expect(document.querySelector('details')).toBeNull();

    const box = screen.getByRole('region', { name: 'Tabela de leituras, rolável' });
    expect(box).toHaveAttribute('tabindex', '0');
    // A caixa rola nos dois eixos: só assim o cabeçalho gruda — o <main> do
    // SidebarLayout também rola, e um overflow-x sozinho prende o sticky.
    expect(box).toHaveClass('overflow-auto');
    expect(within(box).getByRole('table', { name: 'Leituras' })).toBeInTheDocument();
  });

  it('tem cabeçalho em dois níveis: os grupos e, embaixo, a coluna com a unidade', () => {
    renderReadings();

    expect(screen.getByRole('columnheader', { name: 'Hora' })).toHaveAttribute('rowspan', '2');
    const spans = ['Conexão', 'Perda de pacotes', 'Banda', 'Áudio', 'Vídeo'].map((name) =>
      screen.getByRole('columnheader', { name }).getAttribute('colspan'),
    );
    expect(spans).toEqual(['3', '2', '3', '2', '4']);

    for (const name of [
      'Qualidade',
      'Latência (ms)',
      'Jitter (ms)',
      'Envio (%)',
      'Receb. (%)',
      'Envio (kbps)',
      'Receb. (kbps)',
      'Subida est. (kbps)',
      'Mic (%)',
      'Picotando (%)',
      'Câmera (resolução · fps)',
      'Apresentação (resolução · fps)',
      'Limitação',
      'Travamentos (vezes · tempo)',
    ]) {
      expect(screen.getByRole('columnheader', { name })).toBeInTheDocument();
    }
  });

  it('explica no tooltip do cabeçalho o que a coluna mede e os limites', () => {
    renderReadings();
    const { warn, bad } = TELEMETRY_THRESHOLDS.rttMs;

    const latency = screen.getByRole('columnheader', { name: 'Latência (ms)' });
    expect(latency).toHaveAttribute('title', expect.stringContaining(`${warn} ms`));
    expect(latency).toHaveAttribute('title', expect.stringContaining(`${bad} ms`));
    expect(screen.getByRole('columnheader', { name: 'Hora' })).toHaveAttribute('title');
  });

  it('traduz qualidade e limitação', () => {
    renderReadings();

    expect(screen.getAllByText('boa')).toHaveLength(2);
    expect(screen.getByText('instável')).toBeInTheDocument();
    expect(screen.getByText('CPU')).toBeInTheDocument();
    expect(screen.getAllByText('nenhuma')).toHaveLength(2);
    expect(screen.queryByText('poor')).not.toBeInTheDocument();
    expect(screen.queryByText('cpu')).not.toBeInTheDocument();
  });

  it('marca o valor que passou do limite e diz a marca para o leitor de tela', () => {
    renderReadings();

    const bad = String(TELEMETRY_THRESHOLDS.rttMs.bad + 10);
    expect(screen.getByText(bad).closest('td')).toHaveTextContent(`${bad} (ruim)`);
    expect(screen.getByText('CPU').closest('td')).toHaveTextContent('CPU (atenção)');
    expect(screen.getByText('40').closest('td')?.textContent).toBe('40');
  });

  it('intercala os eventos com as leituras pelo horário', () => {
    renderReadings();

    expect(rowSummary()).toEqual([
      expect.stringContaining('câmera ligada'),
      clock(samples[0]!.at),
      clock(samples[1]!.at),
      expect.stringContaining('conexão caiu — reconectando…'),
      clock(samples[2]!.at),
    ]);
    const [camera, , , drop] = bodyRows();
    expect(camera).toHaveTextContent('evento');
    expect(drop).toHaveTextContent('queda');
  });

  it('"Só com alerta" deixa só as leituras marcadas, mais os eventos', async () => {
    renderReadings();
    expect(screen.getByText('3 leituras · uma a cada 10 s')).toBeInTheDocument();

    const only = screen.getByRole('button', { name: 'Só com alerta' });
    expect(only).toHaveAttribute('aria-pressed', 'false');
    await userEvent.click(only);

    expect(only).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('1 de 3 leituras com alerta')).toBeInTheDocument();
    expect(rowSummary()).toEqual([
      expect.stringContaining('câmera ligada'),
      clock(samples[1]!.at),
      expect.stringContaining('conexão caiu'),
    ]);
  });

  it('esconde um grupo de colunas, mas nunca o último à mostra', async () => {
    renderReadings();

    const video = screen.getByRole('button', { name: 'Vídeo' });
    expect(video).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(video);

    expect(video).toHaveAttribute('aria-pressed', 'false');
    expect(screen.queryByRole('columnheader', { name: 'Vídeo' })).not.toBeInTheDocument();
    expect(
      screen.queryByRole('columnheader', { name: 'Câmera (resolução · fps)' }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText('CPU')).not.toBeInTheDocument();

    for (const name of ['Conexão', 'Perda de pacotes', 'Banda']) {
      await userEvent.click(screen.getByRole('button', { name }));
    }
    const audio = screen.getByRole('button', { name: 'Áudio' });
    await userEvent.click(audio);

    expect(audio).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('columnheader', { name: 'Mic (%)' })).toBeInTheDocument();
  });

  it('"Mais recentes primeiro" inverte a ordem', async () => {
    renderReadings();

    const newest = screen.getByRole('button', { name: 'Mais recentes primeiro' });
    await userEvent.click(newest);

    expect(newest).toHaveAttribute('aria-pressed', 'true');
    expect(rowSummary()).toEqual([
      clock(samples[2]!.at),
      expect.stringContaining('conexão caiu'),
      clock(samples[1]!.at),
      clock(samples[0]!.at),
      expect.stringContaining('câmera ligada'),
    ]);
  });

  it('troca a tabela pelos gráficos e volta', async () => {
    renderReadings();

    await userEvent.click(screen.getByRole('button', { name: 'Gráficos' }));
    expect(screen.getByRole('button', { name: 'Gráficos' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByRole('img', { name: 'Latência (ms)' })).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Só com alerta' })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Tabela' }));
    expect(screen.getByRole('table', { name: 'Leituras' })).toBeInTheDocument();
    expect(screen.queryByRole('img', { name: 'Latência (ms)' })).not.toBeInTheDocument();
  });

  it('explica a legenda das marcas', () => {
    renderReadings();

    expect(screen.getByText('atenção')).toBeInTheDocument();
    expect(screen.getByText('ruim')).toBeInTheDocument();
    expect(screen.getByText(/ficam apagados/)).toBeInTheDocument();
    expect(screen.getByText(/Passe o mouse num cabeçalho/)).toBeInTheDocument();
  });

  it('sem leituras, mostra o recado no lugar da tabela e dos controles', () => {
    render(<ReadingsSection samples={[]} events={events} emptyMessage="Sem leituras." />);

    expect(screen.getByRole('heading', { name: 'Leituras' })).toBeInTheDocument();
    expect(screen.getByText('Sem leituras.')).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Tabela' })).not.toBeInTheDocument();
  });
});
