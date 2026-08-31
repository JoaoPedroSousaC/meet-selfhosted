export type Layout = 'auto' | 'grid' | 'spotlight';

export const LAYOUTS: Array<{ value: Layout; title: string; description: string }> = [
  {
    value: 'auto',
    title: 'Automático',
    description: 'Muda sozinho quando alguém apresenta',
  },
  { value: 'grid', title: 'Mosaico', description: 'Todos do mesmo tamanho' },
  { value: 'spotlight', title: 'Destaque', description: 'Só quem está fixado ou apresentando' },
];
