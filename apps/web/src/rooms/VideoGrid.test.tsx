import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Track } from 'livekit-client';
import { VideoGrid } from './VideoGrid';

type Ref = {
  participant: {
    identity: string;
    name: string;
    isLocal?: boolean;
    isMicrophoneEnabled?: boolean;
    permissions?: { canPublish: boolean };
    // O halo de fala pergunta pela publicação do microfone; aqui ninguém
    // publica nada, e o halo some sozinho com volume zero.
    getTrackPublication?: () => undefined;
  };
  source: string;
  // Placeholder (participante sem nada publicado) não tem publication.
  publication?: object;
};

const tracks: Ref[] = [];

// Quem esta na sala sem publicar nada (camera desligada). Os demais
// participantes saem das proprias faixas, para os testes antigos seguirem
// descrevendo so o que publicam.
const extraPeople: Ref['participant'][] = [];

function peopleInRoom(): Ref['participant'][] {
  const seen = new Map<string, Ref['participant']>();
  for (const t of tracks) seen.set(t.participant.identity, t.participant);
  for (const p of extraPeople) seen.set(p.identity, p);
  seen.delete('eu');
  return [localMock as Ref['participant'], ...seen.values()];
}

vi.mock('./ConnectionIndicator', () => ({ ConnectionIndicator: () => null }));

const setScreenShareEnabled = vi.fn();
const localMock = {
  identity: 'eu',
  name: 'Eu',
  getTrackPublication: () => undefined,
  // isLocal: é assim que o useParticipants entrega o participante local, e a
  // grade separa por ele quem vira miniatura de quem vai para o mosaico.
  isLocal: true,
  isMicrophoneEnabled: true,
  setScreenShareEnabled,
};

vi.mock('@livekit/components-react', () => ({
  useTracks: () => tracks,
  useParticipants: () => peopleInRoom(),
  useIsSpeaking: () => false,
  useMultibandTrackVolume: () => [0],
  useLocalParticipant: () => ({ localParticipant: localMock }),
  isTrackReference: (r: Ref) => r.publication !== undefined,
  VideoTrack: ({ trackRef }: { trackRef: Ref }) => (
    <video data-source={trackRef.source} data-identity={trackRef.participant.identity} />
  ),
}));

function camera(identity: string, name: string, extras: Partial<Ref['participant']> = {}): Ref {
  return {
    participant: {
      identity,
      name,
      isLocal: false,
      isMicrophoneEnabled: true,
      getTrackPublication: () => undefined,
      ...extras,
    },
    source: Track.Source.Camera,
    publication: {},
  };
}
function ownCamera(name = 'Eu'): Ref {
  return camera('eu', name, { isLocal: true });
}
function ownScreenShare(): Ref {
  return {
    participant: {
      identity: 'eu',
      name: 'Eu',
      isLocal: true,
      isMicrophoneEnabled: true,
      getTrackPublication: () => undefined,
    },
    source: Track.Source.ScreenShare,
    publication: {},
  };
}
function screenShare(identity: string, name: string): Ref {
  return {
    participant: {
      identity,
      name,
      isLocal: false,
      isMicrophoneEnabled: true,
      getTrackPublication: () => undefined,
    },
    source: Track.Source.ScreenShare,
    publication: {},
  };
}
function placeholder(identity: string, name: string): Ref {
  return {
    participant: { identity, name, isLocal: false, getTrackPublication: () => undefined },
    source: Track.Source.Camera,
  };
}

function person(identity: string, name: string): Ref['participant'] {
  return {
    identity,
    name,
    isLocal: false,
    isMicrophoneEnabled: true,
    getTrackPublication: () => undefined,
  };
}

beforeEach(() => {
  tracks.length = 0;
  extraPeople.length = 0;
  setScreenShareEnabled.mockReset();
});

