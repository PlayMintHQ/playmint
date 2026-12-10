// Arena durations and firing patterns come from PlayMint's dynamic-loot branch.
// Weapon and drop state belong to the run, never to its saved configuration.
export const combatItems = {
  energy: { label:'Energy cell', color:0x55ffe0 },
  triple: { label:'Triple Shot', color:0xffbd68, ms:12000 },
  rapid: { label:'Rapid Fire', color:0xff859c, ms:15000 },
  pierce: { label:'Piercing Shot', color:0x77dfff, ms:10000 },
  melee: { label:'Power Sword', color:0xffd26a, ms:15000 },
  ember: { label:'Ember Blade', color:0xff8a54, ms:15000 },
  arc: { label:'Arc Blade', color:0xafabff, ms:15000 }
};
const weapons = {shooter:['triple','rapid','pierce'], platformer:['melee','ember','arc']};

export function nextCombatDrop(config,health,state) {
  const injured = health.hearts < health.max;
  const wantsEnergy = config.heartPickups !== false &&
    (injured || (!health.shield && config.shieldPickups !== false));
  const giveWeapon = config.weaponBoost !== false;
  state.drops++;
  if (wantsEnergy && (!giveWeapon || (state.drops === 1 ? injured : state.drops % 2 === 0))) return 'energy';
  if (!giveWeapon) return config.heartPickups !== false ? 'energy' : null;
  const choices = weapons[config.gameType];
  return choices[state.weapons++ % choices.length];
}
