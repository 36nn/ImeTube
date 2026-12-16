export interface GeneratedVideoAssets {
  posterBlob: Blob;
  spriteBlob: Blob;
  durationSec: number;
  width: number;
  height: number;
  spriteCols: number;
  spriteRows: number;
  spriteIntervalSec: number;
  spriteThumbW: number;
  spriteThumbH: number;
  spriteFrameCount: number;
}

function seekVideoTo(video: HTMLVideoElement, timeSec: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const onSeeked = () => {
      cleanup();
      resolve();
    };
    const onErr = () => {
      cleanup();
      reject(new Error('Не удалось прочитать кадр видео'));
    };
    const cleanup = () => {
      video.removeEventListener('seeked', onSeeked);
      video.removeEventListener('error', onErr);
    };
    video.addEventListener('seeked', onSeeked);
    video.addEventListener('error', onErr);
    video.currentTime = timeSec;
  });
}

function canvasToJpegBlob(canvas: HTMLCanvasElement, quality = 0.86): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Не удалось сгенерировать JPEG'));
      },
      'image/jpeg',
      quality
    );
  });
}

export async function generatePosterAndSprite(
  file: File,
  options?: { skipPoster?: boolean }
): Promise<GeneratedVideoAssets> {
  const objectUrl = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  video.src = objectUrl;

  try {
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error('Превышено время чтения видеофайла')),
        20000
      );
      video.onloadedmetadata = () => {
        clearTimeout(timer);
        resolve();
      };
      video.onerror = () => {
        clearTimeout(timer);
        reject(new Error('Формат видео не поддерживается браузером'));
      };
    });

    const durationSec =
      Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 1;
    const width = video.videoWidth || 1280;
    const height = video.videoHeight || 720;

    // 1. Poster frame at 20% (up to 5s)
    const posterCanvas = document.createElement('canvas');
    const targetPosterW = Math.min(1280, width);
    const targetPosterH = Math.max(2, Math.round((targetPosterW * height) / width));
    posterCanvas.width = targetPosterW;
    posterCanvas.height = targetPosterH;
    const posterCtx = posterCanvas.getContext('2d');

    if (!options?.skipPoster && posterCtx) {
      const posterSeek = Math.min(Math.max(0, durationSec * 0.2), Math.max(0, durationSec - 0.1), 5);
      await seekVideoTo(video, posterSeek);
      posterCtx.drawImage(video, 0, 0, targetPosterW, targetPosterH);
    }
    const posterBlob = await canvasToJpegBlob(posterCanvas, 0.88);

    // 2. Scrubber sprite sheet (up to 15 frames, 160x90 each, 5 columns)
    const thumbW = 160;
    const thumbH = 90;
    const maxFrames = 15;
    const intervalSec = Math.max(1, Math.ceil(durationSec / maxFrames));
    const frameCount = Math.max(1, Math.min(maxFrames, Math.floor(durationSec / intervalSec) || 1));
    const cols = Math.min(5, frameCount);
    const rows = Math.max(1, Math.ceil(frameCount / cols));

    const spriteCanvas = document.createElement('canvas');
    spriteCanvas.width = cols * thumbW;
    spriteCanvas.height = rows * thumbH;
    const sCtx = spriteCanvas.getContext('2d');

    if (sCtx) {
      sCtx.fillStyle = '#000000';
      sCtx.fillRect(0, 0, spriteCanvas.width, spriteCanvas.height);

      // Fit video into 160x90 preserving aspect ratio
      const scale = Math.min(thumbW / width, thumbH / height);
      const drawW = Math.round(width * scale);
      const drawH = Math.round(height * scale);
      const offsetX = Math.round((thumbW - drawW) / 2);
      const offsetY = Math.round((thumbH - drawH) / 2);

      for (let i = 0; i < frameCount; i++) {
        const t = Math.min(durationSec - 0.05, i * intervalSec + 0.1);
        await seekVideoTo(video, Math.max(0, t));
        const col = i % cols;
        const row = Math.floor(i / cols);
        sCtx.drawImage(video, col * thumbW + offsetX, row * thumbH + offsetY, drawW, drawH);
      }
    }

    const spriteBlob = await canvasToJpegBlob(spriteCanvas, 0.8);

    return {
      posterBlob,
      spriteBlob,
      durationSec,
      width,
      height,
      spriteCols: cols,
      spriteRows: rows,
      spriteIntervalSec: intervalSec,
      spriteThumbW: thumbW,
      spriteThumbH: thumbH,
      spriteFrameCount: frameCount,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
