import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { LayoutSelector } from './LayoutSelector';

describe('LayoutSelector', () => {
  it('mantém as opções fechadas até ser aberto', () => {
    render(<LayoutSelector layout="auto" onChange={vi.fn()} />);
    expect(screen.queryByText('Mosaico')).not.toBeInTheDocument();
  });

  it('lista os três modos ao abrir', async () => {
    render(<LayoutSelector layout="auto" onChange={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: 'Mudar layout' }));

    expect(screen.getByRole('menuitemradio', { name: 'Automático' })).toBeInTheDocument();
    expect(screen.getByRole('menuitemradio', { name: 'Mosaico' })).toBeInTheDocument();
    expect(screen.getByRole('menuitemradio', { name: 'Destaque' })).toBeInTheDocument();
  });

  it('marca o layout em uso', async () => {
    render(<LayoutSelector layout="grid" onChange={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: 'Mudar layout' }));

    expect(screen.getByRole('menuitemradio', { name: 'Mosaico' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
  });

  it('troca o layout e fecha', async () => {
    const onChange = vi.fn();
    render(<LayoutSelector layout="auto" onChange={onChange} />);
    await userEvent.click(screen.getByRole('button', { name: 'Mudar layout' }));
    await userEvent.click(screen.getByRole('menuitemradio', { name: 'Destaque' }));

    expect(onChange).toHaveBeenCalledWith('spotlight');
    expect(screen.queryByRole('menuitemradio')).not.toBeInTheDocument();
  });

  it('fecha com Escape', async () => {
    render(<LayoutSelector layout="auto" onChange={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: 'Mudar layout' }));
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('menuitemradio')).not.toBeInTheDocument();
  });
});
