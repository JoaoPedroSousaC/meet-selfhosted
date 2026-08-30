import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { StatusPage } from './StatusPage';

function mockFetch(body: unknown, ok = true): void {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue({ ok, json: () => Promise.resolve(body) }),
  );
}

afterEach(() => vi.unstubAllGlobals());

describe('StatusPage', () => {
  it('mostra tudo no ar quando o health responde ok', async () => {
    mockFetch({ status: 'ok', database: 'up', livekit: 'up' });
    render(<StatusPage />);
    expect(await screen.findByText('Tudo no ar')).toBeInTheDocument();
    expect(screen.getByTestId('estado-database')).toHaveTextContent('no ar');
    expect(screen.getByTestId('estado-livekit')).toHaveTextContent('no ar');
  });

  it('aponta qual dependência caiu', async () => {
    mockFetch({ status: 'degraded', database: 'up', livekit: 'down' }, false);
    render(<StatusPage />);
    expect(await screen.findByText('Serviço degradado')).toBeInTheDocument();
    expect(screen.getByTestId('estado-livekit')).toHaveTextContent('fora do ar');
  });

  it('avisa quando a própria API está inacessível', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('network error')));
    render(<StatusPage />);
    expect(await screen.findByText(/API inacessível/)).toBeInTheDocument();
  });
});
