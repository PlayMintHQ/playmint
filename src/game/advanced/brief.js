// Role-bound library search. Unknown words remain missing work, including
// qualifiers of otherwise supported worlds. Never discard an explicit subject.
const normalize = text => String(text ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const worlds = {
  space: /\b(?:space|outer space|espace|spatial\w*|cosmic|cosmique|orbital\w*|lunar|lunaire)\b/g,
  forest: /\b(?:forest[s]?|foret[s]?|woodland[s]?|wooded)\b/g
};
const actors = {
  astronaut: /\b(?:astronauts?|astronautes?|cosmonautes?|cosmonauts?)\b/g,
  knight: /\b(?:knights?|chevaliers?|chevalieres?)\b/g,
  alien: /\b(?:aliens?|extraterrestres?)\b/g,
  spider: /\b(?:spiders?|araignees?)\b/g
};
const objects = {
  gem: /\b(?:gems?|gemmes?|crystals?|cristaux|cristal)\b/g,
  coin: /\b(?:coins?|pieces?)\b/g
};
const modes = {
  platformer: {view:'side', layers:['background_far','background_mid','background_near'], terrain:['floor','platform']},
  runner: {view:'side', layers:['background_far','background_mid','background_near'], terrain:['floor','platform']},
  shooter: {view:'top', layers:['background_far'], terrain:['cover']}
};
// Only framing words and engine mechanics with their own parser are removable.
const grammar = /\b(?:a|an|the|of|and|in|on|with|as|at|through|my|create|make|game|worlds?|un|une|le|la|les|des|de|du|d|l|en|sur|dans|avec|et|au|aux|monde[s]?|jeu|hero|heroes|heros|player|joueur|enemies|enemy|ennemi[s]?|encounter|collect|collecter|ramasser|collecting|action quest|shooter arena|runner|platformer|levels?|niveaux?|hearts?|coeurs?|finite|endless|fast|slow|rapide|lent|two|three|one|deux|trois|\d+)\b/g;
function extract(text, terms) {
  return Object.entries(terms).filter(([,pattern]) => text.search(pattern) >= 0).map(([key]) => key);
}
export function interpretArt(prompt, mode) {
  if (!Object.hasOwn(modes, mode)) throw Error('Select a playable mode.');
  const text = normalize(prompt);
  const environments = extract(text, worlds), cast = extract(text, actors), items = extract(text, objects);
  const world = environments.length === 1 ? environments[0] : null;
  const hero = cast.filter(x => ['astronaut','knight'].includes(x));
  const creatures = cast.filter(x => ['alien','spider'].includes(x));
  const night = /\b(night|nighttime|nuit|nocturne)\b/g;
  const missing = [];
  if (!world) missing.push({role:'environment', subject:environments.join(' + ') || prompt});
  if (hero.length > 1 || /\b(?:play as|hero|heros|jouer un|jouer une)\s+(?:(?:an?|un|une)\s+)?(?:alien|spider|araignee|extraterrestre)/.test(text) || /\b(?:alien|spider|extraterrestre|araignee)\s+(?:hero|heros|player)\b/.test(text)) missing.push({role:'player',subject:prompt});
  if (creatures.length > 1) missing.push({role:'enemy',subject:creatures.join(' + ')});
  if (items.length > 1) missing.push({role:'collectible',subject:items.join(' + ')});
  let rest = text;
  for (const pattern of [...Object.values(worlds),...Object.values(actors),...Object.values(objects),night,grammar]) rest=rest.replace(pattern,' ');
  const unknown=rest.match(/[\p{L}\p{N}]+/gu);
  if (unknown) missing.push({role:'art-direction',subject:unknown.join(' ')});
  const player=hero[0] || (world==='forest'?'knight':'astronaut');
  const enemy=creatures[0] || (world==='forest'?'spider':'alien');
  const format=modes[mode];
  return {version:1, prompt, mode, view:format.view, environment:world, player, enemy,
    terrain:format.terrain, layers:format.layers, obstacle:mode==='runner'?enemy:world+'-obstacle',
    collectible:items[0] || 'coin', animations:['idle','run','walk','attack','jump','hurt'],
    atmosphere:text.search(night)>=0?'night':'ambient', missing};
}

// Handoff for a future explicitly approved targeted generation. All entries
// are inert descriptions. The preview has no dispatch or billing credentials.
export function missingArtJobs(brief) {
  return brief.missing.map(({role,subject}) => ({role,subject,mode:brief.mode,view:brief.view,
    provider:role==='player'||role==='enemy'?'PixelLab':role==='art-direction'?'Gemini':'Cloudflare FLUX',
    authorization:'required'}));
}
