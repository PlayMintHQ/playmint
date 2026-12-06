/** Universal catalog selector — pure, opt-in foundation. No network or AI calls.
 * Importers must normalize source metadata, verify rights and run visual QA before approval.
 * Empty/unqualified catalogs resolve to misses; caller retains its existing fallback.
 * No automatic runtime wiring in this commit. All game modes use the same contract.
 */
export function selectCatalogAsset(catalog, request) {
  const clean = v => typeof v === 'string' ? v.trim().toLowerCase() : '';
  const tokenSet = values => new Set(Array.isArray(values) ? values.map(clean).filter(Boolean) : []);
  if (!Array.isArray(catalog) || !request || !clean(request.role) || !clean(request.subject) || !clean(request.style) || !clean(request.perspective) || !clean(request.theme)) return null;
  const requiredAnimations = tokenSet(request.animations);
  const candidates = catalog.filter(a => {
    if (!a || !clean(a.id) || !clean(a.source) || !clean(a.license?.id) || a.license?.commercialUse !== true || a.license?.redistribution !== true || a.license?.reviewed !== true || a.quality?.approved !== true) return false;
    if (typeof a.url !== 'string' || !(/^(https:\/\/[^\s]+|\/assets\/[^\s]+)$/).test(a.url)) return false;
    if (!Number.isInteger(a.width) || a.width <= 0 || !Number.isInteger(a.height) || a.height <= 0) return false;
    if (clean(a.role) !== clean(request.role) || clean(a.subject) !== clean(request.subject) || clean(a.style) !== clean(request.style) || clean(a.perspective) !== clean(request.perspective)) return false;
    if (!tokenSet(a.themes).has(clean(request.theme))) return false;
    if (request.mode && Array.isArray(a.modes) && !tokenSet(a.modes).has(clean(request.mode))) return false;
    if (request.minWidth != null && (!Number.isFinite(request.minWidth) || a.width < request.minWidth)) return false;
    if (request.minHeight != null && (!Number.isFinite(request.minHeight) || a.height < request.minHeight)) return false;
    if (request.transparent === true && a.transparent !== true) return false;
    if (request.tileable === true && a.tileable !== true) return false;
    const availableAnimations = tokenSet(a.animations);
    return [...requiredAnimations].every(animation => availableAnimations.has(animation));
  });
  return candidates.sort((a,b) => {
    const score = a => clean(a.palette) && clean(a.palette) === clean(request.palette) ? 1 : 0;
    return score(b) - score(a) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  })[0] || null;
}

export function planCatalogReuse(catalog, requests) {
  if (!Array.isArray(requests)) throw new TypeError('requests must be an array');
  const ids = new Set();
  const resolved = [], unresolved = [];
  for (const request of requests) {
    if (!request || typeof request.slot !== 'string' || !request.slot.trim() || ids.has(request.slot)) throw new TypeError('unique slot required');
    ids.add(request.slot);
    const asset = selectCatalogAsset(catalog, request);
    if (asset) resolved.push({slot:request.slot, assetId:asset.id, url:asset.url, source:asset.source, license:asset.license});
    else unresolved.push(request);
  }
  return {resolved, unresolved, requested:requests.length, reuseRate:requests.length ? resolved.length / requests.length : 0};
}
