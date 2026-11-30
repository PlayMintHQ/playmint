import { GAME_PRESETS } from '../gameConfig';
import { MELEE_CLIP_SLOT } from '../game/meleeClip';

const HERO_REF = 'fixture:dude-unarmed:v1';

async function loadImage(src) {
  const image = new Image();
  image.src = src;
  await image.decode();
  return image;
}

export async function buildMeleeFixture() {
  const [dude, background, ground] = await Promise.all([
    loadImage('/assets/dude.png'),
    loadImage('/assets/themes/forest/bg_far.png'),
    loadImage('/assets/themes/forest/ground_tile.png'),
  ]);
  const runFrames = [5, 6, 7, 8, 5, 6];
  const playerSheet = document.createElement('canvas');
  playerSheet.width = runFrames.length * 32;
  playerSheet.height = 48;
  const player = playerSheet.getContext('2d');
  runFrames.forEach((source, i) => player.drawImage(dude, source * 32, 0, 32, 48, i * 32, 0, 32, 48));

  // Hand-authored positions for a punch on the shipped unarmed hero. The arm
  // stays attached to the torso and each frame shares the locomotion foot anchor.
  const poses = [
    { lean: -3, fistX: 28, fistY: 34 },
    { lean: 2, fistX: 58, fistY: 35 },
    { lean: 2, fistX: 56, fistY: 36 },
    { lean: 0, fistX: 43, fistY: 39 },
    { lean: 0, fistX: 36, fistY: 41 },
    { lean: 0, fistX: 35, fistY: 40 },
  ];
  const attackSheet = document.createElement('canvas');
  attackSheet.width = poses.length * 64;
  attackSheet.height = 48;
  const attack = attackSheet.getContext('2d');
  poses.forEach(({ lean, fistX, fistY }, i) => {
    const x = i * 64;
    attack.drawImage(dude, 5 * 32, 0, 32, 48, x + 16 + lean, 0, 32, 48);
    const shoulder = 34 + lean;
    const steps = Math.max(1, Math.abs(fistX - shoulder), Math.abs(fistY - 38));
    const arm = Array.from({ length: steps + 1 }, (_, step) => ({
      x: x + Math.round(shoulder + (fistX - shoulder) * step / steps),
      y: Math.round(38 + (fistY - 38) * step / steps),
    }));
    for (const [inset, color] of [[2, '#4f1223'], [1, '#914040']]) {
      attack.fillStyle = color;
      arm.forEach(({ x, y }) => attack.fillRect(x - inset, y - inset, inset * 2 + 1, inset * 2 + 1));
    }
    attack.fillStyle = '#4f1223';
    attack.fillRect(x + fistX - 3, fistY - 3, 7, 7);
    attack.fillStyle = '#ffbb3d';
    attack.fillRect(x + fistX - 2, fistY - 2, 5, 5);
    attack.fillStyle = '#ffd851';
    attack.fillRect(x + fistX, fistY - 2, 2, 2);
  });

  return {
    ...GAME_PRESETS.action_quest,
    name: 'Action Quest melee fixture',
    themeKey: 'forest',
    dynamicAssetUrls: true,
    preloadedImages: {
      player: await loadImage(playerSheet.toDataURL()),
      [MELEE_CLIP_SLOT]: await loadImage(attackSheet.toDataURL()),
      background_far: background,
      floor: ground,
      platform: ground,
    },
    assetMeta: {
      view: 'side',
      slots: {
        player: {
          heroRef: HERO_REF,
          meleeEquipment: { kind: 'unarmed', verified: true },
          facingVerified: true,
          frames: { cols: runFrames.length, rows: 1, frameWidth: 32, frameHeight: 48, runFrameCount: 4, idleFrameIndex: 4, jumpFrameIndex: 5 },
        },
        [MELEE_CLIP_SLOT]: {
          version: 1,
          heroRef: HERO_REF,
          weaponKind: 'unarmed',
          facing: 'right',
          mirrorSafe: true,
          contactFrame: 1,
          durationMs: 324,
          frames: { cols: poses.length, rows: 1, frameWidth: 64, frameHeight: 48 },
        },
      },
    },
  };
}
