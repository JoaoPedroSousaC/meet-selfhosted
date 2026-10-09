import { useEffect, useId, useRef, useState, type JSX, type ReactNode } from 'react';
import { useLocalParticipant, useMediaDeviceSelect } from '@livekit/components-react';
import { facingOf, type CameraFacing, type Facing } from './cameraFacing';
import { DeviceOptions, MicSection, OutputSection } from './DeviceSelector';
import {
  BackIcon,
  CameraIcon,
  ChevronRightIcon,
  CloseIcon,
  LayoutIcon,
  PeopleIcon,
  ScreenIcon,
} from './icons';
import { LAYOUTS, type Layout } from './layout';
import { LayoutOptions } from './LayoutSelector';
import { SectionHeading } from './OptionRow';
import { canShareScreen, screenShareOptions } from './screenShare';

type Props = {
  onClose: () => void;
  layout: Layout;
  onLayoutChange: (layout: Layout) => void;
  peopleCount: number;
  onOpenPeople: () => void;
  camera: CameraFacing;
  onSwitchCamera: (facing: Facing) => void;
};

const ROW =
  'flex min-h-[52px] w-full items-center gap-3.5 px-5 text-left text-[15px] text-[#e8eaed] transition hover:bg-white/[0.06] focus-visible:bg-white/10 focus-visible:ring-2 focus-visible:ring-[#8ab4f8] focus-visible:outline-none focus-visible:ring-inset';

const ICON_BUTTON =
  'flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[#9aa0a6] transition hover:bg-[#3c4043] hover:text-[#e8eaed] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8ab4f8]';

/** Uma linha que leva a outro lugar: o valor atual à direita, e a seta. */
function NavRow({
  icon,
  label,
  value,
  onClick,
}: {
  icon: ReactNode;
  label: string;
  value?: string;
  onClick: () => void;
}): JSX.Element {
  return (
    <button
      type="button"
      aria-label={value ? `${label}, ${value}` : label}
      onClick={onClick}
      className={ROW}
    >
      <span aria-hidden="true" className="text-[#9aa0a6]">
        {icon}
      </span>
      <span aria-hidden="true">{label}</span>
      {value && (
        <span aria-hidden="true" className="ml-auto text-sm text-[#9aa0a6]">
          {value}
        </span>
      )}
      <ChevronRightIcon className={`h-5 w-5 text-[#9aa0a6] ${value ? '' : 'ml-auto'}`} />
    </button>
  );
}

/**
 * No celular a câmera é frontal ou traseira, e é assim que se pergunta: um
 * controle de dois lados, em vez de uma lista com "Câmera Traseira Dupla
 * Grande-Angular" e companhia.
 *
 * A lista volta quando há mais de uma câmera que não é nem frontal nem
 * traseira — webcams numa janela estreita de computador —, ou quando o
 * aparelho não tem as duas: aí não há lado a escolher, só aparelho.
 */
function CameraSection({
  camera,
  onSwitch,
}: {
  camera: CameraFacing;
  onSwitch: (facing: Facing) => void;
}): JSX.Element | null {
  const { devices } = useMediaDeviceSelect({ kind: 'videoinput' });
  if (devices.length === 0) return null;

  const others = devices.filter((d) => facingOf(d) === null);
  const bySide = camera.canFlip && others.length <= 1;

  return (
    <>
      <SectionHeading mode="sheet" icon={<CameraIcon className="h-4 w-4" />}>
        Câmera
      </SectionHeading>
      {bySide ? (
        <>
          <div
            role="group"
            aria-label="Câmera"
            className="mx-5 mt-1 mb-1.5 grid grid-cols-2 gap-1 rounded-[14px] bg-[#202124] p-1"
          >
            {(['user', 'environment'] as const).map((side) => {
              const on = camera.facing === side;
              return (
                <button
                  key={side}
                  type="button"
                  aria-pressed={on}
                  // Virar reinicia a track da câmera: desligada, não há track.
                  disabled={!camera.cameraOn}
                  onClick={() => {
                    if (!on) onSwitch(side);
                  }}
                  className={`min-h-11 rounded-[10px] text-[14.5px] transition focus-visible:ring-2 focus-visible:ring-[#8ab4f8] focus-visible:outline-none disabled:opacity-50 ${
                    on ? 'bg-[#3c4043] text-[#e8eaed]' : 'text-[#9aa0a6]'
                  }`}
                >
                  {side === 'user' ? 'Frontal' : 'Traseira'}
                </button>
              );
            })}
          </div>
          {!camera.cameraOn && (
            <p className="px-5 pb-1 text-[13px] text-[#9aa0a6]">Ligue a câmera para trocar</p>
          )}
        </>
      ) : (
        <DeviceOptions kind="videoinput" label="Câmera" mode="sheet" />
      )}
    </>
  );
}

