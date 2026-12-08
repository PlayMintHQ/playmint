// Lite image model rejected optional configuration in the live test; use its
// accepted default resolution rather than purchasing a second attempted request.
export const isLiteImageModel = model => model === 'gemini-3.1-flash-lite-image';
// Known structured animation/QA labels are normalized before safe logging.
// Never log prompt text or arbitrary provider output.
export const assetLabel = value => {
 if(typeof value!=='string')return null;
 if(/^[a-z][a-z0-9_-]{0,47}$/.test(value))return value;
 if(/^(?:player_sheet:(?:frame|rig-parts)|qa:[a-z][a-z0-9_-]{0,40})$/.test(value))return value.replace(':','-');
 return null;
};
export function imageRequestConfig(model,aspectRatio,imageSize) {
  const lite=isLiteImageModel(model);
  return {responseModalities:['IMAGE'],imageConfig:{aspectRatio:aspectRatio||'1:1',...(!lite&&imageSize?{imageSize}:{})},...(!lite?{thinkingConfig:{thinkingBudget:0}}:{})};
}
export function stripOptionalConfig(original, paths) {
  const config={...original};let changed=false;
  for(const path of paths){
    if(path==='thinkingConfig'&&Object.hasOwn(config,'thinkingConfig')){delete config.thinkingConfig;changed=true;}
    if(path==='imageSize'&&config.imageConfig&&Object.hasOwn(config.imageConfig,'imageSize')){
      config.imageConfig={...config.imageConfig};delete config.imageConfig.imageSize;changed=true;
    }
  }
  return changed?config:null;
}
export function blockedProviderResult(result) {
  return [result?.promptFeedback?.blockReason,...(result?.candidates||[]).map(c=>c.finishReason)].some(r=>/safety|prohibited|blocklist/i.test(String(r||'')));
}
