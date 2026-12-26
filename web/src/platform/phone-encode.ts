// App (D-1084; the founder, 2026-12-25): some phones' H.264 encoder takes Full HD only lying down (the Galaxy M13:
// 1920 x 1080 yes, 1080 x 1920 no, at every setting). Such a phone is let in when it encodes 720 x 1280, and every
// export of it is that size. A phone that takes upright Full HD, and every computer, is asked nothing more.

import { LIMITS } from "../gen/domain";
import { CREATOR_VIDEO_BITRATE, VIDEO_ENCODE_LADDER, videoConfigFor } from "../workers/render/encoders";
import { limitTo720, phoneAllowed } from "./phone";

/** Whether the browser takes `config`; one that cannot be asked is a no. */
async function browserTakes(config: VideoEncoderConfig): Promise<boolean> {
  return (await VideoEncoder.isConfigSupported(config)).supported === true;
}

/** The gate's answer about the encoder: `fullHd` as it was read, or, on a phone that said no, whether it takes 720 x 1280. */
export async function orUpright720(fullHd: boolean, takes: (config: VideoEncoderConfig) => Promise<boolean> = browserTakes): Promise<boolean> {
  if (fullHd || !phoneAllowed()) {
    return fullHd;
  }
  const answers = await Promise.all(
    VIDEO_ENCODE_LADDER.map((entry) =>
      takes(videoConfigFor(entry, LIMITS.FREE_WIDTH, LIMITS.FREE_HEIGHT, CREATOR_VIDEO_BITRATE)).catch(() => false),
    ),
  );
  if (!answers.includes(true)) {
    return false;
  }
  limitTo720();
  return true;
}
