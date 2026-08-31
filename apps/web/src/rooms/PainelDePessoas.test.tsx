import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PainelDePessoas } from './PainelDePessoas';

type Pessoa = {
  identity: string;
  name: string;
  isLocal: boolean;
  isMicrophoneEnabled: boolean;
  isCameraEnabled: boolean;
};

const pessoas: Pessoa[] = [];

vi.mock('@livekit/components-react', () => ({
  useParticipants: () => pessoas,
}));

vi.mock('./IndicadorDeFala', () => ({
  IndicadorDeFala: ({ nome }: { nome: string }) => <span>{`${nome} falando`}</span>,
}));

vi.mock('./IndicadorDeConexao', () => ({
  IndicadorDeConexao: ({ nome }: { nome: string }) => <span>{`conexão de ${nome}`}</span>,
}));

function pessoa(identity: string, name: string, extras: Partial<Pessoa> = {}): Pessoa {
  return {
    identity,
    name,
    isLocal: false,
    isMicrophoneEnabled: true,
    isCameraEnabled: true,
    ...extras,
  };
}

beforeEach(() => {
  pessoas.length = 0;
});

function renderizar(fixado: string | null = null, onFixar = vi.fn()) {
  render(
    <PainelDePessoas aberto onFechar={vi.fn()} fixado={fixado} onFixar={onFixar} />,
  );
  return onFixar;
}

describe('PainelDePessoas', () => {
  it('não renderiza nada quando fechado', () => {
    pessoas.push(pessoa('u1', 'Ana'));
    render(<PainelDePessoas aberto={false} onFechar={vi.fn()} fixado={null} onFixar={vi.fn()} />);
    expect(screen.queryByText('Ana')).not.toBeInTheDocument();
  });

  it('lista as pessoas com a contagem', () => {
    pessoas.push(pessoa('u1', 'Ana'), pessoa('eu', 'Eu', { isLocal: true }));
    renderizar();
    expect(screen.getByText('Ana')).toBeInTheDocument();
    expect(screen.getByText('2 pessoas')).toBeInTheDocument();
  });

  it('marca você mesmo na lista', () => {
    pessoas.push(pessoa('eu', 'Eu', { isLocal: true }));
    renderizar();
    expect(screen.getByText('você')).toBeInTheDocument();
  });

  it('mostra sempre o status de conexão de cada pessoa', () => {
    pessoas.push(pessoa('u1', 'Ana'));
    renderizar();
    expect(screen.getByText('conexão de Ana')).toBeInTheDocument();
  });

  it('mostra quem está falando', () => {
    pessoas.push(pessoa('u1', 'Ana'));
    renderizar();
    expect(screen.getByText('Ana falando')).toBeInTheDocument();
  });

  it('não mostra indicador de fala para quem está mudo', () => {
    pessoas.push(pessoa('u1', 'Ana', { isMicrophoneEnabled: false }));
    renderizar();
    expect(screen.queryByText('Ana falando')).not.toBeInTheDocument();
  });

  it('sinaliza microfone mudo', () => {
    pessoas.push(pessoa('u1', 'Ana', { isMicrophoneEnabled: false }));
    renderizar();
    expect(screen.getByLabelText('Ana está com o microfone mudo')).toBeInTheDocument();
  });

  it('fixa uma pessoa', async () => {
    pessoas.push(pessoa('u1', 'Ana'));
    const onFixar = renderizar();
    await userEvent.click(screen.getByRole('button', { name: 'Fixar Ana' }));
    expect(onFixar).toHaveBeenCalledWith('u1|camera');
  });

  it('desafixa quem já está fixado', async () => {
    pessoas.push(pessoa('u1', 'Ana'));
    const onFixar = renderizar('u1|camera');
    await userEvent.click(screen.getByRole('button', { name: 'Desafixar Ana' }));
    expect(onFixar).toHaveBeenCalledWith(null);
  });

  it('fecha ao clicar em fechar', async () => {
    const onFechar = vi.fn();
    render(<PainelDePessoas aberto onFechar={onFechar} fixado={null} onFixar={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: 'Fechar pessoas' }));
    expect(onFechar).toHaveBeenCalled();
  });
});
