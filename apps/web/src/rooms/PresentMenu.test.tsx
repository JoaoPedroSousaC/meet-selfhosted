import { fireEvent, render, screen } from '@testing-library/react';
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

  it('fecha ao tocar fora do menu', async () => {
    // pointerdown, e não mousedown: no Safari do iPhone tocar numa área que
    // não é clicável pode não gerar mousedown nenhum.
    render(<PresentMenu sharing={false} onPresent={vi.fn()} onStop={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: 'Apresentar agora' }));

    fireEvent.pointerDown(document.body);

    expect(screen.queryByRole('menuitem')).not.toBeInTheDocument();
  });

  it('não fecha ao tocar dentro do menu', async () => {
    render(<PresentMenu sharing={false} onPresent={vi.fn()} onStop={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: 'Apresentar agora' }));

    fireEvent.pointerDown(screen.getByRole('menuitem', { name: 'Uma janela' }));

    expect(screen.getByRole('menuitem', { name: 'Uma janela' })).toBeInTheDocument();
  });

  it('fecha com Escape', async () => {
    render(<PresentMenu sharing={false} onPresent={vi.fn()} onStop={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: 'Apresentar agora' }));
    await userEvent.keyboard('{Escape}');

    expect(screen.queryByRole('menuitem')).not.toBeInTheDocument();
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
