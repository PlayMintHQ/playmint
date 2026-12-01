import { inspectVisualSlot } from './audit.js';
import { postProcessAsset, sliceRawGrid } from '../assetPipeline/postprocess.js';
import { specForGame } from '../assetPipeline/slotSpecs.js';

const roles = [
  { role: 'chaser', expected: 'swordsman', equipment: 'sword' },
  { role: 'ranged', expected: 'archer', equipment: 'longbow' },
  { role: 'heavy', expected: 'armored guard', equipment: 'greatshield' },
];

function playtestTexture(image) {
  const scale = Math.min(1, 50 / image.width, 44 / image.height);
  const width = Math.max(1, Math.round(image.width * scale));
  const height = Math.max(1, Math.round(image.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = 54;
  canvas.height = 48;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(image, Math.floor((54 - width) / 2), 47 - height, width, height);
  return canvas.toDataURL('image/png');
}

export async function inspectTrialCast(source) {
  const cells = await sliceRawGrid(source, { cols: 3, rows: 1, chroma: 'magenta' });
  return Promise.all(roles.map(async (intent, i) => {
    const cell = cells[i];
    const draft = { ...intent, identity: null, equipmentVerified: false, perspective: 'side',
      source: 'operator-supplied', frameRequirements: 'stable body proportions, foot line, facing and attack anchors' };
    if (!cell) return { ...draft, report: { status: 'invalid', issues: ['missing-cell'] } };
    const image = await postProcessAsset(cell, specForGame('enemy', 'platformer'), { chroma: 'magenta' });
    const inspected = await inspectVisualSlot(image, { slot: 'enemy', direction: { view: 'side' } });
    const { bounds } = inspected.report;
    // Keep an explicit separation between measured image evidence, gameplay
    // geometry review, and visual identification by a person.
    return {
      ...draft,
      image: inspected.image.src,
      playtestTexture: bounds && !image.pmBoxed ? playtestTexture(inspected.image) : null,
      report: inspected.report,
      dimensions: [inspected.image.width, inspected.image.height],
      footLine: bounds ? bounds.y + bounds.height : null,
      anchor: null,
      attackOrigin: null,
      boxFlag: !!image.pmBoxed,
    };
  }));
}
