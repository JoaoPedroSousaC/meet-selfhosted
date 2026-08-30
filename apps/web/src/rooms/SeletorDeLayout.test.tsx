import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { SeletorDeLayout } from './SeletorDeLayout';

describe('SeletorDeLayout', () => {
  it('mantém as opções fechadas até ser aberto', () => {
    render(<SeletorDeLayout layout="automatico" onMudar={vi.fn()} />);
    expect(screen.queryByText('Mosaico')).not.toBeInTheDocument();
  });

  it('lista os três modos ao abrir', async () => {
    render(<SeletorDeLayout layout="automatico" onMudar={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: 'Mudar layout' }));

    expect(screen.getByRole('menuitemradio', { name: 'Automático' })).toBeInTheDocument();
    expect(screen.getByRole('menuitemradio', { name: 'Mosaico' })).toBeInTheDocument();
    expect(screen.getByRole('menuitemradio', { name: 'Destaque' })).toBeInTheDocument();
  });

  it('marca o layout em uso', async () => {
    render(<SeletorDeLayout layout="mosaico" onMudar={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: 'Mudar layout' }));

    expect(screen.getByRole('menuitemradio', { name: 'Mosaico' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
  });

  it('troca o layout e fecha', async () => {
    const onMudar = vi.fn();
    render(<SeletorDeLayout layout="automatico" onMudar={onMudar} />);
    await userEvent.click(screen.getByRole('button', { name: 'Mudar layout' }));
    await userEvent.click(screen.getByRole('menuitemradio', { name: 'Destaque' }));

    expect(onMudar).toHaveBeenCalledWith('destaque');
    expect(screen.queryByRole('menuitemradio')).not.toBeInTheDocument();
  });

  it('fecha com Escape', async () => {
    render(<SeletorDeLayout layout="automatico" onMudar={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: 'Mudar layout' }));
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('menuitemradio')).not.toBeInTheDocument();
  });
});
