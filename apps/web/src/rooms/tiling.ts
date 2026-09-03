/** Proporção de uma câmera: é o formato que o tile quer ter. */
const TARGET_ASPECT = 16 / 9;

/**
 * Quantas colunas para `count` pessoas numa área de `width` x `height`.
 *
 * Contar só pessoas — a raiz quadrada que estava aqui antes — ignora o formato
 * da tela: no celular em pé duas pessoas viravam duas colunas, cada tile uma
 * tira achatada. A conta certa distribui as pessoas de modo que cada tile fique
 * o mais perto possível de 16:9, e sai de uma identidade simples: com `c`
 * colunas e `count/c` linhas, o tile mede (W/c) x (H·c/count), cuja proporção
 * iguala o alvo quando c = raiz(count · proporção da área / alvo).
 *
 * Arredondar para cima em vez de para o mais próximo é o que faz três pessoas
 * numa tela bem larga caberem numa linha só, como no Meet.
 */
export function tileColumns(count: number, width: number, height: number): number {
  if (count <= 1) return 1;

  // Antes da primeira medida a área vem zerada: aí o alvo é a única referência,
  // e a conta degenera na raiz quadrada — o mosaico quadrado de sempre.
  const aspect = width > 0 && height > 0 ? width / height : TARGET_ASPECT;
  const ideal = Math.sqrt((count * aspect) / TARGET_ASPECT);

  // A folga absorve o erro de ponto flutuante: sem ela, quatro pessoas numa
  // tela 16:9 dão 2.0000000001 e ganham uma terceira coluna vazia.
  return Math.min(count, Math.max(1, Math.ceil(ideal - 1e-9)));
}
