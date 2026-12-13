export const mix = (a,b,t) => a+(b-a)*t;
export function smooth(a,b,x) {
  const t = Math.max(0,Math.min(1,(x-a)/(b-a)));
  return t*t*(3-2*t);
}

// Stable value noise on a rotated grid, independent of the order of the bakes.
export function hash(x,y) {
  let n = Math.imul(x,0x1e35a7bd) ^ Math.imul(y,0x93feb2a9) ^ 0x348e08e3;
  n = Math.imul(n ^ (n>>>16),0x7feb352d);
  n = Math.imul(n ^ (n>>>15),0x846ca68b);
  return ((n^(n>>>16))>>>0)/4294967296;
}
export function noise(x,y) {
  const a=.8*x+.6*y, b=.8*y-.6*x;
  const i=Math.floor(a), j=Math.floor(b);
  const u=smooth(0,1,a-i), v=smooth(0,1,b-j);
  return 2*mix(mix(hash(i,j), hash(i+1,j),u),mix(hash(i,j+1),hash(i+1,j+1),u),v)-1;
}
