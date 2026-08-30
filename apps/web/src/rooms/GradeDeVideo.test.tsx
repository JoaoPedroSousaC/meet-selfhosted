import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Track } from 'livekit-client';
import { GradeDeVideo } from './GradeDeVideo';

type Ref = {
  participant: { identity: string; name: string; attributes?: Record<string, string> };
  source: string;
  // Placeholder (participante sem nada publicado) não tem publication.
  publication?: object;
};
const tracks: Ref[] = [];

vi.mock('@livekit/components-react', () => ({
  useTracks: () => tracks,
  isTrackReference: (r: Ref) => r.publication !== undefined,
  VideoTrack: ({ trackRef }: { trackRef: Ref }) => (
    <video data-source={trackRef.source} data-identity={trackRef.participant.identity} />
  ),
}));

function camera(identity: string, name: string): Ref {
  return { participant: { identity, name }, source: Track.Source.Camera, publication: {} };
}
function tela(identity: string, name: string): Ref {
  return { participant: { identity, name }, source: Track.Source.ScreenShare, publication: {} };
}
function placeholder(identity: string, name: string): Ref {
  return { participant: { identity, name }, source: Track.Source.Camera };
}

beforeEach(() => {
  tracks.length = 0;
});

describe('GradeDeVideo', () => {
  it('avisa quando ninguém publica vídeo', () => {
    render(<GradeDeVideo />);
    expect(screen.getByText(/Ninguém com câmera ligada/)).toBeInTheDocument();
  });

  it('mostra uma grade quando só há câmeras', () => {
    tracks.push(camera('u1', 'Ana'), camera('u2', 'Bruno'));
    render(<GradeDeVideo />);
    expect(screen.getAllByTestId('tile-participante')).toHaveLength(2);
    expect(screen.queryByTestId('palco')).not.toBeInTheDocument();
  });

  it('promove a tela compartilhada a palco', () => {
    tracks.push(camera('u1', 'Ana'), tela('u2', 'Bruno'), camera('u2', 'Bruno'));
    render(<GradeDeVideo />);

    const palco = screen.getByTestId('palco');
    expect(palco).toBeInTheDocument();
    expect(palco.querySelector('video')).toHaveAttribute('data-source', 'screen_share');
    // As cameras continuam visiveis na faixa, incluindo a de quem compartilha.
    expect(screen.getAllByTestId('tile-participante')).toHaveLength(2);
  });

  it('marca quem está com a mão levantada', () => {
    tracks.push({
      participant: { identity: 'u1', name: 'Ana', attributes: { maoLevantada: '1' } },
      source: Track.Source.Camera,
      publication: {},
    });
    render(<GradeDeVideo />);
    expect(screen.getByLabelText('Ana levantou a mão')).toBeInTheDocument();
  });

  it('descarta placeholders de quem não publicou nada', () => {
    // useTracks devolve placeholders para participantes sem track; o
    // VideoTrack não sabe renderizá-los.
    tracks.push(camera('u1', 'Ana'), placeholder('u2', 'Bruno'));
    render(<GradeDeVideo />);
    expect(screen.getAllByTestId('tile-participante')).toHaveLength(1);
  });

  it('identifica quem está compartilhando', () => {
    tracks.push(tela('u2', 'Bruno'));
    render(<GradeDeVideo />);
    expect(screen.getByText('Bruno está compartilhando a tela')).toBeInTheDocument();
  });
});