describe('VideoGrid', () => {
  it('mostra a sua própria câmera quando você está sozinho', () => {
    tracks.push(ownCamera());
    render(<VideoGrid layout="auto" pinned={null} onPin={vi.fn()} />);

    const tiles = screen.getAllByTestId('participant-tile');
    expect(tiles).toHaveLength(1);
    expect(tiles[0]?.querySelector('video')).toHaveAttribute('data-identity', 'eu');
  });

  it('avisa que você está sozinho sem esconder o vídeo', () => {
    tracks.push(ownCamera());
    render(<VideoGrid layout="auto" pinned={null} onPin={vi.fn()} />);
    expect(screen.getByText(/Você é a única pessoa aqui/)).toBeInTheDocument();
  });

  it('mostra as iniciais quando você está sozinho e sem câmera', () => {
    // Sem track de câmera publicada não há vídeo para mostrar.
    render(<VideoGrid layout="auto" pinned={null} onPin={vi.fn()} />);
    expect(screen.getByText('E')).toBeInTheDocument();
    expect(screen.queryByTestId('participant-tile')).not.toBeInTheDocument();
  });

  it('põe você na grade junto dos outros, e por último', () => {
    tracks.push(ownCamera(), camera('u1', 'Ana'), camera('u2', 'Bruno'));
    render(<VideoGrid layout="auto" pinned={null} onPin={vi.fn()} />);

    const tiles = within(screen.getByTestId('grid')).getAllByTestId('participant-tile');
    expect(tiles).toHaveLength(3);
    expect(tiles.at(-1)?.querySelector('video')).toHaveAttribute('data-identity', 'eu');
    expect(screen.queryByTestId('self-pip')).not.toBeInTheDocument();
    expect(screen.queryByTestId('stage')).not.toBeInTheDocument();
  });

  it('na apresentação você entra na faixa, não por cima dela', () => {
    tracks.push(ownCamera(), camera('u1', 'Ana'), screenShare('u2', 'Bruno'));
    render(<VideoGrid layout="auto" pinned={null} onPin={vi.fn()} />);

    const inStrip = within(screen.getByTestId('strip')).getAllByTestId('participant-tile');
    expect(inStrip).toHaveLength(3);
    expect(screen.queryByTestId('self-pip')).not.toBeInTheDocument();
  });

  it('marca quem está com o microfone mudo', () => {
    tracks.push(ownCamera(), camera('u1', 'Ana', { isMicrophoneEnabled: false }));
    render(<VideoGrid layout="auto" pinned={null} onPin={vi.fn()} />);
    expect(screen.getAllByTestId('participant-tile')[0]?.querySelector('svg')).toBeTruthy();
  });

  it('promove a tela compartilhada a palco', () => {
    tracks.push(
      ownCamera(),
      camera('u1', 'Ana'),
      screenShare('u2', 'Bruno'),
      camera('u2', 'Bruno'),
    );
    render(<VideoGrid layout="auto" pinned={null} onPin={vi.fn()} />);

    const palco = screen.getByTestId('stage');
    expect(palco.querySelector('video')).toHaveAttribute('data-source', 'screen_share');
    expect(screen.getByText('Bruno está compartilhando a tela')).toBeInTheDocument();
  });

  it('fixar uma pessoa a promove a palco, acima da apresentação', async () => {
    // Fixar é um pedido explícito de quem assiste; ganha da apresentação.
    tracks.push(ownCamera(), camera('u1', 'Ana'), screenShare('u2', 'Bruno'));
    render(<VideoGrid layout="auto" pinned="u1|camera" onPin={vi.fn()} />);

    expect(screen.getByText('Ana está fixado na sua tela')).toBeInTheDocument();
  });

  it('fixar alguém não faz a apresentação sumir', async () => {
    // Ela desce para a faixa, de onde dá para fixá-la por sua vez.
    tracks.push(ownCamera(), camera('u1', 'Ana'), screenShare('u2', 'Bruno'));
    render(<VideoGrid layout="auto" pinned="u1|camera" onPin={vi.fn()} />);

    expect(screen.getByRole('button', { name: 'Fixar tela de Bruno' })).toBeInTheDocument();
  });

  it('dá para desafixar a partir do palco', async () => {
    const onPin = vi.fn();
    tracks.push(ownCamera(), camera('u1', 'Ana'), screenShare('u2', 'Bruno'));
    render(<VideoGrid layout="auto" pinned="u1|camera" onPin={onPin} />);

    await userEvent.click(screen.getByRole('button', { name: 'Desafixar Ana' }));
    expect(onPin).toHaveBeenCalledWith(null);
  });

  it('dá para fixar a apresentação', async () => {
    const onPin = vi.fn();
    tracks.push(ownCamera(), camera('u1', 'Ana'), screenShare('u2', 'Bruno'));
    render(<VideoGrid layout="auto" pinned="u1|camera" onPin={onPin} />);

    await userEvent.click(screen.getByRole('button', { name: 'Fixar tela de Bruno' }));
    expect(onPin).toHaveBeenCalledWith('u2|screen_share');
  });

  it('a apresentação fixada vai para o palco', () => {
    tracks.push(ownCamera(), camera('u1', 'Ana'), screenShare('u2', 'Bruno'));
    render(<VideoGrid layout="auto" pinned="u2|screen_share" onPin={vi.fn()} />);

    const palco = screen.getByTestId('stage');
    expect(palco.querySelector('video')).toHaveAttribute('data-source', 'screen_share');
  });

  it('não devolve a própria tela nem quando ela desce para a faixa', () => {
    // O espelho infinito vale igual em miniatura.
    tracks.push(ownCamera(), camera('u1', 'Ana'), ownScreenShare());
    render(<VideoGrid layout="auto" pinned="u1|camera" onPin={vi.fn()} />);

    expect(screen.getByText('Sua tela')).toBeInTheDocument();
    const videos = screen.getAllByTestId('participant-tile');
    expect(videos.some((t) => t.querySelector('video[data-source="screen_share"]'))).toBe(false);
  });

  it('no mosaico a apresentação não vira palco', () => {
    tracks.push(ownCamera(), camera('u1', 'Ana'), screenShare('u2', 'Bruno'));
    render(<VideoGrid layout="grid" pinned={null} onPin={vi.fn()} />);

    expect(screen.queryByTestId('stage')).not.toBeInTheDocument();
  });

  it('no destaque os outros somem da tela', () => {
    tracks.push(
      ownCamera(),
      camera('u1', 'Ana'),
      camera('u2', 'Bruno'),
      screenShare('u3', 'Carla'),
    );
    render(<VideoGrid layout="spotlight" pinned={null} onPin={vi.fn()} />);

    expect(screen.getByTestId('stage')).toBeInTheDocument();
    // Só a miniatura própria sobra; Ana e Bruno saem de cena.
    expect(screen.getAllByTestId('participant-tile')).toHaveLength(1);
  });

  it('no destaque você vira miniatura, porque a faixa não existe', () => {
    tracks.push(ownCamera(), camera('u1', 'Ana'), screenShare('u2', 'Bruno'));
    render(<VideoGrid layout="spotlight" pinned={null} onPin={vi.fn()} />);

    expect(screen.getByTestId('self-pip')).toBeInTheDocument();
  });

  it('pede para fixar ao clicar no alfinete do tile', async () => {
    const onPin = vi.fn();
    tracks.push(ownCamera(), camera('u1', 'Ana'));
    render(<VideoGrid layout="auto" pinned={null} onPin={onPin} />);

    await userEvent.click(screen.getByRole('button', { name: 'Fixar Ana' }));
    expect(onPin).toHaveBeenCalledWith('u1|camera');
  });

  it('o alfinete aparece em tela de toque, que não tem mouse para revelá-lo', () => {
    // jsdom não aplica CSS: o que dá para provar é a regra que o navegador
    // vai aplicar quando não houver hover.
    tracks.push(ownCamera(), camera('u1', 'Ana'));
    render(<VideoGrid layout="auto" pinned={null} onPin={vi.fn()} />);

    const pin = screen.getByRole('button', { name: 'Fixar Ana' });
    expect(pin).toHaveClass(
      'opacity-0',
      'group-hover:opacity-100',
      '[@media(hover:none)]:opacity-100',
    );
  });

  it('o alfinete tem alvo de dedo, e não de cursor', () => {
    tracks.push(ownCamera(), camera('u1', 'Ana'));
    render(<VideoGrid layout="auto" pinned={null} onPin={vi.fn()} />);

    expect(screen.getByRole('button', { name: 'Fixar Ana' })).toHaveClass('h-10', 'w-10');
  });

  it('o alfinete aparece também para quem chega nele pelo teclado', () => {
    tracks.push(ownCamera(), camera('u1', 'Ana'));
    render(<VideoGrid layout="auto" pinned={null} onPin={vi.fn()} />);

    expect(screen.getByRole('button', { name: 'Fixar Ana' })).toHaveClass(
      'focus-visible:opacity-100',
    );
  });

  it('não devolve a sua própria tela para você', async () => {
    tracks.push(ownCamera(), camera('u1', 'Ana'), ownScreenShare());
    render(<VideoGrid layout="auto" pinned={null} onPin={vi.fn()} />);

    const palco = screen.getByTestId('stage');
    expect(palco.querySelector('video')).toBeNull();
    expect(screen.getByText('Você está apresentando')).toBeInTheDocument();
  });

  it('oferece parar de apresentar no lugar da própria tela', async () => {
    tracks.push(ownCamera(), camera('u1', 'Ana'), ownScreenShare());
    render(<VideoGrid layout="auto" pinned={null} onPin={vi.fn()} />);

    await userEvent.click(screen.getByRole('button', { name: 'Parar apresentação' }));
    expect(setScreenShareEnabled).toHaveBeenCalledWith(false);
  });

  it('explica por que a própria tela não aparece', () => {
    tracks.push(ownCamera(), ownScreenShare());
    render(<VideoGrid layout="auto" pinned={null} onPin={vi.fn()} />);

    expect(screen.getByText(/espelho infinito/)).toBeInTheDocument();
  });

  it('mostra a própria tela para quem insiste, assumindo o espelho', async () => {
    tracks.push(ownCamera(), camera('u1', 'Ana'), ownScreenShare());
    render(<VideoGrid layout="auto" pinned={null} onPin={vi.fn()} />);

    await userEvent.click(screen.getByRole('button', { name: 'Mostrar minha tela mesmo assim' }));

    const palco = screen.getByTestId('stage');
    expect(palco.querySelector('video')).toHaveAttribute('data-source', 'screen_share');
  });

  it('mostra normalmente a tela de outra pessoa', () => {
    tracks.push(ownCamera(), screenShare('u2', 'Bruno'));
    render(<VideoGrid layout="auto" pinned={null} onPin={vi.fn()} />);

    const palco = screen.getByTestId('stage');
    expect(palco.querySelector('video')).toHaveAttribute('data-source', 'screen_share');
    expect(screen.queryByText('Você está apresentando')).not.toBeInTheDocument();
  });

  it('não renderiza vídeo para placeholder, mas mantém a pessoa na grade', () => {
    tracks.push(ownCamera(), camera('u1', 'Ana'), placeholder('u2', 'Bruno'));
    render(<VideoGrid layout="auto" pinned={null} onPin={vi.fn()} />);

    // Ana e Bruno na grade + a miniatura própria. Bruno sem vídeo, com avatar.
    expect(screen.getAllByTestId('participant-tile')).toHaveLength(3);
    expect(document.querySelector('video[data-identity="u2"]')).toBeNull();
    expect(screen.getByText('B')).toBeInTheDocument();
  });

  // Quem entra com a câmera desligada não publica faixa nenhuma. A grade era
  // montada só a partir das faixas, então a pessoa sumia da tela — e, sem
  // outras câmeras, o mosaico ainda anunciava que você estava sozinho.
  it('mostra quem está na sala sem câmera em vez de dizer que você está sozinho', () => {
    tracks.push(ownCamera());
    extraPeople.push(person('u2', 'Bruno'));
    render(<VideoGrid layout="auto" pinned={null} onPin={vi.fn()} />);

    expect(screen.queryByText(/Você é a única pessoa aqui/)).not.toBeInTheDocument();
    expect(screen.getByText('Bruno')).toBeInTheDocument();
    // Bruno na grade + a própria câmera como miniatura.
    expect(screen.getAllByTestId('participant-tile')).toHaveLength(2);
  });

  it('usa as iniciais de quem está sem câmera', () => {
    tracks.push(ownCamera());
    extraPeople.push(person('u2', 'Bruno Silva'));
    render(<VideoGrid layout="auto" pinned={null} onPin={vi.fn()} />);

    expect(screen.getByText('BS')).toBeInTheDocument();
  });

  it('troca o vídeo pelo avatar quando a pessoa desliga a câmera', () => {
    const ana = camera('u1', 'Ana');
    ana.publication = { isMuted: true };
    tracks.push(ownCamera(), ana);
    render(<VideoGrid layout="auto" pinned={null} onPin={vi.fn()} />);

    expect(document.querySelector('video[data-identity="u1"]')).toBeNull();
    expect(screen.getByText('A')).toBeInTheDocument();
  });

  it('não dá tile ao observador invisível, que não publica nada', () => {
    tracks.push(camera('u1', 'Ana'));
    extraPeople.push({ ...person('fiscal', 'Fiscal'), permissions: { canPublish: false } });
    render(<VideoGrid layout="auto" pinned={null} onPin={vi.fn()} />);

    expect(screen.queryByText('Fiscal')).not.toBeInTheDocument();
    // Ana na grade + a sua miniatura; o observador não ocupa lugar.
    expect(screen.getAllByTestId('participant-tile')).toHaveLength(2);
  });

  it('dá para fixar quem está sem câmera', () => {
    tracks.push(ownCamera());
    extraPeople.push(person('u2', 'Bruno'));
    render(<VideoGrid layout="auto" pinned="u2|camera" onPin={vi.fn()} />);

    expect(screen.getByTestId('stage')).toBeInTheDocument();
    expect(screen.getByText('Bruno está fixado na sua tela')).toBeInTheDocument();
  });

  it('sem câmera você continua na grade, como avatar', () => {
    tracks.push(camera('u1', 'Ana'));
    render(<VideoGrid layout="auto" pinned={null} onPin={vi.fn()} />);

    // Ana e você, lado a lado — sem vídeo o seu lugar vira as suas iniciais.
    expect(within(screen.getByTestId('grid')).getAllByTestId('participant-tile')).toHaveLength(2);
  });
});
