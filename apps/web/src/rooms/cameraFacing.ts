import { useState } from 'react';
import { Track } from 'livekit-client';
import { useLocalParticipant, useMediaDeviceSelect } from '@livekit/components-react';

export type Facing = 'user' | 'environment';

// Os nomes que os celulares dão às câmeras: "Câmera Frontal"/"Back Camera" no
// iPhone (o idioma acompanha o sistema), "camera2 1, facing front" no Chrome
// do Android, "Camera 0, Facing back" no Firefox.
const FRONT = /\b(front|frontal|user|selfie)\b/i;
const BACK = /\b(back|rear|traseira|environment)\b/i;

function facingOfLabel(label: string): Facing | null {
  if (FRONT.test(label)) return 'user';
  if (BACK.test(label)) return 'environment';
  return null;
}

function asFacing(value: unknown): Facing | null {
  return value === 'user' || value === 'environment' ? value : null;
}

/**
 * Para que lado a câmera aponta, quando dá para saber. Não existe propriedade
 * que todo navegador preencha: o Chrome declara nas capacidades do aparelho, os
 * outros só no nome. Webcam de computador não aponta para lado nenhum — e aí a
 * resposta é null, em vez de chutar "frontal".
 */
export function facingOf(device: MediaDeviceInfo): Facing | null {
  const capabilities =
    'getCapabilities' in device ? (device as InputDeviceInfo).getCapabilities() : undefined;
  const declared = capabilities?.facingMode ?? [];
  if (declared.includes('user')) return 'user';
  if (declared.includes('environment')) return 'environment';
  return facingOfLabel(device.label);
}

function facingOfTrack(track: MediaStreamTrack): Facing | null {
  return asFacing(track.getSettings().facingMode) ?? facingOfLabel(track.label);
}

export type CameraFacing = {
  /** Há câmera frontal e traseira: o caso do celular, e só dele. */
  canFlip: boolean;
  facing: Facing;
  /** Virar reinicia a track da câmera; sem ela no ar, não há o que virar. */
  cameraOn: boolean;
  /** Resolve com o lado que o navegador entregou de fato. */
  switchTo: (next: Facing) => Promise<Facing>;
};

/**
 * Frontal ou traseira, do jeito do celular: em vez de escolher um aparelho da
 * lista — lá eles têm nomes como "Câmera Traseira Dupla Grande-Angular" —, pede
 * o lado e deixa o navegador achar a câmera.
 *
 * A troca reinicia a mesma track (restartTrack), então quem está do outro lado
 * não vê a pessoa sair e voltar da reunião.
 */
export function useCameraFacing(): CameraFacing {
  const { localParticipant, isCameraEnabled } = useLocalParticipant();
  const { devices } = useMediaDeviceSelect({ kind: 'videoinput' });
  const track = localParticipant.getTrackPublication(Track.Source.Camera)?.videoTrack;
  const live = track?.mediaStreamTrack;

  // O lado escolhido vale para a track em que foi escolhido. Se ela for
  // trocada por outro caminho — a lista de câmeras, desligar e religar —, o
  // que vale é o que a track nova diz.
  const [chosen, setChosen] = useState<{ facing: Facing; on: MediaStreamTrack } | null>(null);
  const facing =
    (chosen && chosen.on === live ? chosen.facing : null) ??
    (live ? facingOfTrack(live) : null) ??
    'user';

  const sides = devices.map(facingOf);
  const canFlip = sides.includes('user') && sides.includes('environment');
  const cameraOn = isCameraEnabled && track !== undefined;

  async function switchTo(next: Facing): Promise<Facing> {
    if (!cameraOn || !track) return facing;

    const before = facing;
    // Otimista: o botão já mostra o lado novo enquanto a câmera reinicia, o
    // que leva meio segundo num celular.
    setChosen({ facing: next, on: track.mediaStreamTrack });
    try {
      await track.restartTrack({ facingMode: next });
    } catch (e) {
      setChosen({ facing: before, on: track.mediaStreamTrack });
      throw e;
    }

    // facingMode é preferência, não exigência: num aparelho sem câmera
    // traseira o navegador devolve a frontal de novo, sem erro. Vale o que
    // veio, não o que foi pedido.
    const actual = facingOfTrack(track.mediaStreamTrack) ?? next;
    setChosen({ facing: actual, on: track.mediaStreamTrack });
    return actual;
  }

  return { canFlip, facing, cameraOn, switchTo };
}
