/**
 * Vision QA for generated sprites.
 *
 * A cheap gemini-flash-latest multimodal call inspects the FINAL post-processed sprite
 * and reports facing + background cleanliness (and grid consistency for sprite sheets).
 * The pipeline uses the verdict to mirror client-side or re-key/regenerate.
 *
 * Contract: NEVER throws and never fails a slot — any error returns null and the
 * pipeline proceeds unverified (the in-game pixel heuristic keeps working as before).
 */
import { generateJson, isGeminiConfigured } from './providers/geminiImage';
import {stopsSharedQuota,stopsImageRun,generationFailureCause} from './generationErrors.js';
import { GROUND_DEFECTS } from './groundGate';

const SPRITE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    facingRight: { type: 'BOOLEAN', description: 'Is the character/creature facing to the RIGHT of the image?' },
    backgroundClean: { type: 'BOOLEAN', description: 'Is the area around the subject fully transparent/empty (no leftover backdrop, frame, or color field)?' }
  },
  required: ['facingRight', 'backgroundClean']
};

const SIDE_ACTOR_SCHEMA = {
 type:'OBJECT',
 properties:{
  facingRight:{type:'BOOLEAN'},
  backgroundClean:{type:'BOOLEAN'},
  sideOrientation:{type:'STRING',enum:['right','left','neutral','invalid']},
 },
 required:['facingRight','backgroundClean','sideOrientation']
};

// Parallax layers fail differently than sprites: the model paints "props" as framed
// rectangular vignettes (mini landscape paintings), which keep enough transparency
// between them to pass the deterministic gates but read as ugly floating rectangles
// in-game. Only vision can tell a cutout object from a picture-of-an-object.
const LAYER_SCHEMA = {
  type: 'OBJECT',
  properties: {
    backgroundClean: { type: 'BOOLEAN', description: 'Is everything that is not a shape fully transparent/empty — no leftover backdrop, color field, or large white or pale patches anywhere, including between, around, or above the shapes?' },
    cutoutShapes: { type: 'BOOLEAN', description: 'Do the opaque areas consist ONLY of irregular cutout silhouettes/objects? Answer false if any opaque area is a rectangular panel, framed picture, painted sky patch, or full scene.' }
  },
  required: ['backgroundClean', 'cutoutShapes']
};

// Numbered-filmstrip review: the frames are laid out side by side with painted frame
// numbers, so the model can name WHICH frames break the animation instead of failing
// the whole strip — per-frame verdicts feed the culling/repair loop.
const STRIP_SCHEMA = {
  type: 'OBJECT',
  properties: {
    facingRight: { type: 'BOOLEAN', description: 'Does the character face the RIGHT side of the image in the frames?' },
    sameCharacter: { type: 'BOOLEAN', description: 'Is every numbered frame clearly the SAME character (same design, colors, outfit)?' },
    legsAlternate: { type: 'BOOLEAN', description: 'Across the run frames, do some frames show the LEFT leg leading and others the RIGHT leg leading?' },
    // Per-frame commitment beats a lazy whole-strip boolean: the pipeline derives
    // alternation from this list in code (needs BOTH "left" and "right" present)
    // and falls back to legsAlternate when the list is missing/short.
    leadingLeg: {
      type: 'ARRAY',
      items: { type: 'STRING' },
      description: 'One entry PER RUN FRAME in order (frame 1 first): which leg is planted or leading in front — exactly "left", "right", "both-under-body" (passing pose, legs together under the body), or "unclear".'
    },
    armsSwing: { type: 'BOOLEAN', description: 'Do the ARMS visibly change position across the run frames (swinging with the stride), rather than staying frozen in the same pose in every frame?' },
    badFrames: {
      type: 'ARRAY',
      items: { type: 'INTEGER' },
      description: 'Frame numbers (1-based) that break the animation: a different-looking character, corrupted/incomplete drawing, wrong pose family, or leftover backdrop. Empty when all frames are fine.'
    }
  },
  required: ['facingRight', 'sameCharacter', 'legsAlternate']
};

