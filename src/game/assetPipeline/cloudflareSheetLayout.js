// Explicit FLUX layout: preserve ten pose identities and runtime frame ordering.
// 1536x1024 output gives each cell about 307x512 pixels before normalization.
export function cloudflarePlayerSheet(spec,prompt){
 const layout={cols:5,rows:2,canvas:{width:640,height:384}};
 const adapted={...spec,gen:{...spec.gen,aspectRatio:'3:2',imageSize:'2K'},frames:{...spec.frames,cols:5,rows:2},sheetLayouts:[layout]};
 const text=String(prompt).replace(/one horizontal sprite-sheet strip of ten animation frames, reading left\s+to right/gi,'one sprite sheet of ten animation frames arranged in exactly five columns and two rows, read left to right then top to bottom');
 return {spec:adapted,prompt:'LAYOUT: exactly 5 columns and 2 rows, ten equally sized rectangular cells; row one frames 1–5, row two frames 6–10. Each cell has its own identical baseline, generous empty margins on all sides and one complete character. No cell borders or numbering. '+text};
}
