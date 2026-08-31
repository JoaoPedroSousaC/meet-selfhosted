import {
  ScreenSharePresets,
  VideoPresets,
  type RoomOptions,
  type VideoEncoding,
  type VideoResolution,
} from 'livekit-client';
import type { SelectedDevices } from './PreJoin';

/** Apresentação é texto parado: nitidez importa mais que fluidez para ler código. */
const SCREEN_SHARE_FPS = 15;

/**
 * Teto de captura da apresentação. Acima disto (4K, ultrawide) o custo de
 * codificar cresce mais rápido que a legibilidade — 1440p já cobre monitor
 * comum e notebook retina sem redimensionar nada.
 */
const SCREEN_SHARE_MAX_WIDTH = 2560;

/**
 * Encoding da apresentação: 5 Mbps é o que sustenta 1440p com texto nítido
 * enquanto alguém rola a tela. Em conteúdo parado quase nada é gasto — o
 * codificador só manda o que mudou —, então o teto alto não custa banda à toa.
 *
 * priority alta porque câmera e tela disputam a mesma subida: com a fila
 * empatada, o navegador degrada as duas; declarando a preferência, ele
 * sacrifica a câmera e mantém a apresentação legível.
 */
export const SCREEN_SHARE_ENCODING: VideoEncoding = {
  maxBitrate: 5_000_000,
  maxFramerate: SCREEN_SHARE_FPS,
  priority: 'high',
};

/**
 * Resolução de captura da apresentação: a da tela de quem apresenta, em pixels
 * reais.
 *
 * Fixar 1080p aqui era a causa da tela "sem definição": num monitor 1440p ou
 * num notebook retina, o navegador reduzia a imagem antes de codificar, e
 * quem assistia recebia texto já reamostrado. Pedir a resolução nativa evita
 * esse redimensionamento — a imagem chega do jeito que o apresentador vê.
 *
 * Largura 0 é "sem limite" para o LiveKit, que é o comportamento certo caso o
 * navegador não saiba dizer o tamanho da tela.
 */
export function screenShareResolution(): VideoResolution {
  const density = window.devicePixelRatio || 1;
  const width = Math.round(window.screen.width * density);
  const height = Math.round(window.screen.height * density);
  const scale = width > SCREEN_SHARE_MAX_WIDTH ? SCREEN_SHARE_MAX_WIDTH / width : 1;

  return {
    width: Math.round(width * scale),
    height: Math.round(height * scale),
    frameRate: SCREEN_SHARE_FPS,
    aspectRatio: height > 0 ? width / height : undefined,
  };
}

/**
 * Configuração de mídia da sala.
 *
 * A adaptação a rede ruim não é escrita à mão — seria brigar com o controle de
 * congestionamento do WebRTC, que já reduz o envio sozinho. O que se configura
 * são os mecanismos que deixam essa adaptação acontecer bem:
 *
 * - **simulcast**: publica a mesma câmera em três qualidades ao mesmo tempo, e
 *   o SFU entrega a cada pessoa a camada que a conexão dela aguenta;
 * - **dynacast**: para de publicar as camadas que ninguém está assistindo,
 *   devolvendo banda de subida;
 * - **adaptiveStream**: do lado de quem assiste, pede qualidade menor para
 *   tiles pequenos ou fora da tela.
 *
 * Os dois últimos vêm desligados do SDK e precisam ser pedidos.
 */
export function buildRoomOptions(devices: SelectedDevices): RoomOptions {
  return {
    videoCaptureDefaults: {
      ...(devices.videoDeviceId ? { deviceId: devices.videoDeviceId } : {}),
      // Sem resolução explícita, o bitrate acaba derivado do que a câmera
      // resolver negociar — que costuma ser bem menos que isto.
      resolution: VideoPresets.h720.resolution,
    },
    audioCaptureDefaults: {
      ...(devices.audioDeviceId ? { deviceId: devices.audioDeviceId } : {}),
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
    },
    publishDefaults: {
      videoEncoding: VideoPresets.h720.encoding,
      // Camadas de queda: 180p e 360p. Quem está com a rede ruim recebe uma
      // delas em vez de travar tentando puxar 720p.
      videoSimulcastLayers: [VideoPresets.h180, VideoPresets.h360],
      simulcast: true,
      screenShareEncoding: SCREEN_SHARE_ENCODING,
      // Camadas de queda da apresentação. 720p no meio porque a queda direta
      // de nativo para 360p é o que faz o texto virar borrão assim que a rede
      // oscila: 360p é reserva de emergência, não o degrau seguinte.
      screenShareSimulcastLayers: [ScreenSharePresets.h360fps15, ScreenSharePresets.h720fps15],
      // dtx: não gasta banda no silêncio. red: manda pacote redundante, que é
      // o que segura a voz inteligível quando a rede começa a perder pacote.
      dtx: true,
      red: true,
    },
    // pixelDensity 'screen': o adaptiveStream pede a camada pelo tamanho do
    // elemento em CSS pixels, e o padrão do SDK ignora o devicePixelRatio até
    // 2x. Numa tela retina isso pedia metade dos pixels que o monitor tem —
    // 1080p esticado no dobro do tamanho, que é exatamente a aparência de
    // imagem "sem definição".
    adaptiveStream: { pixelDensity: 'screen' },
    dynacast: true,
  };
}
