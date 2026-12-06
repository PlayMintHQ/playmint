// The raw source archives are never used as a runtime approval list.
export const prototypeRecords=[
 {id:'kenney-racing-blue',scope:'prototype',status:'prototype-reviewed',role:'vehicle',view:'topdown',style:'kenney-arcade',identity:'blue-car',url:'/asset-library/lab/car-blue.png',license:'CC0-1.0',source:'https://kenney.nl/assets/racing-pack',gitBlob:'cb802c65c0be7ada20d6bb26f11f5d71bb4324ca'},
 {id:'kenney-racing-black',scope:'prototype',status:'prototype-reviewed',role:'vehicle',view:'topdown',style:'kenney-arcade',identity:'black-car',url:'/asset-library/lab/car-black.png',license:'CC0-1.0',source:'https://kenney.nl/assets/racing-pack',gitBlob:'0c0c50535ceef2994cf8c36c5448e7a44d4ce212'}
];
export const approvedRecords=[];
export function selectPrototypeAsset({role,view,style,identity},records=prototypeRecords){
 return records.find(r=>r.scope==='prototype'&&r.status==='prototype-reviewed'&&r.license==='CC0-1.0'&&r.role===role&&r.view===view&&r.style===style&&r.identity===identity&&/^\/asset-library\/lab\/[a-z0-9-]+\.png$/.test(r.url))||null;
}
export function eligibleExternalRecord(r){
 return !!r&&r.scope==='production'&&r.status==='approved'&&r.license==='CC0-1.0'&&r.rightsVerified===true&&r.visualVerified===true&&typeof r.id==='string'&&typeof r.source==='string'&&r.source.startsWith('https://')&&/^[a-f0-9]{64}$/.test(r.sha256||'')&&r.url==='/asset-library/approved/'+r.sha256+'.png'&&[r.width,r.height].every(n=>Number.isSafeInteger(n)&&n>0&&n<=2048)&&r.contract?.width===r.width&&r.contract?.height===r.height;
}
export function externalMetaApproved(m){
 if(m?.provider!=='library'||m?.visualQuality?.status!=='pass')return false;
 return eligibleExternalRecord(approvedRecords.find(x=>x.id===m.library?.id&&x.sha256===m.library?.sha256));
}
export const coherentArtProvider=m=>m?.provider==='gemini'||externalMetaApproved(m);