// Top-down (Shooter Arena) characters: the game rotates the sprite toward its
// travel/aim direction with rotation 0 = facing RIGHT, so the art must (a) really
// be seen from overhead — a standing full-body figure rotated 90° reads as
// "lying down" (client report 2026-11-04) — and (b) point right. Facing is
// corrected client-side by rotation; a non-overhead drawing gets one redraw.
const TOPDOWN_SCHEMA = {
  type: 'OBJECT',
  properties: {
    overhead: { type: 'BOOLEAN', description: 'Is the character seen from DIRECTLY ABOVE (top of the head and shoulders visible, no face, no standing legs/feet)? false for a standing front/side/3-quarter view figure.' },
    facing: { type: 'STRING', enum: ['up', 'right', 'down', 'left', 'unclear'], description: 'Which edge of the image the character\'s front (head direction, weapon, nose) points toward.' },
    backgroundClean: { type: 'BOOLEAN', description: 'Is the area around the subject fully transparent/empty?' },
    lyingDown: { type: 'BOOLEAN', description: 'Does it look like a full-length figure LYING on the ground (whole body stretched out, legs visible) instead of a standing figure seen from above?' }
  },
  required: ['overhead', 'facing', 'backgroundClean', 'lyingDown']
};

// Shooter Arena GROUND gate (2026-11-21). The walkable region is defined by code, so the ground
// picture must be ONLY a flat surface: the generator used to paint whole scenes (a rooftop with a
// skyline around it, floating islands in clouds), letting players walk over painted walls onto
// painted "abyss". Property order matters: the text model runs with no thinking budget, so the
// `inventory` sentence (look at each edge band first) is what makes the verdict careful.
const GROUND_SCHEMA = {
  type: 'OBJECT',
  propertyOrdering: ['inventory', 'groundMaterial', 'defects', 'pureGround'],
  properties: {
    inventory: { type: 'STRING', description: 'ONE sentence: what is visible along the top band, the bottom band, the left band, the right band and in the centre of the image.' },
    groundMaterial: { type: 'STRING', description: 'The ground material, at most 6 words (e.g. "cracked concrete with hazard stripes").' },
    defects: { type: 'ARRAY', items: { type: 'STRING', enum: GROUND_DEFECTS }, description: 'Every defect present. Empty ONLY if the whole image is flat ground surface.' },
    pureGround: { type: 'BOOLEAN', description: 'true ONLY if the ENTIRE image, edge to edge, is just flat ground surface seen from above with no surroundings.' }
  },
  required: ['inventory', 'groundMaterial', 'defects', 'pureGround']
};

const SHEET_SCHEMA = {
  type: 'OBJECT',
  properties: {
    facingRight: { type: 'BOOLEAN' },
    backgroundClean: { type: 'BOOLEAN' },
    gridConsistent: { type: 'BOOLEAN', description: 'Does the image contain a grid of frames showing the SAME character at similar size and position in every cell?' },
    legsAlternate: { type: 'BOOLEAN', description: 'Across the run frames, do some frames show the LEFT leg leading and others the RIGHT leg leading (a real alternating run cycle, not the same pose repeated)?' }
  },
  required: ['facingRight', 'backgroundClean', 'gridConsistent', 'legsAlternate']
};

