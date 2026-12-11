// Canonical subjects shared by the creator and live exit edits.
export const exitDesigns = {
  'stone gate': { id:'stone-gate', terms:['stone gate','stone arch','porte de pierre','arche de pierre'] },
  'space airlock': { id:'airlock', terms:['space airlock','airlock','sas spatial'] },
  'amethyst arch': { id:'amethyst-exit', terms:['amethyst arch','amethyst gate','amethyst portal',"arche d'amethyste","porte d'amethyste","portail d'amethyste"] },
};

export function exitDesignFor(text) {
  return Object.values(exitDesigns).find(design => design.terms.includes(text))?.id;
}
