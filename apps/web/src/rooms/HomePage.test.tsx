import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { HomePage } from './HomePage';

describe('HomePage', () => {
  it('cria uma sala e navega para ela', async () => {
    const criar = vi.fn().mockResolvedValue({
      id: 'r1',
      slug: 'abc-defg-hij',
      name: 'Daily',
      createdAt: '2026-08-30T12:00:00.000Z',
    });
    const navegar = vi.fn();
    render(<HomePage salas={[]} onCriar={criar} onNavegar={navegar} />);

    await userEvent.type(screen.getByLabelText('Nome da sala'), 'Daily');
    await userEvent.click(screen.getByRole('button', { name: 'Criar sala' }));

    await waitFor(() => expect(navegar).toHaveBeenCalledWith('/sala/abc-defg-hij'));
  });

  it('entra por código digitado', async () => {
    const navegar = vi.fn();
    render(<HomePage salas={[]} onCriar={vi.fn()} onNavegar={navegar} />);

    await userEvent.type(screen.getByLabelText('Código da sala'), 'xyz-wvut-srq');
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }));

    expect(navegar).toHaveBeenCalledWith('/sala/xyz-wvut-srq');
  });

  it('recusa código com formato inválido', async () => {
    const navegar = vi.fn();
    render(<HomePage salas={[]} onCriar={vi.fn()} onNavegar={navegar} />);

    await userEvent.type(screen.getByLabelText('Código da sala'), 'codigo-errado');
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }));

    expect(await screen.findByText(/Código inválido/)).toBeInTheDocument();
    expect(navegar).not.toHaveBeenCalled();
  });
});
