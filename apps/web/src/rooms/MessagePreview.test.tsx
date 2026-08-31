import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MessagePreview } from './MessagePreview';

const message = { id: 'm1', timestamp: 1, message: 'bom dia', author: 'Ana' };

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('MessagePreview', () => {
  it('não mostra nada sem mensagem', () => {
    const { container } = render(<MessagePreview message={null} onOpenChat={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('mostra autor e texto da mensagem', () => {
    render(<MessagePreview message={message} onOpenChat={vi.fn()} />);
    expect(screen.getByText('Ana')).toBeInTheDocument();
    expect(screen.getByText('bom dia')).toBeInTheDocument();
  });

  it('some sozinha depois de alguns segundos', () => {
    render(<MessagePreview message={message} onOpenChat={vi.fn()} />);
    act(() => {
      vi.advanceTimersByTime(8000);
    });
    expect(screen.queryByText('bom dia')).not.toBeInTheDocument();
  });

  it('abre o chat ao ser clicada', () => {
    const onOpenChat = vi.fn();
    render(<MessagePreview message={message} onOpenChat={onOpenChat} />);
    screen.getByRole('button', { name: /Abrir o chat/ }).click();
    expect(onOpenChat).toHaveBeenCalled();
  });

  it('reaparece quando chega mensagem nova depois de sumir', () => {
    const { rerender } = render(<MessagePreview message={message} onOpenChat={vi.fn()} />);
    act(() => {
      vi.advanceTimersByTime(8000);
    });
    rerender(
      <MessagePreview
        message={{ id: 'm2', timestamp: 2, message: 'tudo bem?', author: 'Bruno' }}
        onOpenChat={vi.fn()}
      />,
    );
    expect(screen.getByText('tudo bem?')).toBeInTheDocument();
  });
});
