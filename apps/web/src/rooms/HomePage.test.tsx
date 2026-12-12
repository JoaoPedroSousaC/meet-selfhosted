import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { HomePage } from './HomePage';

const sampleRoom = {
  id: 'r1',
  slug: 'abc-defg-hij',
  name: 'Daily',
  createdAt: '2026-08-30T12:00:00.000Z',
};

describe('HomePage', () => {
  it('cria uma sala e navega para ela', async () => {
    const create = vi.fn().mockResolvedValue(sampleRoom);
    const navigate = vi.fn();
    render(<HomePage rooms={[]} onCreate={create} onNavigate={navigate} onRemove={vi.fn()} />);

    await userEvent.type(screen.getByLabelText('Nome da reunião'), 'Daily');
    await userEvent.click(screen.getByRole('button', { name: 'Criar Reunião' }));

    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/room/abc-defg-hij'));
  });

  it('entra por código digitado', async () => {
    const navigate = vi.fn();
    render(<HomePage rooms={[]} onCreate={vi.fn()} onNavigate={navigate} onRemove={vi.fn()} />);

    await userEvent.type(screen.getByLabelText('Código da reunião'), 'xyz-wvut-srq');
    await userEvent.click(screen.getByRole('button', { name: 'Entrar na Sala' }));

    expect(navigate).toHaveBeenCalledWith('/room/xyz-wvut-srq');
  });

  it('recusa código com formato inválido', async () => {
    const navigate = vi.fn();
    render(<HomePage rooms={[]} onCreate={vi.fn()} onNavigate={navigate} onRemove={vi.fn()} />);

    await userEvent.type(screen.getByLabelText('Código da reunião'), 'codigo-errado');
    await userEvent.click(screen.getByRole('button', { name: 'Entrar na Sala' }));

    expect(await screen.findByText(/Código inválido/)).toBeInTheDocument();
    expect(navigate).not.toHaveBeenCalled();
  });

  it('lista as salas com o nome e o código', () => {
    render(
      <HomePage rooms={[sampleRoom]} onCreate={vi.fn()} onNavigate={vi.fn()} onRemove={vi.fn()} />,
    );
    expect(screen.getByText('Daily')).toBeInTheDocument();
    expect(screen.getByText('abc-defg-hij')).toBeInTheDocument();
  });

  it('pede confirmação antes de remover, e só remove após confirmar', async () => {
    // Remover derruba quem estiver na sala: um clique acidental não pode bastar.
    const remove = vi.fn().mockResolvedValue(undefined);
    render(
      <HomePage rooms={[sampleRoom]} onCreate={vi.fn()} onNavigate={vi.fn()} onRemove={remove} />,
    );

    await userEvent.click(screen.getByRole('button', { name: 'Remover Daily' }));
    expect(remove).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', { name: 'Remover' }));
    await waitFor(() => expect(remove).toHaveBeenCalledWith('abc-defg-hij'));
  });

  it('dá para desistir da remoção', async () => {
    const remove = vi.fn();
    render(
      <HomePage rooms={[sampleRoom]} onCreate={vi.fn()} onNavigate={vi.fn()} onRemove={remove} />,
    );

    await userEvent.click(screen.getByRole('button', { name: 'Remover Daily' }));
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    await userEvent.click(screen.getByRole('button', { name: 'Remover Daily' }));

    expect(remove).not.toHaveBeenCalled();
  });
});
