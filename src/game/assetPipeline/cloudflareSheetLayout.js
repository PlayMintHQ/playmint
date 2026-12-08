// Explicit FLUX layout: preserve ten pose identities and runtime frame ordering.
// 1536x1024 output gives each cell about 307x512 pixels before normalization.
export function cloudflarePlayerSheet(spec,prompt){
 const layout={cols:5,rows:2,canvas:{width:640,height:384}};
 const adapted={...spec,gen:{...spec.gen,aspectRatio:'3:2',imageSize:'2K'},frames:{...spec.frames,cols:5,rows:2},sheetLayouts:[layout]};
 const text=String(prompt).replace(/one horizontal sprite-sheet strip of ten animation frames, reading left\s+to right/gi,'one sprite sheet of ten animation frames arranged in exactly five columns and two rows, read left to right then top to bottom');
 return {spec:adapted,prompt:'LAYOUT: exactly 5 columns and 2 rows, ten equally sized rectangular cells; row one frames 1–5, row two frames 6–10. Each cell has its own identical baseline, generous empty margins on all sides and one complete character. No cell borders or numbering. '+text};
}

// Run the mandatory actor gate immediately after the world reference, before
// props and other expensive slots. Never change which assets are required.
export function prioritizeCloudflareActor(queue){
 if(!queue.includes('player_sheet'))return [...queue];
 return [...queue.filter(s=>s==='player'), 'player_sheet', ...queue.filter(s=>s!=='player'&&s!=='player_sheet')];
}

export function cloudflarePosePlan(run,idle,jump){
 if(!Array.isArray(run)||run.length!==8||!idle||!jump)return null;
 const cycle=[0,1,3,4,5,7].map(i=>run[i]);
 return {run:cycle,poses:[...cycle,idle,jump],idleIndex:cycle.length,jumpIndex:cycle.length+1};
}
export function attachRequiredIdle(verdict,idle){
 const m=verdict?.framesMeta,cells=verdict?.keptCells;
 if(!m||!Array.isArray(cells)||!idle||!Number.isInteger(m.runFrameCount)||m.runFrameCount<1)return null;
 const n=m.runFrameCount,j=m.jumpFrameIndex;
 if(n>cells.length||!Number.isInteger(j)||j<n||j>=cells.length||!cells[j])return null;
 const out=[...cells.slice(0,n),idle,cells[j]];
 const meta={...m,cols:out.length,rows:1,idleFrameIndex:n,jumpFrameIndex:n+1};
 delete meta.usedCells;
 return {keptCells:out,framesMeta:meta};
}