/**
 * Painel que sobe da parte de baixo da tela, no celular: é onde moram a troca
 * de microfone, câmera e saída de som, o layout e a lista de pessoas. Na
 * barra de baixo eles não cabiam — com nove botões ela estourava a largura, e
 * a solução antiga era esconder as setinhas de aparelho, o que deixava o
 * celular sem como trocar microfone e câmera.
 */
export function OptionsSheet({
  onClose,
  layout,
  onLayoutChange,
  peopleCount,
  onOpenPeople,
  camera,
  onSwitchCamera,
}: Props): JSX.Element {
  const [view, setView] = useState<'main' | 'layout'>('main');
  const sheet = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const { isScreenShareEnabled, localParticipant } = useLocalParticipant();
  const close = useRef(onClose);
  close.current = onClose;

  // Quem abriu é para onde o foco volta: dois botões abrem este painel (o de
  // mais opções e o de som, no topo), e cair no começo da página faria quem
  // navega por teclado ou leitor de tela perder o lugar.
  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    return () => opener?.focus();
  }, []);

  // O foco entra no painel ao abrir e a cada troca de tela dentro dele: a
  // linha que levou às opções de layout some junto com a tela de antes.
  useEffect(() => {
    sheet.current?.focus();
  }, [view]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent): void {
      if (e.key === 'Escape') close.current();
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, []);

  const layoutTitle = LAYOUTS.find((o) => o.value === layout)?.title ?? '';

  return (
    <>
      {/* O fundo não é botão: teclado e leitor de tela fecham pelo X ou pelo
          Escape, e um segundo "Fechar" do tamanho da tela só repetiria o X. */}
      <div
        data-testid="fundo-do-painel"
        aria-hidden="true"
        onClick={onClose}
        className="fixed inset-0 z-40 bg-black/55"
      />
      <div
        ref={sheet}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="scroll-slim fixed inset-x-0 bottom-0 z-50 max-h-[80%] overflow-y-auto rounded-t-[20px] bg-[#2d2e31] pt-2 pb-[calc(28px+env(safe-area-inset-bottom))] text-[#e8eaed] shadow-[0_-12px_32px_rgba(0,0,0,0.45)] focus:outline-none"
      >
        <div aria-hidden="true" className="mx-auto mb-1 h-1 w-9 rounded-full bg-[#5f6368]" />

        {view === 'main' ? (
          <>
            <div className="flex items-center justify-between pr-2 pl-5">
              <h2 id={titleId} className="text-[17px] font-medium">
                Áudio e vídeo
              </h2>
              <button
                type="button"
                aria-label="Fechar opções"
                onClick={onClose}
                className={ICON_BUTTON}
              >
                <CloseIcon className="h-[22px] w-[22px]" />
              </button>
            </div>

            <MicSection mode="sheet" />
            <CameraSection camera={camera} onSwitch={onSwitchCamera} />
            <OutputSection mode="sheet" />

            <div className="mt-2.5 mb-1 h-px bg-[#3c4043]" />
            <NavRow
              icon={<LayoutIcon className="h-[22px] w-[22px]" />}
              label="Layout"
              value={layoutTitle}
              onClick={() => setView('layout')}
            />
            <NavRow
              icon={<PeopleIcon className="h-[22px] w-[22px]" />}
              label="Pessoas"
              value={String(peopleCount)}
              onClick={() => {
                onClose();
                onOpenPeople();
              }}
            />
            {/* Só onde o navegador captura a tela: no celular não captura, mas
                uma janela estreita de computador também cai neste layout, e
                lá apresentar não pode sumir. O diálogo do navegador é quem
                escolhe o que mostrar; a superfície aqui é só a sugestão. */}
            {(canShareScreen() || isScreenShareEnabled) && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  void (isScreenShareEnabled
                    ? localParticipant.setScreenShareEnabled(false)
                    : localParticipant.setScreenShareEnabled(
                        true,
                        screenShareOptions({ surface: 'monitor', withAudio: false }),
                      ));
                }}
                className={ROW}
              >
                <ScreenIcon className="h-[22px] w-[22px] text-[#9aa0a6]" />
                {isScreenShareEnabled ? 'Parar de apresentar' : 'Apresentar agora'}
              </button>
            )}
          </>
        ) : (
          <>
            <div className="flex items-center gap-1 pr-5 pl-2">
              <button
                type="button"
                aria-label="Voltar"
                onClick={() => setView('main')}
                className={ICON_BUTTON}
              >
                <BackIcon className="h-[22px] w-[22px]" />
              </button>
              <h2 id={titleId} className="text-[17px] font-medium">
                Layout
              </h2>
            </div>
            <LayoutOptions
              layout={layout}
              mode="sheet"
              onChange={(next) => {
                onLayoutChange(next);
                onClose();
              }}
            />
          </>
        )}
      </div>
    </>
  );
}
