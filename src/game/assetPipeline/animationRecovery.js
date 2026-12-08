// An exact request key, scoped by the existing tab + auth checkpoint store.
// Only completed frames are saved; no provider credentials or job IDs.
export function animationRecoveryPayload(firstB64,description,seed){
 return {provider:'pixellab',operation:'runner-skeleton-v3',revision:1,firstFrame:firstB64,description:String(description).slice(0,280),seed,frameCount:10};
}
export function usableAnimationCheckpoint(value){
 return !!value&&Array.isArray(value.images)&&value.images.length===10&&value.images.every(x=>typeof x==='string'&&x.length>16&&x.length<600000&&/^(?:data:image\/png;base64,)?[A-Za-z0-9+/]+={0,2}$/.test(x))&&Number.isFinite(value.generations)&&value.generations>=0;
}
