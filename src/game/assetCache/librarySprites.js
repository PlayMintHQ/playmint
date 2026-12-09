// Original, self-contained pixel-art assets authored for PlayMint.
// No external requests or license dependency. Add entities here only after
// testing their shape, contrast, collision bounds and mode compatibility.
const SPIDER = [
  '................',
  '..#..........#..',
  '..##........##..',
  '...#..####..#...',
  '#..#.######.#..#',
  '##.##BBBBBB##.##',
  '.###BBBBBBBB###.',
  '...#BBRBBRBB#...',
  '.###BBBBBBBB###.',
  '##.#BBBBBBBB#.##',
  '#..##BBBBBB##..#',
  '...#..####..#...',
  '..##........##..',
  '..#..........#..',
  '................',
  '................'
];
const PALETTE = { '#': '#e4d7ba', B: '#352039', R: '#ff474f' };

export function getLibraryObstacleTexture(scene, entity) {
  if (entity !== 'spider') return null;
  const key = 'pm_library_obstacle_spider_v1';
  if (!scene.textures.exists(key)) {
    const texture = scene.textures.createCanvas(key, 64, 64);
    if (!texture) return null;
    const ctx = texture.getContext();
    ctx.clearRect(0, 0, 64, 64);
    SPIDER.forEach((row, y) => [...row].forEach((pixel, x) => {
      if (!PALETTE[pixel]) return;
      ctx.fillStyle = PALETTE[pixel];
      ctx.fillRect(x * 4, y * 4, 4, 4);
    }));
    texture.refresh();
  }
  return key;
}
