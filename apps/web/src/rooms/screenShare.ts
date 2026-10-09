import type { ScreenShareCaptureOptions } from 'livekit-client';
import { screenShareResolution } from './mediaOptions';
import type { PresentRequest } from './PresentMenu';

/**
 * Se este navegador sabe capturar a tela. Os de celular — Safari do iPhone,
 * Chrome do Android — não têm getDisplayMedia, e um botão de Apresentar ali
 * só serviria para dar erro.
 */
export function canShareScreen(): boolean {
  return typeof navigator.mediaDevices?.getDisplayMedia === 'function';
}

/** O que pedir ao navegador ao apresentar a superfície escolhida. */
export function screenShareOptions({
  surface,
  withAudio,
}: PresentRequest): ScreenShareCaptureOptions {
  return {
    // displaySurface é uma dica: abre o diálogo do navegador já na aba certa,
    // mas a escolha final continua sendo de quem compartilha.
    video: { displaySurface: surface },
    // Declarado em vez de herdado: o padrão do navegador é 1080 — e 1080
    // fixo reamostra a imagem de quem tem monitor maior. Aqui vai a
    // resolução real da tela do apresentador.
    resolution: screenShareResolution(),
    audio: withAudio,
    systemAudio: withAudio ? 'include' : 'exclude',
    contentHint: surface === 'browser' ? 'motion' : 'detail',
    // Tira a própria aba do seletor: compartilhá-la seria escolher o espelho
    // infinito de propósito. Compartilhar o monitor inteiro ainda inclui o
    // app — para esse caso, o palco mostra o aviso no lugar do vídeo.
    selfBrowserSurface: 'exclude',
  };
}
