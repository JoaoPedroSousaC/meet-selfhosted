export type Layout = 'automatico' | 'mosaico' | 'destaque';

export const LAYOUTS: Array<{ valor: Layout; titulo: string; descricao: string }> = [
  {
    valor: 'automatico',
    titulo: 'Automático',
    descricao: 'Muda sozinho quando alguém apresenta',
  },
  { valor: 'mosaico', titulo: 'Mosaico', descricao: 'Todos do mesmo tamanho' },
  { valor: 'destaque', titulo: 'Destaque', descricao: 'Só quem está fixado ou apresentando' },
];