function buildPrompt(kind, grid) {
  if(kind==='side-actor')return 'Review one isolated side-scrolling game actor. It must have a fixed side camera and upright natural body orientation. Judge the face, snout or equipment, not its tail or cape. sideOrientation: right or left for a clear side profile; neutral only for a genuinely symmetric actor without a directional front; invalid for a frontal portrait, rear view, overhead view, rotated body, unclear or incomplete actor. facingRight is true for right or neutral only. backgroundClean is true only if there is exactly one complete isolated actor, no attached terrain, ground, base, scenery, second figure or backdrop. Ignore harmless antialiasing and tiny edge-color variation; do not reject a complete isolated actor for cosmetic edge softness. Do not guess its orientation.';
  if (kind === 'strip') {
    const count = grid?.frameCount || 0;
    const runCount = grid?.runFrameCount || count;
    const jumpNote = count > runCount
      ? ` Frame ${count} is a separate JUMP pose (knees tucked) — different from the run frames by design, only flag it if it shows a different character or corrupted art.`
      : '';
    return (
      `This image is a numbered filmstrip of ${count} animation frames (numbers painted under each ` +
      `frame) of ONE game character's run cycle, frames 1 to ${runCount} in stride order.${jumpNote} ` +
      'Answer strictly:\n' +
      '- facingRight: does the character face the RIGHT side of the image?\n' +
      '- sameCharacter: is every frame clearly the same character — same face, colors, outfit, held items?\n' +
      '- legsAlternate: across the run frames, do some frames show the LEFT leg leading and others the RIGHT?\n' +
      `- leadingLeg: for EACH run frame 1 to ${runCount} in order, which leg is planted or leading in front: ` +
      '"left", "right", "both-under-body" (passing pose, legs together under the body), or "unclear". ' +
      'Look at each frame individually before answering.\n' +
      '- armsSwing: do the ARMS visibly change position across the run frames, or are they ' +
      'frozen in the exact same pose in every frame?\n' +
      '- badFrames: list the frame NUMBERS that break the animation (different-looking character, ' +
      'corrupted or incomplete drawing, leftover backdrop patch). Use an empty list when all frames are fine — ' +
      'normal pose differences between stride phases are NOT bad frames.'
    );
  }
  if (kind === 'sheet') {
    const cols = grid?.cols || 2;
    const rows = grid?.rows || 2;
    const cells = cols * rows;
    return (
      `This image should be a ${cols}x${rows} sprite sheet: ${cells} animation frames of the SAME game ` +
      'character on a transparent background (shown as checkerboard or empty). Answer strictly:\n' +
      '- facingRight: is the character facing the RIGHT side of the image in the frames?\n' +
      '- backgroundClean: is everything outside the character transparent/empty, with no ' +
      'leftover backdrop color, border, or grid lines?\n' +
      `- gridConsistent: are there ${cells} cells with the same character at similar ` +
      'scale and vertical position in each?\n' +
      '- legsAlternate: looking at the run frames, do some frames clearly show the LEFT ' +
      'leg leading while others show the RIGHT leg leading? Answer false if the same ' +
      'pose repeats or the legs never swap.'
    );
  }
  if (kind === 'topdown') {
    return (
      'This image should be a single character sprite for a TOP-DOWN arena shooter, seen from ' +
      'directly overhead (bird\'s-eye view), on a transparent background. Answer strictly:\n' +
      '- overhead: is it really seen from directly above (we see the top of the head and the ' +
      'shoulders; no face and no standing legs or feet)? Answer false for a standing figure ' +
      'drawn from the front, the side or at a three-quarter angle.\n' +
      '- facing: toward which edge of the image does the character point (head direction, ' +
      'weapon, front)? "up", "right", "down", "left" or "unclear".\n' +
      '- backgroundClean: is everything outside the subject transparent/empty?\n' +
      '- lyingDown: does it look like a whole person LYING flat on the ground (full body stretched ' +
      'out, legs and feet visible) rather than a standing figure seen from above?'
    );
  }
  if (kind === 'ground') {
    return (
      'This image must be ONLY the flat ground surface of a top-down game arena, seen from straight ' +
      'above, filling the whole frame edge to edge. Judge it strictly. Look at the four edge bands ' +
      'first, then the centre, and answer:\n' +
      '- inventory: ONE sentence on what you see along the top, bottom, left and right bands and in the centre.\n' +
      '- groundMaterial: the ground material in at most 6 words.\n' +
      '- defects: list EVERY problem. wall / parapet / ledge: any wall, raised edge, curb or railing; ' +
      'building / skyline: any building, tower, skyscraper or city skyline, signs or billboards; ' +
      'sky_clouds: sky, clouds, fog banks, horizon or distance haze; liquid_body: a lake, sea, river or ' +
      'pool of water, lava or acid as a large body; void_hole: a chasm, hole, abyss or space; ' +
      'frame_border: a frame, border, slab edge or the ground being a smaller object inside a larger ' +
      'picture; vignette: a dark or light edge falloff; vertical_surface: any wall or object seen from ' +
      'the side instead of from above; text_logo: readable text or a logo.\n' +
      '- pureGround: true ONLY if the entire image is just ground.\n' +
      'These are ALLOWED and are NOT defects: cracks, stains, puddles, grates, vents, hazard stripes, ' +
      'painted lines, arrows, numbers painted on the floor, panel seams, rivets, scattered debris, ' +
      'cables lying on the floor, small flat markings, scorch marks.'
    );
  }
  if (kind === 'layer') {
    return (
      'This image should be a decorative parallax strip for a side-scrolling game: only ' +
      'isolated cutout shapes (silhouettes, props, objects) on a transparent background ' +
      '(shown as checkerboard or empty). Answer strictly:\n' +
      '- backgroundClean: is everything that is not a shape transparent/empty, with no ' +
      'leftover backdrop color, color field, or large white or pale patch anywhere — ' +
      'including between, around, or above the shapes?\n' +
      '- cutoutShapes: are ALL opaque areas irregular object/silhouette cutouts? Answer ' +
      'false if ANY opaque area is a rectangular panel, a framed picture, a painted sky ' +
      'or gradient patch, or a full miniature scene.'
    );
  }
  return (
    'This image should be a single game sprite on a transparent background. Answer strictly:\n' +
    '- facingRight: is the subject facing the RIGHT side of the image? (profile/side view; ' +
    'if there is no clear facing, answer true)\n' +
    '- backgroundClean: is everything outside the subject transparent/empty, with no ' +
    'leftover backdrop color, frame, or color field?'
  );
}

