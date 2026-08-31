import { ScreenSharePresets, VideoPresets, type RoomOptions } from 'livekit-client';
import type { DispositivosEscolhidos } from './PreSala';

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
export function montarOpcoesDaSala(dispositivos: DispositivosEscolhidos): RoomOptions {
  return {
    videoCaptureDefaults: {
      ...(dispositivos.videoDeviceId ? { deviceId: dispositivos.videoDeviceId } : {}),
      // Sem resolução explícita, o bitrate acaba derivado do que a câmera
      // resolver negociar — que costuma ser bem menos que isto.
      resolution: VideoPresets.h720.resolution,
    },
    audioCaptureDefaults: {
      ...(dispositivos.audioDeviceId ? { deviceId: dispositivos.audioDeviceId } : {}),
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
      // Apresentação é texto parado: 1080p a 15 quadros (2,5 Mbps) lê melhor
      // que 720p a 30 — nitidez importa mais que fluidez para ler código.
      screenShareEncoding: ScreenSharePresets.h1080fps15.encoding,
      // Camada de queda da apresentação. Sem ela, quem está com a rede ruim
      // simplesmente não recebe a tela em vez de recebê-la menor.
      screenShareSimulcastLayers: [ScreenSharePresets.h360fps15],
      // dtx: não gasta banda no silêncio. red: manda pacote redundante, que é
      // o que segura a voz inteligível quando a rede começa a perder pacote.
      dtx: true,
      red: true,
    },
    adaptiveStream: true,
    dynacast: true,
  };
}
