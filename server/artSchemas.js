// Google supports these object/array/type constraints in responseJsonSchema.
// String length constraints are not enforced by Gemini: descriptions guide it,
// while checkPlan remains authoritative for lengths, role compatibility and coverage.
const object=properties=>({type:'object',properties,required:Object.keys(properties),additionalProperties:false});
const text=description=>({type:'string',description});

export function artPlanSchema(context,{geminiOnly=false,reviewedIds=[]}={}){
  const count=context.missing.length,slots=Object.keys(context.slots);
  const requiredAssets=geminiOnly?slots.filter(slot=>context.slots[slot]===null).length:0;
  const canReuse=geminiOnly && reviewedIds.length>0;
  const wholeNewBrief=geminiOnly && requiredAssets===slots.length && count===1 && context.missing[0].role==='art-direction';
  const slot={type:'string',enum:slots};
  const addresses={type:'array',...(wholeNewBrief?{minItems:1}:{}),maxItems:count,items:{type:'integer',minimum:0,...(count?{maximum:count-1}:{})},
    description:wholeNewBrief?'Use [0]: every component fulfills the single new art-direction brief.':'Zero-based indices of missing requests this entry resolves. Use [] when none.'};
  return object({
    world:text('A concise nonempty setting name, at most 160 characters. Plain string, not an object.'),
    style:text('One concise shared palette, light and silhouette direction, at most 360 characters. Plain string, not an object.'),
    unsupported:{type:'array',maxItems:30,items:text('An explicit request that cannot be met by the supplied engine capabilities or artwork component contract, quoted faithfully.'),description:'Use [] when every request is supported. Gameplay settings with valid values in engineGameplayCapabilities are handled by the engine, not by drawing new mechanics.'},
    reuse:{type:'array',maxItems:geminiOnly && !canReuse?0:slots.length,items:object({
      slot,id:canReuse?{type:'string',enum:reviewedIds}:text('An exact compatible ID from the supplied catalog or reviewedAssets, at most 120 characters.'),addresses
    })},
    assets:{type:'array',...(requiredAssets && !canReuse?{minItems:requiredAssets}:{}),maxItems:slots.length,items:object({
      slot,subject:text('A concrete standalone design brief for this component, nonempty and at most 500 characters.'),
      body:{type:'string',enum:['biped','other']},addresses
    }),description:canReuse?'Every null slot must occur exactly once across assets and reuse. Create new artwork whenever the reviewed options do not fit.':geminiOnly?'Include every null slot exactly once. For an edit, include only components requiring new artwork.':'Only components requiring new artwork. Use [] if catalog reuse resolves everything.'}
  });
}

export const ART_REVIEW_SCHEMA=object({
  subject:{type:'boolean',description:'The image faithfully matches the requested subject.'},
  style:{type:'boolean',description:'The image follows the requested palette, light and style.'},
  view:{type:'boolean',description:'The camera and projection match the component contract.'},
  usable:{type:'boolean',description:'The actual final texture is legible, complete and usable.'},
  motion:{type:'boolean',description:'Animated sheets have consistent, genuinely distinct correct poses. For static art use true.'},
  feedback:text('When rejecting, describe the most important visible defect and its location in one short sentence. Otherwise use an empty string.')
});

