import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { MenuApresentar } from './MenuApresentar';

describe('MenuApresentar', () => {
  it('mantém as opções fechadas até ser aberto', () => {
    render(<MenuApresentar compartilhando={false} onApresentar={vi.fn()} onParar={vi.fn()} />);
    expect(screen.queryByText('A tela inteira')).not.toBeInTheDocument();
  });

  it('pede a tela inteira com a superfície pré-selecionada', async () => {
    const onApresentar = vi.fn();
    render(<MenuApresentar compartilhando={false} onApresentar={onApresentar} onParar={vi.fn()} />);

    await userEvent.click(screen.getByRole('button', { name: 'Apresentar agora' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'A tela inteira' }));

    expect(onApresentar).toHaveBeenCalledWith({ superficie: 'monitor', comAudio: false });
  });

  it('pede uma janela', async () => {
    const onApresentar = vi.fn();
    render(<MenuApresentar compartilhando={false} onApresentar={onApresentar} onParar={vi.fn()} />);

    await userEvent.click(screen.getByRole('button', { name: 'Apresentar agora' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Uma janela' }));

    expect(onApresentar).toHaveBeenCalledWith({ superficie: 'window', comAudio: false });
  });

  it('pede uma aba do navegador, com áudio quando marcado', async () => {
    const onApresentar = vi.fn();
    render(<MenuApresentar compartilhando={false} onApresentar={onApresentar} onParar={vi.fn()} />);

    await userEvent.click(screen.getByRole('button', { name: 'Apresentar agora' }));
    await userEvent.click(screen.getByLabelText('Compartilhar áudio'));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Uma aba do navegador' }));

    expect(onApresentar).toHaveBeenCalledWith({ superficie: 'browser', comAudio: true });
  });

  it('para de apresentar sem abrir menu quando já está compartilhando', async () => {
    const onParar = vi.fn();
    const onApresentar = vi.fn();
    render(<MenuApresentar compartilhando onApresentar={onApresentar} onParar={onParar} />);

    await userEvent.click(screen.getByRole('button', { name: 'Parar de apresentar' }));

    expect(onParar).toHaveBeenCalled();
    expect(onApresentar).not.toHaveBeenCalled();
  });
});
