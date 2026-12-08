export function reviewedLicense(license){
 return !!license?.id&&license.reviewed===true&&license.commercialUse===true&&license.redistribution===true;
}
export function qualifiedCatalogMeta(meta){
 const q=meta?.catalogQualification;
 return meta?.provider==='catalog'&&q?.referenceOnly===false&&q?.sourceReview==='pass'&&q?.technicalQA==='pass'&&q?.artReview==='pass'&&reviewedLicense(q.license)&&Number.isFinite(q.qualityRank)&&q.qualityRank>=0&&q.qualityRank<=5&&typeof q.assetId==='string'&&q.assetId.length>0;
}
export const acceptedArtProvider=m=>m?.provider==='gemini'||(m?.provider==='pixellab'&&m?.motionVerified===true&&['create-image-pixflux','animate-with-text-v3','pixellab-animate-with-skeleton-v3'].includes(m.model)&&m?.visualQuality?.status==='pass')||qualifiedCatalogMeta(m);
export function compareLibraryQuality(a,b){
 const ma=a?.meta||a,mb=b?.meta||b;
 const pass=m=>Number(m?.visualQuality?.status==='pass'||m?.artReview==='pass');
 const rank=m=>Number.isFinite(m?.catalogQualification?.qualityRank)?m.catalogQualification.qualityRank:Number.isFinite(m?.qualityRank)?m.qualityRank:0;
 const area=(record,m)=>{const w=m?.frames?.frameWidth||record?.image?.naturalWidth||record?.image?.width||m?.width||record?.width||0,h=m?.frames?.frameHeight||record?.image?.naturalHeight||record?.image?.height||m?.height||record?.height||0;return w*h;};
 return pass(mb)-pass(ma)||rank(mb)-rank(ma)||area(b,mb)-area(a,ma)||String(a?.entryId||a?.id||'').localeCompare(String(b?.entryId||b?.id||''));
}
