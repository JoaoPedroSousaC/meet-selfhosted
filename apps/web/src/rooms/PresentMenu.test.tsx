import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { PresentMenu } from './PresentMenu';

describe('PresentMenu', () => {
  it('mantém as opções fechadas até ser aberto', () => {
    render(<PresentMenu sharing={false} onPresent={vi.fn()} onStop={vi.fn()} />);
    expect(screen.queryByText('A tela inteira')).not.toBeInTheDocument();
  });

  it('pede a tela inteira com a superfície pré-selecionada', async () => {
    const onPresent = vi.fn();
    render(<PresentMenu sharing={false} onPresent={onPresent} onStop={vi.fn()} />);

    await userEvent.click(screen.getByRole('button', { name: 'Apresentar agora' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'A tela inteira' }));

    expect(onPresent).toHaveBeenCalledWith({ surface: 'monitor', withAudio: false });
  });

  it('pede uma janela', async () => {
    const onPresent = vi.fn();
    render(<PresentMenu sharing={false} onPresent={onPresent} onStop={vi.fn()} />);

    await userEvent.click(screen.getByRole('button', { name: 'Apresentar agora' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Uma janela' }));

    expect(onPresent).toHaveBeenCalledWith({ surface: 'window', withAudio: false });
  });

  it('pede uma aba do navegador, com áudio quando marcado', async () => {
    const onPresent = vi.fn();
    render(<PresentMenu sharing={false} onPresent={onPresent} onStop={vi.fn()} />);

    await userEvent.click(screen.getByRole('button', { name: 'Apresentar agora' }));
    await userEvent.click(screen.getByLabelText('Compartilhar áudio'));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Uma aba do navegador' }));

    expect(onPresent).toHaveBeenCalledWith({ surface: 'browser', withAudio: true });
  });

  it('para de apresentar sem abrir menu quando já está compartilhando', async () => {
    const onStop = vi.fn();
    const onPresent = vi.fn();
    render(<PresentMenu sharing onPresent={onPresent} onStop={onStop} />);

    await userEvent.click(screen.getByRole('button', { name: 'Parar de apresentar' }));

    expect(onStop).toHaveBeenCalled();
    expect(onPresent).not.toHaveBeenCalled();
  });
});
