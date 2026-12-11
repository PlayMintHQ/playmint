import {paintedFamily,paintedChoices} from './artFamilies.js';
import records from './assets.json' with {type:'json'};
import {framesFor} from './actorLibrary.js';
import {acceptsLibraryArt} from './artContract.js';

const sceneryRoles={sky:'background_far',arena:'background_far',side_background:'background_far',arena_floor:'background_far',
  mid:'background_mid',near:'background_near',floor:'floor',platform:'platform',ledge:'platform',obstacle:'obstacle',cover:'cover',
  rim:'rim',surround:'surround',exit:'exit_exit',scenery:'scenery_pine_tree'};
const fixed={coin:'collectible',gem:'collectible',pulse:'projectile',mote:'mote','rooftop-deck':'background_far','rooftop-district':'surround',
  'rooftop-relay':'obstacle','rooftop-turbine':'cover','rooftop-boss':'boss','rooftop-player':'player','rooftop-drone':'enemy','rooftop-robot':'enemy','rooftop-tank':'enemy'};
export function libraryChoices(mode,slots,family){
  if(paintedFamily(family))return paintedChoices(mode,family,slots);
  const options=Object.fromEntries(Object.keys(slots).map(s=>[s,[]]));
  const view=mode==='shooter'?'top':'side';
  for(const [id,record] of Object.entries(records)){
    const suffix=id.split('-').at(-1),native=record.slot || suffix;
    const candidateView=record.view || (id.startsWith('rooftop-') || ['arena','cover','top'].includes(suffix)?'top':
      ['side','sky','mid','near','floor','ledge','platform'].includes(suffix)?'side':null);
    if(candidateView && candidateView!==view)continue;
    const frames=framesFor(id);
    const roles=fixed[id]?[fixed[id]]:frames?['player','enemy']:[sceneryRoles[native]];
    for(const slot of roles){
      if(options[slot] && acceptsLibraryArt(slot,record,frames,mode))options[slot].push(id);
    }
  }
  return options;
}

