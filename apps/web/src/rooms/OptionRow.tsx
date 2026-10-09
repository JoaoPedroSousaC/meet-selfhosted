import type { JSX, ReactNode } from 'react';
import { CheckIcon } from './icons';

/**
 * `menu` é o menu suspenso do navegador; `sheet` é o painel que sobe da parte
 * de baixo no celular. As opções são as mesmas — muda o tamanho do alvo, que
 * no dedo precisa de 52px, e o papel: num menu são itens de menu, num painel
 * são opções de rádio.
 */
export type OptionsMode = 'menu' | 'sheet';

/**
 * Título de uma seção (Microfone, Saída de som…). Fica escondido do leitor de
 * tela porque o grupo logo abaixo já leva o mesmo nome — lido duas vezes, só
 * atrasaria quem navega por voz.
 */
export function SectionHeading({
  mode,
  icon,
  children,
}: {
  mode: OptionsMode;
  icon?: ReactNode;
  children: ReactNode;
}): JSX.Element {
  return (
    <div
      aria-hidden="true"
      className={`flex items-center gap-2.5 text-xs font-semibold tracking-[0.05em] text-[#9aa0a6] uppercase ${
        mode === 'sheet' ? 'px-5 pt-3.5 pb-1.5' : 'px-4 pt-3 pb-1.5'
      }`}
    >
      {icon}
      {children}
    </div>
  );
}

type OptionRowProps = {
  mode: OptionsMode;
  checked: boolean;
  /** É o nome acessível: o ✓ é redundante com aria-checked. */
  label: string;
  description?: string;
  onSelect: () => void;
};

/** Uma escolha entre várias, com o ✓ na frente da que está valendo. */
export function OptionRow({
  mode,
  checked,
  label,
  description,
  onSelect,
}: OptionRowProps): JSX.Element {
  const sheet = mode === 'sheet';

  return (
    <button
      type="button"
      role={sheet ? 'radio' : 'menuitemradio'}
      aria-checked={checked}
      aria-label={label}
      onClick={onSelect}
      className={`flex w-full items-center text-left text-[#e8eaed] transition hover:bg-white/[0.06] focus-visible:bg-white/10 focus-visible:ring-2 focus-visible:ring-[#8ab4f8] focus-visible:outline-none focus-visible:ring-inset ${
        sheet ? 'min-h-[52px] gap-3.5 px-5 py-1.5 text-[15px]' : 'min-h-11 gap-3 px-4 py-2 text-sm'
      } ${checked ? 'bg-[#8ab4f8]/12' : ''}`}
    >
      <span
        aria-hidden="true"
        className={`flex shrink-0 items-center justify-center text-[#8ab4f8] ${
          sheet ? 'h-[22px] w-[22px]' : 'h-5 w-5'
        }`}
      >
        {checked && <CheckIcon className={sheet ? 'h-5 w-5' : 'h-[18px] w-[18px]'} />}
      </span>
      {/* Quebra em duas linhas em vez de truncar: nome de placa de som é
          longo, e "Áudio interno Estéreo analó…" não diz qual é. */}
      <span aria-hidden="true" className="min-w-0">
        <span className="block break-words">{label}</span>
        {description && (
          <span className={`mt-px block text-[#9aa0a6] ${sheet ? 'text-[12.5px]' : 'text-xs'}`}>
            {description}
          </span>
        )}
      </span>
    </button>
  );
}
