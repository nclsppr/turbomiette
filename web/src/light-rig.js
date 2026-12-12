// Linear bounce and sRGB lamp colours. +X east, -Z north, +Y up.
// Direction points from the subject towards the light, including in the baker.
export const lighting = {
  breakfast: {
    bounce:[.12,.37,.46], sky:'#cbe0e6', sun:'#ffe2ae', direction:[-.95,1.28,-.66],
    fill:'#bddfff', ground:'#dfa675', power:2.38, ambient:.66, window:7.6
  },
  'unicorn-bedroom': {
    bounce:[.48,.14,.40], sky:'#d5c7e9', sun:'#ffe5d4', direction:[.58,1.52,-.86],
    fill:'#c1ccff', ground:'#e58cb8', power:2.15, ambient:.68, window:6.7
  },
  'garage-workshop': {
    bounce:[.12,.26,.48], sky:'#73889e', sun:'#ffd8a4', direction:[-.58,1.13,.95],
    fill:'#a2d4ff', ground:'#8d8bab', power:2.44, ambient:.69, window:6.2
  },
  'sandbox-square': {
    outdoor:true, bounce:[.44,.37,.19], sky:'#9cc9d9', sun:'#ffebc4', direction:[-.80,1.53,-.55],
    fill:'#b4daff', ground:'#ffc884', power:2.39, ambient:.65
  },
  'forest-picnic': {
    outdoor:true, bounce:[.30,.38,.22], sky:'#c6d6c1', sun:'#ffde9e', direction:[-1.12,1.27,.55],
    fill:'#aedce2', ground:'#b99e5e', power:2.33, ambient:.63
  },
  'christmas-garden': {
    outdoor:true, night:true, bounce:[.27,.36,.53], sky:'#465977', sun:'#ccdeff', direction:[.69,1.45,-1.02],
    fill:'#ffd1a1', ground:'#9cacfa', power:1.75, ambient:.60
  }
};

// Receiver rectangles in track coordinates (east, north, width, depth, surface).
// The two tables really are separate. A single quad would cast across the gap.
export const receivers = {
  breakfast:[[0,0,10.96,8.8,-.004],[11.76,0,7.44,8.8,-.004]],
  'unicorn-bedroom':[[0,0,27.2,30.4,0],[1.61,13.21,7.18,11.18,4.022],[1.61,24.4,7.18,4.8,4]],
  'garage-workshop':[[0,0,30.4,36.8,0],[9.6,28.96,17.6,5.6,7.2]],
  'sandbox-square':[[0,0,25.6,19.2,0]],
  'forest-picnic':[[0,0,29.6,21.6,.001]],
  'christmas-garden':[[0,0,28,22.4,0]]
};

// One vertically packed texture per circuit, with a gutter for filtered edges.
export function lightAtlas(track) {
  const scale=track==='breakfast'?58:32;
  let width=0, height=0;
  const surfaces=receivers[track].map(([x,y,w,h,z])=>({x,y,w,h,z,scale}));
  if (lighting[track].outdoor) {
    // The lower plane continues beneath the trees and the pond. Keep the
    // texel density lower outside the boards and reuse the same draw call.
    const {w,h}=surfaces[0],margin=22;
    surfaces.push({x:-margin,y:-margin,w:w+margin*2,h:h+margin*2,z:-.472,scale:14,apron:true});
  }
  const tiles=surfaces.map(({x,y,w,h,z,scale,apron})=>{
    const tw=Math.round(w*scale), th=Math.round(h*scale);
    const tile={x,y,w,h,z,tw,th,apron,top:height+3};
    width=Math.max(width,tw+6);
    height+=th+6;
    return tile;
  });
  return {width,height,tiles};
}