/**
 * Review a post-processed sprite (PNG data URL).
 * @returns {{facingRight: boolean, backgroundClean: boolean, gridConsistent?: boolean} | null}
 */
export function nativeMatteReviewPrompt(kind,grid){
 const original=buildPrompt(kind,grid);
 return 'This is a sprite composited by the game engine on a uniform light gray (#d8dce2) diagnostic matte. The gray matte is NOT artwork. Ignore that uniform matte, and judge only actual visible art. For backgroundClean answer true if the sprite is isolated with no separate painted backdrop, card, frame or scenery; do not require alpha in this diagnostic image. For orientation look at the front of the face, snout or equipment, NOT the tail or cape. '+original.replace(/on a transparent background/gi,'on the diagnostic matte').replace(/fully transparent\/empty/gi,'only the uniform diagnostic matte').replace(/transparent\/empty/gi,'only the uniform diagnostic matte');
}
async function compositeNativeReview(dataUrl){
 const img=await new Promise((resolve,reject)=>{const i=new Image();i.onload=()=>resolve(i);i.onerror=()=>reject(Error('Native sprite review image failed to decode'));i.src=dataUrl;});
 const scale=Math.min(3,Math.max(1,Math.floor(480/Math.max(img.naturalWidth,img.naturalHeight))));
 const w=img.naturalWidth*scale,h=img.naturalHeight*scale;
 const c=document.createElement('canvas');c.width=w+48;c.height=h+48;
 const ctx=c.getContext('2d');ctx.fillStyle='#d8dce2';ctx.fillRect(0,0,c.width,c.height);ctx.imageSmoothingEnabled=false;ctx.drawImage(img,24,24,w,h);
 return c.toDataURL('image/png');
}
export async function reviewSprite(dataUrl, { kind = 'sprite', grid = null, label = null, admission, nativeMatte=false } = {}) {
  // Single provider gate: when the free path is forced, NO Gemini call may fire —
  // a null review just means "proceed unverified", exactly like a failed call.
  if (!isGeminiConfigured()) return null;
  try {
    const schema = kind === 'sheet' ? SHEET_SCHEMA
      : kind === 'strip' ? STRIP_SCHEMA
      : kind === 'layer' ? LAYER_SCHEMA
      : kind === 'side-actor' ? SIDE_ACTOR_SCHEMA
      : kind === 'topdown' ? TOPDOWN_SCHEMA
      : kind === 'ground' ? GROUND_SCHEMA
      : SPRITE_SCHEMA;
    const result = await generateJson({
      prompt: nativeMatte?nativeMatteReviewPrompt(kind,grid):buildPrompt(kind, grid),
      responseSchema: schema,
      imageDataUrl: nativeMatte?await compositeNativeReview(dataUrl):dataUrl,
      admission,
      label: label || `qa:${kind}` // cost-report attribution
    });
    if (kind === 'strip') {
      if (typeof result?.facingRight !== 'boolean' || typeof result?.sameCharacter !== 'boolean') return null;
      return result;
    }
    if (kind === 'ground') return typeof result?.pureGround === 'boolean' && Array.isArray(result?.defects) ? result : null;
    if (typeof result?.backgroundClean !== 'boolean') return null;
    if (kind === 'topdown') return typeof result?.overhead === 'boolean' ? result : null;
    if(kind==='side-actor')return ['right','left','neutral','invalid'].includes(result?.sideOrientation)&&typeof result?.facingRight==='boolean'?result:null;
    if (kind !== 'layer' && typeof result?.facingRight !== 'boolean') return null;
    return result;
  } catch (err) {
    if(stopsSharedQuota(err)||err?.cancelled||generationFailureCause(err)?.kind==='safety'||stopsImageRun(generationFailureCause(err)))throw err;
    console.warn('[AssetQA] Vision review failed, proceeding unverified:', err.message);
    return null;
  }
}


