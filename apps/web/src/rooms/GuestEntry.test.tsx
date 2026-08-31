import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { GuestEntry } from './GuestEntry';

describe('GuestEntry', () => {
  it('entra com o nome digitado', async () => {
    const onJoin = vi.fn().mockResolvedValue(undefined);
    render(<GuestEntry roomName="abc-defg-hij" onJoin={onJoin} />);

    await userEvent.type(screen.getByLabelText('Seu nome'), 'Visitante');
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }));

    await waitFor(() => expect(onJoin).toHaveBeenCalledWith('Visitante'));
  });

  it('não entra com nome em branco', async () => {
    const onJoin = vi.fn();
    render(<GuestEntry roomName="abc-defg-hij" onJoin={onJoin} />);

    await userEvent.type(screen.getByLabelText('Seu nome'), '   ');
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }));

    expect(onJoin).not.toHaveBeenCalled();
  });

  it('mostra o erro quando a entrada falha', async () => {
    const onJoin = vi.fn().mockRejectedValue(new Error('Sala não encontrada'));
    render(<GuestEntry roomName="abc-defg-hij" onJoin={onJoin} />);

    await userEvent.type(screen.getByLabelText('Seu nome'), 'Visitante');
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }));

    expect(await screen.findByText('Sala não encontrada')).toBeInTheDocument();
  });

  it('oferece o caminho de entrar com conta', () => {
    render(<GuestEntry roomName="abc-defg-hij" onJoin={vi.fn()} />);
    expect(screen.getByRole('link', { name: /Entrar com minha conta/ })).toBeInTheDocument();
  });
});
