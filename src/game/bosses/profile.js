import {approvedGeminiArt,GEMINI_ART_POLICY} from '../advanced/geminiArt.js';
import {simplifiedBoss,eliteBoss} from '../advanced/bossRecoveryContract.js';
const readArtDirection = config => config.assetMeta?.design?.styleGuide ? {palette:config.assetMeta.design.styleGuide.colorPalette} : null;
import { bossProfile as campaignTuning, createRunProgress, healthPreset } from '../progression.js';

const VERSION = 1;
const STYLE = 'pixel-art';
const states = ['idle', 'move', 'prepare', 'attack', 'hurt', 'defeat'];
const arena = 'shooter';
const quest = 'platformer';

export const bossCatalog = {
  dragon: {
    name: 'Cinderwing', label: 'fire dragon', category: 'monster', mode: quest, themes: ['medieval', 'volcanic'],
    movement: 'ground-stalk', attacks: ['fire-breath'], color: 0xff9653,
    width: 122, height: 82, body: [58, 60], muzzle: [44, -33],
    description: 'Copper fire dragon with a crown of ivory horns, folded broad wings, visible claws and an amber-lit throat',
  },
  robot: {
    name: 'Siege Automaton', label: 'combat robot', category: 'machine', mode: arena, themes: ['cyberpunk', 'space'],
    movement: 'cover-strafe', attacks: ['energy-volley', 'charged-bolt', 'targeted-pulse'], color: 0x7cf5ff,
    width: 78, height: 78, body: [42, 42], muzzle: [34, 0],
    description: 'Armored combat robot viewed directly overhead, with twin angular treads, a cyan reactor and a right-facing energy cannon',
  },
  sorcerer: {
    name: 'The Hollow Magus', label: 'sorcerer', category: 'caster', mode: quest, themes: ['medieval', 'forest'],
    movement: 'ground-retreat', attacks: ['arcane-rune'], color: 0xdd94ff,
    width: 70, height: 87, body: [37, 69], muzzle: [23, -58],
    description: 'Hooded violet sorcerer holding a violet crystal staff, with gold trim and a long tapered cloak',
  },
  champion: {
    name: 'The Iron Warden', label: 'armored champion', category: 'fighter', mode: quest, themes: ['medieval', 'forest'],
    movement: 'ground-charge', attacks: ['charge', 'armored-strike'], color: 0xffcb71,
    width: 79, height: 82, body: [49, 68], muzzle: [30, -34],
    description: 'Heavy knight with broad plate armor, a greatshield and a raised iron sword',
  },
};

const identities = {
  dragon: /\b(?:dragon|cinderwing|fire dragon|dragon de feu)\b/i,
  robot: /\b(?:siege automaton|district command tank|robot de combat|combat robot|robotic sentinel|war machine|robot|automaton|mech|automate)\b/i,
  sorcerer: /\b(?:hollow magus|sorcerer|sorceress|warlock|witch|magus|wizard|spellcaster|sorcier|sorciere|mage)\b/i,
  champion: /\b(?:armored champion|armoured champion|armored knight|armoured knight|armored guard|iron warden|chevalier en armure|guerrier en armure)\b/i,
};

const environmentPatterns = {
  volcanic: /\b(?:volcanic|volcano|lava|molten|volcan|lave)\b/i,
  cyberpunk: /\b(?:cyberpunk|futuristic|neon city|cybernetic|futuriste)\b/i,
  space: /\b(?:space station|outer space|alien planet|asteroid|space)\b/i,
  medieval: /\b(?:medieval|fantasy|castle|kingdom|chateau|royaume)\b/i,
  forest: /\b(?:forest|jungle|overgrown|foret)\b/i,
  snow: /\b(?:snow|ice|arctic)\b/i,
  desert: /\b(?:desert|dunes)\b/i,
};

