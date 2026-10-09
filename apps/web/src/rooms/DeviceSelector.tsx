import type { JSX } from 'react';
import { Track } from 'livekit-client';
import {
  useLocalParticipant,
  useMediaDeviceSelect,
  useMultibandTrackVolume,
} from '@livekit/components-react';
import { MicIcon, SpeakerIcon } from './icons';
import { OptionRow, SectionHeading, type OptionsMode } from './OptionRow';
import { playTestSound } from './sounds';

/**
 * As peças da troca de aparelho sem sair da reunião, montadas em dois lugares:
 * no menu da setinha do navegador e no painel de opções do celular. O SDK
 * republica a track no mesmo publisher, então quem está do outro lado não vê a
 * pessoa sair e voltar.
 *
 * Escolher um aparelho não fecha nada: o medidor logo abaixo é o que diz se a
 * entrada nova está captando, e ele só serve com a lista ainda aberta.
 */
export function DeviceOptions({
  kind,
  label,
  mode,
}: {
  kind: MediaDeviceKind;
  label: string;
  mode: OptionsMode;
}): JSX.Element {
  const { devices, activeDeviceId, setActiveMediaDevice } = useMediaDeviceSelect({ kind });

  return (
    <div role={mode === 'sheet' ? 'radiogroup' : 'group'} aria-label={label}>
      {devices.map((d, i) => (
        <OptionRow
          key={d.deviceId}
          mode={mode}
          checked={d.deviceId === activeDeviceId}
          // Sem permissão concedida o navegador devolve label vazio.
          label={d.label || `Dispositivo ${i + 1}`}
          description={d.deviceId === 'default' ? 'Padrão do sistema' : undefined}
          onSelect={() => void setActiveMediaDevice(d.deviceId)}
        />
      ))}
    </div>
  );
}

/** Recuo do medidor e do botão de teste: alinhados ao nome, depois do ✓. */
function indent(mode: OptionsMode): string {
  return mode === 'sheet' ? 'pr-5 pl-14' : 'pr-4 pl-12';
}

/**
 * Quanto o microfone está captando agora. Escolher entrada às cegas é o
 * problema que ele resolve: fala-se uma frase e vê-se qual das entradas se
 * mexe. Só existe enquanto a lista está aberta — o analisador de áudio vive
 * com o componente, e ninguém precisa dele com a lista fechada.
 */
export function MicLevel({ mode }: { mode: OptionsMode }): JSX.Element {
  const { localParticipant, isMicrophoneEnabled } = useLocalParticipant();
  const track = localParticipant.getTrackPublication(Track.Source.Microphone)?.audioTrack;
  const [band = 0] = useMultibandTrackVolume(track, { bands: 1 });
  const level = Math.round(Math.min(1, Math.max(0, band)) * 100);

  // Com o microfone mudo o medidor só saberia desenhar silêncio, e silêncio
  // aqui parece defeito do aparelho escolhido. O convite explica o que fazer.
  if (!isMicrophoneEnabled) {
    return (
      <p className={`${indent(mode)} pt-1.5 pb-2.5 text-[13px] text-[#9aa0a6]`}>
        Ligue o microfone para testar
      </p>
    );
  }

  return (
    <div className={`flex items-center gap-3 ${indent(mode)} pt-2 pb-3`}>
      <div
        role="meter"
        aria-label="Nível do microfone"
        aria-valuenow={level}
        aria-valuemin={0}
        aria-valuemax={100}
        className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#5f6368]"
      >
        <div
          aria-hidden="true"
          style={{ width: `${level}%` }}
          className="h-full rounded-full bg-[#8ab4f8] transition-[width] duration-75"
        />
      </div>
      <span className="text-xs whitespace-nowrap text-[#9aa0a6]">fale para testar</span>
    </div>
  );
}

/** Microfone, com a lista e o medidor: a seção que abre os dois painéis. */
export function MicSection({ mode }: { mode: OptionsMode }): JSX.Element {
  return (
    <>
      <SectionHeading mode={mode} icon={<MicIcon className="h-4 w-4" />}>
        Microfone
      </SectionHeading>
      <DeviceOptions kind="audioinput" label="Microfone" mode={mode} />
      <MicLevel mode={mode} />
    </>
  );
}

/**
 * A saída de som fica junto do microfone, como no Meet: quem abre o áudio está
 * mexendo em áudio, e separar entrada de saída só faria procurar em dois
 * lugares.
 *
 * Sem aparelho listado não há o que trocar: é o caso do iPhone, do Safari e do
 * Firefox, que não deixam a página escolher alto-falante. Lá a seção some, em
 * vez de mostrar uma lista vazia.
 */
export function OutputSection({
  mode,
  withTest = false,
}: {
  mode: OptionsMode;
  withTest?: boolean;
}): JSX.Element | null {
  const { devices, activeDeviceId } = useMediaDeviceSelect({ kind: 'audiooutput' });
  if (devices.length === 0) return null;

  return (
    <>
      {/* No menu a saída vem logo abaixo do medidor, e o traço separa as duas
          listas; no painel do celular os títulos já fazem esse papel. */}
      {mode === 'menu' && <div role="separator" className="my-1.5 h-px bg-[#3c4043]" />}
      <SectionHeading mode={mode} icon={<SpeakerIcon className="h-4 w-4" />}>
        Saída de som
      </SectionHeading>
      <DeviceOptions kind="audiooutput" label="Saída de som" mode={mode} />
      {withTest && (
        <div className={`${indent(mode)} pt-1.5 pb-2.5`}>
          <button
            type="button"
            role={mode === 'menu' ? 'menuitem' : undefined}
            onClick={() => void playTestSound(activeDeviceId)}
            className="min-h-9 rounded-full border border-[#5f6368] px-3.5 text-[13px] text-[#8ab4f8] transition hover:bg-[#8ab4f8]/10 focus-visible:ring-2 focus-visible:ring-[#8ab4f8] focus-visible:outline-none"
          >
            Testar som
          </button>
        </div>
      )}
    </>
  );
}
