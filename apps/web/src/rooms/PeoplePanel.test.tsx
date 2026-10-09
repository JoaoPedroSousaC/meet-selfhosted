import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PeoplePanel } from './PeoplePanel';

type Person = {
  identity: string;
  name: string;
  isLocal: boolean;
  isMicrophoneEnabled: boolean;
  isCameraEnabled: boolean;
};

const people: Person[] = [];

vi.mock('@livekit/components-react', () => ({
  useParticipants: () => people,
}));

vi.mock('./SpeakingIndicator', () => ({
  SpeakingIndicator: ({ name }: { name: string }) => <span>{`${name} falando`}</span>,
}));

vi.mock('./ConnectionIndicator', () => ({
  ConnectionIndicator: ({ name }: { name: string }) => <span>{`conexão de ${name}`}</span>,
}));

function person(identity: string, name: string, extras: Partial<Person> = {}): Person {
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
  people.length = 0;
});

function renderComponent(pinned: string | null = null, onPin = vi.fn()) {
  render(<PeoplePanel open onClose={vi.fn()} pinned={pinned} onPin={onPin} />);
  return onPin;
}

describe('PeoplePanel', () => {
  it('não renderiza nada quando fechado', () => {
    people.push(person('u1', 'Ana'));
    render(<PeoplePanel open={false} onClose={vi.fn()} pinned={null} onPin={vi.fn()} />);
    expect(screen.queryByText('Ana')).not.toBeInTheDocument();
  });

  it('lista as pessoas com a contagem', () => {
    people.push(person('u1', 'Ana'), person('eu', 'Eu', { isLocal: true }));
    renderComponent();
    expect(screen.getByText('Ana')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Pessoas · 2' })).toBeInTheDocument();
  });

  it('mostra as iniciais de cada pessoa', () => {
    people.push(person('u1', 'Ana Ribeiro'));
    renderComponent();
    expect(screen.getByText('AR')).toBeInTheDocument();
  });

  it('marca você mesmo na lista', () => {
    people.push(person('eu', 'Eu', { isLocal: true }));
    renderComponent();
    expect(screen.getByText('(você)')).toBeInTheDocument();
  });

  it('mostra sempre o status de conexão de cada pessoa', () => {
    people.push(person('u1', 'Ana'));
    renderComponent();
    expect(screen.getByText('conexão de Ana')).toBeInTheDocument();
  });

  it('mostra quem está falando', () => {
    people.push(person('u1', 'Ana'));
    renderComponent();
    expect(screen.getByText('Ana falando')).toBeInTheDocument();
  });

  it('não mostra indicador de fala para quem está mudo', () => {
    people.push(person('u1', 'Ana', { isMicrophoneEnabled: false }));
    renderComponent();
    expect(screen.queryByText('Ana falando')).not.toBeInTheDocument();
  });

  it('sinaliza microfone mudo', () => {
    people.push(person('u1', 'Ana', { isMicrophoneEnabled: false }));
    renderComponent();
    expect(screen.getByLabelText('Ana está com o microfone mudo')).toBeInTheDocument();
  });

  it('fixa uma pessoa', async () => {
    people.push(person('u1', 'Ana'));
    const onPin = renderComponent();
    await userEvent.click(screen.getByRole('button', { name: 'Fixar Ana' }));
    expect(onPin).toHaveBeenCalledWith('u1|camera');
  });

  it('desafixa quem já está fixado', async () => {
    people.push(person('u1', 'Ana'));
    const onPin = renderComponent('u1|camera');
    await userEvent.click(screen.getByRole('button', { name: 'Desafixar Ana' }));
    expect(onPin).toHaveBeenCalledWith(null);
  });

  it('fecha ao clicar em fechar', async () => {
    const onClose = vi.fn();
    render(<PeoplePanel open onClose={onClose} pinned={null} onPin={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: 'Fechar pessoas' }));
    expect(onClose).toHaveBeenCalled();
  });
});
