// Adapt the historical native grid gate to the selected Phaser clip contract.
// Source hashes are checked by the shared component cache before decode.
import { clipIndices } from '../actorMotion.js';

export function validateNativeActor(id,record,frames){
  if(!frames || frames.frameWidth*frames.cols!==record.width || frames.frameHeight*frames.rows!==record.height)
    throw Error('Invalid actor grid: '+id);
  if(!['idle','run','attack'].every(action=>clipIndices(frames,action)))
    throw Error('Missing native motion: '+id);
  return frames;
}
