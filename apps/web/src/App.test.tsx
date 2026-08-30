import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';

function mockMe(status: number, body: unknown): void {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue({ ok: status < 400, status, json: () => Promise.resolve(body) }),
  );
}

afterEach(() => vi.unstubAllGlobals());

describe('App', () => {
  it('mostra a tela de login quando não há sessão', async () => {
    mockMe(401, { message: 'Sessão ausente' });
    render(<App />);
    expect(await screen.findByRole('button', { name: 'Entrar' })).toBeInTheDocument();
  });

  it('mostra o nome do usuário quando há sessão', async () => {
    mockMe(200, { id: 'u1', email: 'joao@empresa.com', name: 'João', role: 'USER' });
    render(<App />);
    expect(await screen.findByText(/João/)).toBeInTheDocument();
  });
});