/**
 * Downscale an image data URL (JPEG, <= maxSide px) for the vision call: the review payload goes
 * through /api/generate (no size guard, Vercel body limit), and a 413 would read as a null review,
 * which the fail-closed ground gate treats as a rejection. The whole image is sent (the model must
 * see the edge bands); the outer ~7-10 % of the plate is hidden under the arena's surround ring
 * anyway, so no inset crop is needed.
 */
async function shrinkForReview(dataUrl, maxSide = 768) {
  const img = await new Promise((resolve, reject) => {
    const i = new Image();
    i.onload = () => resolve(i);
    i.onerror = () => reject(new Error('review image failed to decode'));
    i.src = dataUrl;
  });
  const k = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(1, Math.round(img.naturalWidth * k)), h = Math.max(1, Math.round(img.naturalHeight * k));
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  c.getContext('2d').drawImage(img, 0, 0, w, h);
  return c.toDataURL('image/jpeg', 0.85);
}

/**
 * Review a generated ground. Retries once when the verdict is missing (a vision hiccup must not
 * silently downgrade every ground). Returns the raw review or null.
 */
export async function reviewGround(dataUrl, { label = 'qa:ground', admission } = {}) {
  let small;
  try { small = await shrinkForReview(dataUrl); } catch { return null; }
  let review = await reviewSprite(small, { kind: 'ground', label, admission });
  if (!review) review = await reviewSprite(small, { kind: 'ground', label, admission });
  return review;
}

