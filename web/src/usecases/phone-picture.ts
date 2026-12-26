// App (docs/app D-1089): the first picture of a chosen video, small, for Home and the work screen. The phone's own player
// draws it, and is let go of before any work on the video starts: this phone has no memory for two.

const WIDTH = 360;
/** Not the very first frame: many cameras start black. */
const AT_SECONDS = 0.3;
/** A video that shows nothing in this time goes on without a picture. */
const WAIT_MS = 4_000;

function when(video: HTMLVideoElement, event: string): Promise<void> {
  return new Promise((resolve, reject) => {
    video.addEventListener(event, () => { resolve(); }, { once: true });
    video.addEventListener("error", () => { reject(new Error("the phone cannot show it")); }, { once: true });
  });
}

async function draw(video: HTMLVideoElement): Promise<Blob | null> {
  await when(video, "loadeddata");
  const sought = when(video, "seeked");
  video.currentTime = Math.min(AT_SECONDS, video.duration / 2 || 0);
  await sought;
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = Math.max(1, Math.round((WIDTH * video.videoHeight) / Math.max(1, video.videoWidth)));
  canvas.getContext("2d")?.drawImage(video, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve) => { canvas.toBlob(resolve, "image/jpeg", 0.8); });
}

/** `null` when it cannot be shown: the screens have a place for that. */
export async function firstPicture(file: Blob): Promise<Blob | null> {
  const video = document.createElement("video");
  const url = URL.createObjectURL(file);
  let timer = 0;
  try {
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
    video.src = url;
    const late = new Promise<null>((resolve) => { timer = window.setTimeout(() => { resolve(null); }, WAIT_MS); });
    return await Promise.race([draw(video), late]);
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(url);
  }
}
