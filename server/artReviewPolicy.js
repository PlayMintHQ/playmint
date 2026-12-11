// Role-aware quality criteria. Never override a failing review verdict.
export const ART_REVIEW_POLICY='role-aware-v1';
const secondary=new Set(['projectile','collectible','mote','cover','obstacle','platform','exit_exit','floor','background_near','background_mid']);
export function roleStyleGuidance(job,spec){
  if(job.referenceIdentity || spec.frames || !secondary.has(job.slot))
    return 'Reject a materially wrong style, incorrect defining features, unreadable artwork or a wrong perspective.';
  return 'Judge this static component at its intended in-game scale. Its primary silhouette, color grouping and material must fit the shared world and selected art family. Small effects, pickups and terrain can use simplified shading, fewer details and conventional readable symbols. Do not require the same brushwork, texture density or lighting detail as a full scene. A minor shading or decorative variation alone is not a failure; reject a materially different art family, conflicting palette, incorrect subject or anything unusable.';
}
export function smallPixelProof(job,spec){
  return !['illustrated','cinematic'].includes(job.artFamily) && !spec.frames && spec.cutout &&
    Math.max(spec.width,spec.height)<=128;
}
export function allowLegacyStyleReview(job,spec,draft){
  return !job.referenceIdentity && !spec.frames && secondary.has(job.slot) &&
    draft?.reviewPolicy!==ART_REVIEW_POLICY && draft?.failedChecks?.length===1 &&
    draft.failedChecks[0]==='style' && draft.calls?.length===1 &&
    draft.calls[0].provider==='gemini' && draft.calls[0].operation==='image' &&
    draft.rejectedImage?.width===spec.width && draft.rejectedImage?.height===spec.height;
}
