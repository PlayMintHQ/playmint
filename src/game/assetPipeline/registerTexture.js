// Cached published games and offline comparisons both register decoded artwork
// here. Frame geometry belongs to the asset; display scale belongs to the actor.
export function registerGameTexture(manager, key, image, frames, smooth = false) {
  const texture = frames
    ? manager.addSpriteSheet(key, image, { frameWidth: frames.frameWidth, frameHeight: frames.frameHeight })
    : manager.addImage(key, image);
  if (smooth) texture.setFilter(0);
  return texture;
}