const themeKeys = { starship:'space', rooftop:'cyberpunk', medieval:'medieval', lava: 'volcanic', city: 'cyberpunk', space: 'space', forest: 'forest', ice: 'snow', desert: 'desert' };
const identify = (value) => Object.keys(identities).find((id) => identities[id].test(value));
const universe = (value) => Object.keys(environmentPatterns).find((id) => environmentPatterns[id].test(value));
const cleanIdentity = (str) => str?.replace(/[^\p{L}\p{N}\s’'-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 76);

// Only remove a whole catalogued subject from the art brief. A qualifier like
// 'ice dragon' or 'flying robot' must remain visible as missing art.
const actorNames = Object.values(identities).map(pattern=>pattern.source).join('|');
const namedClause = new RegExp(
  String.raw`\b(?:final boss|boss final|boss)\s*(?:(?:is|est|sera|named|called)\s+|[:=]\s*)?(?:(?:an?|the|un|une|le|la)\s+)?(${actorNames})(?=$|[.,;!?]|\s+(?:and|et|with|avec)\b)`, 'i'
);

export function catalogBossClause(prompt) {
  const match=namedClause.exec(prompt);
  return match && {evidence:match[0],label:match[1],id:identify(match[1])};
}

function explicitBoss(prompt) {
  // Scope named entities to a final encounter or a singular opponent. Ordinary
  // enemy lists and negated boss clauses are not evidence of an explicit boss.
  if (/\b(?:without (?:a |any )?|no |disable (?:the )?)(?:final )?boss(?:es)?\b/i.test(prompt)) return null;
  prompt=prompt.normalize('NFD').replace(/[\u0300-\u036f]/g,'');
  if(/\b(?:sans|pas de)\s+(?:boss|boss final)\b/i.test(prompt))return null;
  const known=catalogBossClause(prompt);
  if (known) return {id:known.id,label:known.label,origin:'explicit'};
  const french=prompt.match(/\b(?:boss final|boss)\s*(?::|est|sera)\s*(?:un |une |le |la )?([^.!?;\n]+)/i)?.[1];
  const named = french || prompt.match(/\b(?:final boss(?:\s+(?:is|should be|called|named)|\s*[:=])?|boss(?:\s+(?:is|should be|called|named)|\s*[:=]))\s+(?:an? |the )?([^.!?;\n]+)/i)?.[1];
  const titled = prompt.match(/\b(?:an? |the )?([\p{L}][\p{L} '-]{1,48}) boss\b/iu)?.[1];
  const encounter = prompt.match(/\b(?:(?:to |must )?defeat|fight(?:ing)? against|fighting)\s+(?:an? |the )?([^.!?;\n]+)/i)?.[1];
  const clause = named || (identify(titled || '') ? titled : null) || encounter;
  if (!clause || /^(?:all|waves|hordes|enemies|some|many|multiple)\b/i.test(clause)) return null;
  const subject = clause.split(/\b(?:while|using|alongside|who|with a team|and then)\b/i)[0].split(',')[0];
  const id = identify(subject);
  if (!named && !id && /\b(?:skeletons|robots|soldiers|dragons|monsters|enemies|guards|aliens)\b/i.test(subject)) return null;
  const label = cleanIdentity(subject);
  return label && { id: id ?? null, label, origin: 'explicit' };
}

function generatedBoss(config) {
  const boss=config.assetMeta?.slots?.boss;
  const mode=config.gameType;
  if(!approvedGeminiArt(boss,'boss',mode,config.artFamily) || !boss.frames)return null;
  const side=mode===quest;
  // Old reviewed sets still use the standard clip order for their atlas.
  const action=boss.encounter?.action || (side?'charge':'projectile');
  const w=boss.frames.frameWidth,h=boss.frames.frameHeight;
  const attacks=action==='projectile'?['charged-bolt']:action==='charge'?['charge','armored-strike']:['armored-strike'];
  const name=boss.encounter?.name || boss.subject || boss.world;
  return {gameType:mode,generated:true,simplified:simplifiedBoss(boss)||eliteBoss(boss),elite:eliteBoss(boss),verified:{id:boss.id,name,source:eliteBoss(boss)?'derived-gemini-enemy':'gemini'},requested:{origin:'generated'},
    attacks,category:'generated',movement:action==='projectile'?'ranged-pursuit':'melee-pursuit',
    collision:{width:Math.round(w*.46),height:Math.round(h*.72)},
    animation:{anchor:[Math.round(w*.28),side?-Math.round(h*.45):0]},
    asset:{key:'dyn_boss',width:w,height:h}};
}

export function planBoss(config, { prompt = config.sourcePrompt || '' } = {}) {
  const { gameType, assetMeta } = config;
  if (typeof prompt !== 'string') prompt = '';
  if (!createRunProgress(config).bossEnabled) return null;
  if(config.artPolicy===GEMINI_ART_POLICY)return generatedBoss(config);
  const perspective = gameType === arena ? 'topdown' : 'side';
  const tags = Array.isArray(assetMeta?.tags) ? assetMeta.tags.join(' ') : '';
  const theme = universe(tags) || universe(prompt) || themeKeys[config.themeKey] || 'unknown';
  const style = /\b(?:realistic|watercolou?r|vector art|claymation|low.poly)\b/i.test(tags || prompt) ? 'other' : STYLE;
  const override=typeof config.quickBoss==='string' && catalogBossClause('final boss: '+config.quickBoss);
  let requested = override && override.label===config.quickBoss
    ? {id:override.id,label:override.label,origin:'explicit'} : explicitBoss(prompt);
  if (!requested) {
    const hero = assetMeta?.slots?.player?.entity || '';
    const enemy = assetMeta?.slots?.enemy?.entity || '';
    const durable = /\b(?:knight|sword|katana|axe|melee)\b/i.test(hero) || config.actionProjectileEnabled === false;
    const inferred = gameType === arena
      ? (['cyberpunk', 'space'].includes(theme) ? 'robot' : null)
      : theme === 'volcanic' ? 'dragon'
      : theme === 'medieval' && (durable || healthPreset(config.difficulty).hearts <= 2 || /\b(?:guard|knight)\b/i.test(enemy)) ? 'champion'
      : ['medieval', 'forest'].includes(theme) ? 'sorcerer' : null;
    requested = inferred
      ? { id: inferred, label: bossCatalog[inferred].label, origin: 'inferred' }
      : { id: null, label: null, origin: 'inferred' };
  }

  return bindBoss(config, requested, { theme, style, perspective, palette: readArtDirection(config)?.palette || assetMeta?.palette || null });
}

function bindBoss(config, requested, artDirection) {
  const { gameType, assetMeta } = config;
  const { theme, style, perspective } = artDirection;
  const fallback = gameType === arena ? 'Arena Champion' : 'Guardian';
  const entry = bossCatalog[requested.id];
  const request = requested.label || '';
  const divergent = (requested.id === 'dragon' && /\b(?:ice|frost|undead|skeletal|robotic|mechanical|water|poison)\b/i.test(request))
    || (requested.id === 'robot' && /\b(?:humanoid|spider|flying|aerial|steampunk)\b/i.test(request));
  const district = /^district command tank$/i.test(request);
  const rooftop = assetMeta?.advancedWorld?.brief?.environment === 'rooftop' || assetMeta?.artSet === 'cyber-rooftop-v1' || config.themeKey === 'rooftop';
  const compatible = (!district || rooftop) && !divergent && entry?.mode === gameType && entry.themes.includes(theme)
    && style === STYLE && perspective === (gameType === arena ? 'topdown' : 'side')
    && (!assetMeta?.view || assetMeta.view === perspective);
  const base = { version: VERSION, gameType, requested, artDirection, fallback: { name: fallback, behavior: 'classic' } };
  if (!compatible) return { ...base, verified: null };
  const profile = {
    ...base,
    verified: { id: requested.id, name: district ? 'District Command Tank' : entry.name, source: 'local-fixture', assetVersion: 1 },
    category: entry.category,
    movement: entry.movement,
    attacks: entry.attacks,
    collision: { width: entry.body[0], height: entry.body[1] },
    animation: { version: 1, states, facing: gameType === arena ? 'rotate' : 'mirror', anchor: entry.muzzle },
    asset: { key: 'context-boss-' + requested.id, url: '/assets/bosses/' + requested.id + '.png', width: entry.width, height: entry.height },
  };
  return { ...profile, balance: bossTuning(profile, config.difficulty) };
}

export function resolveBoss(config) {
  if(config.artPolicy===GEMINI_ART_POLICY)return planBoss(config);
  const saved = config.contextualBoss;
  if (saved?.version !== VERSION || saved.gameType !== config.gameType || !createRunProgress(config).bossEnabled) return null;
  const { requested, artDirection } = saved;
  if (!requested || !artDirection || !['explicit', 'inferred'].includes(requested.origin)) return null;
  // Replay can omit the original art designer metadata. Re-bind against the
  // saved art contract and local catalog, never a texture URL or stats from
  // an untrusted share payload.
  const current = bindBoss(config, {
    id: Object.hasOwn(bossCatalog, requested.id) ? requested.id : null,
    origin: requested.origin,
    label: typeof requested.label === 'string' ? cleanIdentity(requested.label) : null,
  }, { theme: artDirection.theme, style: artDirection.style, perspective: artDirection.perspective });
  if (saved.verified?.id !== current.verified?.id ||
      saved.verified?.assetVersion !== current.verified?.assetVersion ||
      saved.verified?.source !== current.verified?.source) return { ...current, verified: null, asset: null };
  return current;
}

export function bossDescription(profile) {
  const entry = bossCatalog[profile?.requested?.id];
  const request = profile?.requested;
  if (request?.origin === 'explicit') return request.label;
  return entry?.mode === profile?.gameType ? entry.description : request?.label;
}

export function bossNotice(profile, active) {
  if(profile?.elite)return 'Elite enemy used as fallback boss — improve it with Quick Edit';
  if(profile?.generated)return profile.simplified?'Boss simplified for playability (still sprite) — improve it with Quick Edit':null;
  if (active) return 'Local boss artwork';
  return profile?.requested?.origin === 'explicit' && profile.requested.label
    ? 'Requested boss artwork unavailable' : null;
}

export function bossTuning(profile, difficulty) {
  const base = campaignTuning(profile.gameType, difficulty);
  const tier = [5, 3, 2, 1].indexOf(healthPreset(difficulty).hearts);
  const originalHealth = base.health + (profile.verified.id === 'champion' ? 2 : 0);
  return {
    ...base,
    health: Math.round(originalHealth * 1.2),
    windup: Math.max(base.windup, [1050, 900, 780, 700][tier]),
    cooldown: Math.max(base.cooldown, [2450, 2130, 1850, 1680][tier]),
    projectileSpeed: [205, 235, 260, 285][tier],
    spread: [1, 2, 3, 3][tier],
    color: profile.generated?0xffbe86:bossCatalog[profile.verified.id].color,
    projectile: { width: 14, height: 14, maximumLive: 8, type: profile.category === 'monster' ? 'flame' : 'energy' },
  };
}
