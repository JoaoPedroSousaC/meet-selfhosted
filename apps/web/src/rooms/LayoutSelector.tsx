import type { JSX } from 'react';
import { LAYOUTS, type Layout } from './layout';
import { OptionRow, type OptionsMode } from './OptionRow';

type Props = {
  layout: Layout;
  onChange: (layout: Layout) => void;
  mode: OptionsMode;
};

/**
 * Os três modos da grade. Não têm mais botão próprio na barra — com ele a
 * barra do celular não cabia na tela —: no navegador ficam no menu de mais
 * opções, e no celular, no painel de opções.
 */
export function LayoutOptions({ layout, onChange, mode }: Props): JSX.Element {
  return (
    <div role={mode === 'sheet' ? 'radiogroup' : 'group'} aria-label="Layout">
      {LAYOUTS.map((o) => (
        <OptionRow
          key={o.value}
          mode={mode}
          checked={o.value === layout}
          label={o.title}
          description={o.description}
          onSelect={() => onChange(o.value)}
        />
      ))}
    </div>
  );
}
