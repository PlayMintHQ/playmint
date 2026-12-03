// Fixed shade steps and hue-shifted shadows keep metal, fabric and stone
// distinct while preserving the palette of the requested world.
export function arcadeFinish(source) {
  const canvas = document.createElement('canvas');
  canvas.width = source.naturalWidth || source.width;
  canvas.height = source.naturalHeight || source.height;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(source, 0, 0);
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const pixels = image.data;
  for (let i = 0; i < pixels.length; i += 4) {
    if (!pixels[i + 3]) continue;
    const value = (pixels[i] * .30 + pixels[i + 1] * .59 + pixels[i + 2] * .11) / 255;
    const shade = Math.round(value * 8) / 8;
    const offset = (shade - value) * 255;
    pixels[i] += offset + 10 * shade;
    pixels[i + 1] += offset;
    pixels[i + 2] += offset + 14 - 29 * shade;
    pixels[i + 3] = pixels[i + 3] >= 100 ? 255 : 0;
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}
