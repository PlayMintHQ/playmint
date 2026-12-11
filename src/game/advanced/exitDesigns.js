// Canonical subjects shared by the creator and live exit edits.
export const exitDesigns = {
  'woodland arch': { id:'woodland-arch', terms:['woodland arch','wooden arch','forest gate','arche de bois','porte de bois'] },
  'ice arch': { id:'glacial-arch', terms:['ice arch','ice gate','arche de glace','porte de glace'] },
  'volcanic arch': { id:'volcanic-arch', terms:['volcanic arch','lava gate','arche volcanique','porte de lave'] },
  'stone gate': { id:'stone-gate', terms:['stone gate','stone arch','porte de pierre','arche de pierre'] },
  'space airlock': { id:'airlock', terms:['space airlock','airlock','sas spatial'] },
  'amethyst arch': { id:'amethyst-exit', terms:['amethyst arch','amethyst gate','amethyst portal',"arche d'amethyste","porte d'amethyste","portail d'amethyste"] },
};

export function exitDesignFor(text) {
  return Object.values(exitDesigns).find(design => design.terms.includes(text))?.id;
}

export const worldExits = {
  forest:'woodland-arch', frostwood:'glacial-arch', ice:'glacial-arch',
  lava:'volcanic-arch', dungeon:'volcanic-arch', ruins:'stone-gate', space:'airlock',
};
