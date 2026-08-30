import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PreviaDeMensagem } from './PreviaDeMensagem';

const mensagem = { id: 'm1', timestamp: 1, message: 'bom dia', autor: 'Ana' };

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('PreviaDeMensagem', () => {
  it('não mostra nada sem mensagem', () => {
    const { container } = render(<PreviaDeMensagem mensagem={null} onAbrirChat={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('mostra autor e texto da mensagem', () => {
    render(<PreviaDeMensagem mensagem={mensagem} onAbrirChat={vi.fn()} />);
    expect(screen.getByText('Ana')).toBeInTheDocument();
    expect(screen.getByText('bom dia')).toBeInTheDocument();
  });

  it('some sozinha depois de alguns segundos', () => {
    render(<PreviaDeMensagem mensagem={mensagem} onAbrirChat={vi.fn()} />);
    act(() => {
      vi.advanceTimersByTime(8000);
    });
    expect(screen.queryByText('bom dia')).not.toBeInTheDocument();
  });

  it('abre o chat ao ser clicada', () => {
    const onAbrirChat = vi.fn();
    render(<PreviaDeMensagem mensagem={mensagem} onAbrirChat={onAbrirChat} />);
    screen.getByRole('button', { name: /Abrir o chat/ }).click();
    expect(onAbrirChat).toHaveBeenCalled();
  });

  it('reaparece quando chega mensagem nova depois de sumir', () => {
    const { rerender } = render(<PreviaDeMensagem mensagem={mensagem} onAbrirChat={vi.fn()} />);
    act(() => {
      vi.advanceTimersByTime(8000);
    });
    rerender(
      <PreviaDeMensagem
        mensagem={{ id: 'm2', timestamp: 2, message: 'tudo bem?', autor: 'Bruno' }}
        onAbrirChat={vi.fn()}
      />,
    );
    expect(screen.getByText('tudo bem?')).toBeInTheDocument();
  });
});
