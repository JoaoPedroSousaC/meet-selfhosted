import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { HomePage } from './HomePage';

const salaExemplo = {
  id: 'r1',
  slug: 'abc-defg-hij',
  name: 'Daily',
  createdAt: '2026-08-30T12:00:00.000Z',
};

describe('HomePage', () => {
  it('cria uma sala e navega para ela', async () => {
    const criar = vi.fn().mockResolvedValue(salaExemplo);
    const navegar = vi.fn();
    render(
      <HomePage salas={[]} onCriar={criar} onNavegar={navegar} onRemover={vi.fn()} />,
    );

    await userEvent.type(screen.getByLabelText('Nome da reunião'), 'Daily');
    await userEvent.click(screen.getByRole('button', { name: 'Criar reunião' }));

    await waitFor(() => expect(navegar).toHaveBeenCalledWith('/sala/abc-defg-hij'));
  });

  it('entra por código digitado', async () => {
    const navegar = vi.fn();
    render(<HomePage salas={[]} onCriar={vi.fn()} onNavegar={navegar} onRemover={vi.fn()} />);

    await userEvent.type(screen.getByLabelText('Código da reunião'), 'xyz-wvut-srq');
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }));

    expect(navegar).toHaveBeenCalledWith('/sala/xyz-wvut-srq');
  });

  it('recusa código com formato inválido', async () => {
    const navegar = vi.fn();
    render(<HomePage salas={[]} onCriar={vi.fn()} onNavegar={navegar} onRemover={vi.fn()} />);

    await userEvent.type(screen.getByLabelText('Código da reunião'), 'codigo-errado');
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }));

    expect(await screen.findByText(/Código inválido/)).toBeInTheDocument();
    expect(navegar).not.toHaveBeenCalled();
  });

  it('lista as salas com o nome e o código', () => {
    render(
      <HomePage salas={[salaExemplo]} onCriar={vi.fn()} onNavegar={vi.fn()} onRemover={vi.fn()} />,
    );
    expect(screen.getByText('Daily')).toBeInTheDocument();
    expect(screen.getByText('abc-defg-hij')).toBeInTheDocument();
  });

  it('pede confirmação antes de remover, e só remove após confirmar', async () => {
    // Remover derruba quem estiver na sala: um clique acidental não pode bastar.
    const remover = vi.fn().mockResolvedValue(undefined);
    render(
      <HomePage salas={[salaExemplo]} onCriar={vi.fn()} onNavegar={vi.fn()} onRemover={remover} />,
    );

    await userEvent.click(screen.getByRole('button', { name: 'Remover Daily' }));
    expect(remover).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', { name: 'Confirmar remoção' }));
    await waitFor(() => expect(remover).toHaveBeenCalledWith('abc-defg-hij'));
  });

  it('dá para desistir da remoção', async () => {
    const remover = vi.fn();
    render(
      <HomePage salas={[salaExemplo]} onCriar={vi.fn()} onNavegar={vi.fn()} onRemover={remover} />,
    );

    await userEvent.click(screen.getByRole('button', { name: 'Remover Daily' }));
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    await userEvent.click(screen.getByRole('button', { name: 'Remover Daily' }));

    expect(remover).not.toHaveBeenCalled();
  });
});
