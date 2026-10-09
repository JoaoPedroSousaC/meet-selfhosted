import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { LayoutOptions } from './LayoutSelector';

describe('LayoutOptions', () => {
  it('lista os três modos', () => {
    render(<LayoutOptions layout="auto" onChange={vi.fn()} mode="menu" />);

    const group = screen.getByRole('group', { name: 'Layout' });
    expect(within(group).getByRole('menuitemradio', { name: 'Automático' })).toBeInTheDocument();
    expect(within(group).getByRole('menuitemradio', { name: 'Mosaico' })).toBeInTheDocument();
    expect(within(group).getByRole('menuitemradio', { name: 'Destaque' })).toBeInTheDocument();
  });

  it('explica o que cada modo faz', () => {
    render(<LayoutOptions layout="auto" onChange={vi.fn()} mode="menu" />);
    expect(screen.getByText('Muda sozinho quando alguém apresenta')).toBeInTheDocument();
  });

  it('marca o layout em uso', () => {
    render(<LayoutOptions layout="grid" onChange={vi.fn()} mode="menu" />);

    expect(screen.getByRole('menuitemradio', { name: 'Mosaico' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    expect(screen.getByRole('menuitemradio', { name: 'Automático' })).toHaveAttribute(
      'aria-checked',
      'false',
    );
  });

  it('troca o layout', async () => {
    const onChange = vi.fn();
    render(<LayoutOptions layout="auto" onChange={onChange} mode="menu" />);
    await userEvent.click(screen.getByRole('menuitemradio', { name: 'Destaque' }));

    expect(onChange).toHaveBeenCalledWith('spotlight');
  });

  it('no painel do celular as opções são de rádio', () => {
    render(<LayoutOptions layout="auto" onChange={vi.fn()} mode="sheet" />);

    const group = screen.getByRole('radiogroup', { name: 'Layout' });
    expect(within(group).getAllByRole('radio')).toHaveLength(3);
  });
});
