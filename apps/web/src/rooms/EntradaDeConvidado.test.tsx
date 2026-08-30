import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { EntradaDeConvidado } from './EntradaDeConvidado';

describe('EntradaDeConvidado', () => {
  it('entra com o nome digitado', async () => {
    const onEntrar = vi.fn().mockResolvedValue(undefined);
    render(<EntradaDeConvidado nomeDaSala="abc-defg-hij" onEntrar={onEntrar} />);

    await userEvent.type(screen.getByLabelText('Seu nome'), 'Visitante');
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }));

    await waitFor(() => expect(onEntrar).toHaveBeenCalledWith('Visitante'));
  });

  it('não entra com nome em branco', async () => {
    const onEntrar = vi.fn();
    render(<EntradaDeConvidado nomeDaSala="abc-defg-hij" onEntrar={onEntrar} />);

    await userEvent.type(screen.getByLabelText('Seu nome'), '   ');
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }));

    expect(onEntrar).not.toHaveBeenCalled();
  });

  it('mostra o erro quando a entrada falha', async () => {
    const onEntrar = vi.fn().mockRejectedValue(new Error('Sala não encontrada'));
    render(<EntradaDeConvidado nomeDaSala="abc-defg-hij" onEntrar={onEntrar} />);

    await userEvent.type(screen.getByLabelText('Seu nome'), 'Visitante');
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }));

    expect(await screen.findByText('Sala não encontrada')).toBeInTheDocument();
  });

  it('oferece o caminho de entrar com conta', () => {
    render(<EntradaDeConvidado nomeDaSala="abc-defg-hij" onEntrar={vi.fn()} />);
    expect(screen.getByRole('link', { name: /Entrar com minha conta/ })).toBeInTheDocument();
  });
});
