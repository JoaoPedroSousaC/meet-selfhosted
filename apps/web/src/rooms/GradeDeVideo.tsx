import type { JSX } from 'react';
import { Track } from 'livekit-client';
import { useTracks, VideoTrack } from '@livekit/components-react';

export function GradeDeVideo(): JSX.Element {
  const tracks = useTracks([Track.Source.Camera, Track.Source.ScreenShare], {
    onlySubscribed: false,
  });

  if (tracks.length === 0) {
    return <p className="p-8 text-slate-400">Ninguém com câmera ligada ainda.</p>;
  }

  return (
    <div className="grid grid-cols-1 gap-2 p-2 sm:grid-cols-2 lg:grid-cols-3">
      {tracks.map((trackRef) => (
        <div
          key={`${trackRef.participant.identity}-${trackRef.source}`}
          className="relative aspect-video overflow-hidden rounded bg-slate-900"
          data-testid="tile-participante"
        >
          <VideoTrack trackRef={trackRef} className="h-full w-full object-cover" />
          <span className="absolute bottom-1 left-2 text-xs text-white/90">
            {trackRef.participant.name || trackRef.participant.identity}
          </span>
        </div>
      ))}
    </div>
  );
}
