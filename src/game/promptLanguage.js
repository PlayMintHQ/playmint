// Shared, bounded language helpers. These rules do not claim to understand every
// natural-language request; the gameplay director validates the resulting data.
export const normalizePrompt = value => String(value || '').toLowerCase()
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/œ/g, 'oe')
  .replace(/[’‘]/g, "'");

const english = ['zero','one','two','three','four','five','six','seven','eight','nine','ten',
  'eleven','twelve','thirteen','fourteen','fifteen','sixteen','seventeen','eighteen','nineteen','twenty'];
const french = ['zero','un','deux','trois','quatre','cinq','six','sept','huit','neuf','dix',
  'onze','douze','treize','quatorze','quinze','seize','dix-sept','dix-huit','dix-neuf','vingt'];
const numberWords = Object.fromEntries([...english.map((word, i) => [word, i]),
  ...french.map((word, i) => [word, i]), ['une',1], ['hundred',100], ['cent',100],
  ['thousand',1000], ['mille',1000]]);
const englishTens = ['','','twenty','thirty','forty','fifty','sixty','seventy','eighty','ninety'];
const frenchTens = ['','','vingt','trente','quarante','cinquante','soixante'];
for (let value=21; value<100; value++) {
  const tens=Math.floor(value/10), unit=value%10;
  numberWords[englishTens[tens]+(unit?'-'+english[unit]:'')]=value;
  let word;
  if(value<70)word=frenchTens[tens]+(unit?(unit===1?' et un':'-'+french[unit]):'');
  else if(value<80)word='soixante'+(value===71?' et onze':'-'+french[value-60]);
  else word='quatre-vingt'+(value===80?'s':'-'+french[value-80]);
  numberWords[word]=value;
}
for (const [word, value] of Object.entries(numberWords)) {
  if (word.includes('-')) numberWords[word.replaceAll('-', ' ')] = value;
}
// Longer forms go first: "dix-sept" must never become "sept" or "dix".
export const NUMBER_SOURCE = '-?\\d+(?:[.,]\\d+)?|' + Object.keys(numberWords)
  .sort((a,b) => b.length-a.length).join('|');
export function numberFromText(value) {
  return /^-?\d+(?:[.,]\d+)?$/.test(value) ? Number(value.replace(',', '.')) : numberWords[value];
}

export function isNegatedAt(text, index) {
  // An affirmative clause after a conjunction starts a fresh instruction.
  const prefix = text.slice(0, index).split(/[,;.!?\n]|\b(?:and|but|et|mais|puis)\b/).at(-1);
  if (/\b(?:not only|pas seulement)\b/.test(prefix)) return false;
  return /\b(?:no|not|without|never|sans|aucun(?:e|s)?|pas|ni|disable|remove|desactive|retire)\s+(?:[\w'-]+\s+){0,4}$/.test(prefix);
}

export function affirmativeMatches(text, expression) {
  const re = new RegExp(expression.source, expression.flags.includes('g') ? expression.flags : expression.flags + 'g');
  return [...text.matchAll(re)].filter(match => !isNegatedAt(text, match.index));
}