// One compact vision review for the whole atlas, including its source image.
// Unknown/invalid orientation is a rejection, never an assumed right-facing.
export async function reviewFastActorAtlas(cells,reference,plan,{admission,label,requestedActor=null,allowMinorActionDeviation=false}={}){
 const {cols,rows}=plan.frames;
 if(cells.length!==cols*rows)throw Object.assign(Error('Incomplete actor atlas'),{kind:'animation-quality'});
 const size=plan.frames.cols<=3?224:144,header=20,c=document.createElement('canvas');
 c.width=size*(cols+1);c.height=(size+header)*rows;
 const x=c.getContext('2d');x.fillStyle='#d8dce2';x.fillRect(0,0,c.width,c.height);x.imageSmoothingEnabled=plan.frames.cols<=3;
 const draw=(im,px,py,name)=>{
  const w=im.naturalWidth||im.width,h=im.naturalHeight||im.height,k=Math.min((size-12)/w,(size-12)/h);
  x.drawImage(im,px+(size-w*k)/2,py+header+(size-h*k)/2,w*k,h*k);
  x.fillStyle='#263141';x.font='bold 14px sans-serif';x.fillText(name,px+5,py+15);
 };
 draw(reference,0,0,'SOURCE');
 cells.forEach((im,i)=>draw(im,(1+i%cols)*size,Math.floor(i/cols)*(size+header),String(i+1)));
 const directions=plan.overhead?['right','left','up','down','invalid']:['right','left','neutral','invalid'];
 const prompt='Compare SOURCE to each numbered pose of the same game actor. Ignore the diagnostic gray matte and numeric labels. SOURCE appears at the upper left and is NOT a numbered pose. Check all '+cells.length+' numbered cells in numerical order, '+(rows===1?'in the single row. ':'across all '+rows+' rows. ')+plan.poses+' sameCharacter: true only if all cells retain source species, identity, outfit and equipment AND both SOURCE and every numbered cell contain exactly one independently movable actor. Reject any attached ground, floor strip, tile, plinth, platform, pedestal, scenery, background fragment or second figure, even if it is repeated consistently in every pose. Equipment explicitly requested as part of the actor is allowed. correctActions: true only if the numbered movements match their requested actions. The active phases of each movement sequence must be visibly distinct, not repeated copies. Idle, ready and recovery are naturally similar stances and do not need artificial differences from one another; do not reject a valid recovery to the idle pose. Evaluate movement appropriate to the actor anatomy: a flying drone does not need legs, a crawling creature does not need a human stride, and a mechanical actor may articulate rigid parts. Do not invent missing active movement or approve a static active sequence. orientations: exactly '+cells.length+' strings in order. '+(plan.overhead?'For each genuinely directly overhead actor, report the direction its front points: right, left, up, down. Use invalid for any standing side-view, front-view, lying-down figure, corrupt or unclear pose.':'Judge the face, snout or front of equipment, not cape or tail. Report right or left for an upright side-view pose; neutral only for a genuinely symmetric upright pose with no direction; invalid for upside-down, rotated, rear/front-view, unclear, incomplete or corrupt poses.')+' Do not guess missing cells.'+(allowMinorActionDeviation?' Also report requiredActionsPresent and minorActionDeviation. requiredActionsPresent is true only when each requested action type is recognizable, every needed pose is present and the active motion is visibly nonstatic. minorActionDeviation is true only when correctActions is false solely because of cosmetic differences in limb angle, timing, spacing or the exact gait phase, NOT a missing, wrong, static or unrecognizable action. Do not allow this exception for identity, isolation, camera or orientation defects.':'')+(requestedActor?' In addition, compare the SOURCE and numbered actor against the requested appearance '+JSON.stringify(requestedActor)+'. matchesRequestedActor is true only when the visible actor matches the specified species, outfit, colors and equipment. Do not invent missing attributes.':'');
 return generateJson({prompt,responseSchema:{type:'OBJECT',properties:{sameCharacter:{type:'BOOLEAN'},correctActions:{type:'BOOLEAN'},orientations:{type:'ARRAY',items:{type:'STRING',enum:directions}},...(allowMinorActionDeviation?{requiredActionsPresent:{type:'BOOLEAN'},minorActionDeviation:{type:'BOOLEAN'}}:{}),...(requestedActor?{matchesRequestedActor:{type:'BOOLEAN'}}:{})},required:['sameCharacter','correctActions','orientations',...(allowMinorActionDeviation?['requiredActionsPresent','minorActionDeviation']:[]),...(requestedActor?['matchesRequestedActor']:[])]},imageDataUrl:c.toDataURL('image/png'),admission,label,recover:true});
}
