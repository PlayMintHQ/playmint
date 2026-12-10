// Phaser already prepends setPath('/'). Catalog URLs remain absolute for
// the rest of the app, but the loader must receive a relative asset path.
export function bossLoaderPath(url) {
  if(typeof url!=='string'||!/^\/assets\/bosses\/[a-z0-9-]+\.(?:png|webp)$/.test(url))throw new Error('Invalid local boss asset path');
  return url.slice(1);
}
