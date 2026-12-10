export function assertOpenCreationResult(result,{gameType,family,prompt}){
 if(result?.gameType!==gameType||result?.artFamily!==family||result?.sourcePrompt!==prompt){
  throw Object.assign(Error('Creation did not preserve the selected mode, style and description. No substitute game was launched.'),{kind:'asset-processing'});
 }
 return result;
}
