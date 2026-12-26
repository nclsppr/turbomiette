// Small, unlit chips in world units. The palette and proportions belong to
// each particle, so a leaf stays a leaf even as the tire reaches the cloth.
function debris(a,b,life,rise,spread,size,length,thickness,flutter=0,stretch=0) {
  return {tones:[a,b],life,rise,spread,size,length,thickness,flutter,stretch};
}
function drop(a,b,life,rise,spread,size,stretch) {
  return debris(a,b,life,rise,spread,size,1,1,0,stretch);
}
export const materials = {
  toast:  debris(0xffcd6f,0xdb8d42,.34,.082,.33,.027,1.2,.8),
  cloth:  debris(0xffdfff,0xc3b5f7,.41,.107,.25,.020,2.1,.42,.025),
  metal:  debris(0xa1b6cb,0xffcf79,.21,.054,.44,.014,3.3,.75),
  sand:   debris(0xf6bf65,0xffe6a3,.26,.068,.48,.021,1,.88),
  earth:  debris(0xdeb05b,0xacc964,.42,.122,.37,.036,1.6,.24,.048),
  snow:   debris(0xf6faff,0xbedaff,.49,.138,.28,.033,1,.86,.021),
  ice:    debris(0xb8edff,0xeaffff,.28,.091,.53,.019,2,.48),
  wood:   debris(0xd89a54,0xffdaa1,.23,.053,.29,.014,1.8,.56),
  ruler:  debris(0xffed9a,0xffcd5a,.19,.040,.24,.012,1.3,.66),
  jam:    drop(0xe82f62,0x971440,.32,.108,.27,.030,.4),
  coffee: drop(0x854020,0xdd8f47,.27,.103,.38,.023,.8),
  oil:    drop(0x3c415c,0x63759c,.24,.074,.31,.024,.6)
};
export const baseSurface = {
  breakfast:'toast','unicorn-bedroom':'wood','garage-workshop':'metal',
  'sandbox-square':'sand','forest-picnic':'earth','christmas-garden':'snow'
};

// Suppress idle puffs even on a slide. A landing is handled separately.
export function shedsGrains(car) {
  return car.speed>=80 && (car.boosting || Math.abs(car.drift)>=.09 || car.speed>=160);
}
