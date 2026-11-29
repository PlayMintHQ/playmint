// Only technical failures are excluded outright. A dark scene with some
// visible detail can still be a valid game and is left for visual review.
export function classifyThumbnailPixels(pixels) {
  if (pixels.length < 4) return 'blank';

  let visible = 0;
  let lit = 0;
  const min = [255, 255, 255];
  const max = [0, 0, 0];
  for (let index = 0; index < pixels.length; index += 4) {
    if (pixels[index + 3] < 24) continue;
    visible++;
    if (Math.max(pixels[index], pixels[index + 1], pixels[index + 2]) > 24) lit++;
    for (let channel = 0; channel < 3; channel++) {
      const value = pixels[index + channel];
      min[channel] = Math.min(min[channel], value);
      max[channel] = Math.max(max[channel], value);
    }
  }

  const total = pixels.length / 4;
  const colorRange = Math.max(...max.map((value, channel) => value - min[channel]));
  if (visible === 0 || (visible === total && colorRange <= 2 && lit === 0)) return 'blank';
  if (visible === total && colorRange === 0) return 'blank';
  if (visible < total / 10 || lit < visible / 50 || colorRange < 12) return 'review';
  return 'valid';
}

export function classifyThumbnailImage(image) {
  const canvas = document.createElement('canvas');
  canvas.width = 80;
  canvas.height = 45;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) return 'review';
  try {
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return classifyThumbnailPixels(context.getImageData(0, 0, canvas.width, canvas.height).data);
  } catch {
    return 'review';
  }
}

// The URL is versioned on save, so caching known results within a route session
// avoids decoding unchanged thumbnails again when the sort changes.
export async function inspectCommunityThumbnail(url, signal) {
  if (!url) return 'missing';
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (signal?.aborted) return 'review';
  signal?.addEventListener('abort', abort, { once: true });
  const timer = setTimeout(abort, 4000);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (response.status === 404 || response.status === 410) return 'missing';
    if (!response.ok) return 'review';
    const blob = await response.blob();
    if (!blob.size) return 'blank';
    let image;
    try {
      image = await createImageBitmap(blob);
    } catch (error) {
      return error.name === 'InvalidStateError' ? 'broken' : 'review';
    }
    try {
      return classifyThumbnailImage(image);
    } finally {
      image.close();
    }
  } catch {
    // A timeout, network failure, or unreadable cross-origin response says
    // nothing about the game. Keep its link available for review.
    return 'review';
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
  }
}
