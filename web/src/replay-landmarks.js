// Die-cut landmarks for the finish map. Each footprint fits inside a
// 34-unit circle including its cream edge and the small paper shadow.
// Specials keep their own landmark even where they share the same floor.
const ink='#122046', cream='#fff6d9', gold='#ffca31', red='#fc4564', blue='#46cbfa';
const prints=new Map([
  ['breakfast', [ // A flaky crescent and its two folded tips.
    'M-23 10Q-24-5-12-10Q-6-17 0-14Q7-17 12-10Q24-5 23 10Q22 18 15 14L8 8Q0 12-8 8L-15 14Q-22 18-23 10Z',
    [gold],['#e97c2b','M-23 9L-15 4Q0 9 15 4L23 9Q22 18 15 14L8 8Q0 12-8 8L-15 14Q-22 18-23 9Z'],
    [null,'M-13-9L-9 8M13-9L9 8M-6-13L-4-7M6-13L4-7'],
    [cream,'M-6-8Q0-14 6-8L-2-7Z',0]
  ]],
  ['unicorn-bedroom', [ // The little train on the toy chest.
    'M-20 8V-16H2V-10H10V-16H19V-9L16-6V3L22 9H18A7 7 0 0 1 4 12H-5A8 8 0 0 1-20 8Z',
    ['#fe74c4'],[blue,'M-21-15Q-23-20-15-20H-3Q4-20 4-15ZM-1-6H14Q19-6 19 3H-1Z'],
    [cream,'M-15-10H-6V-2H-15Z'],[gold,'M-20 4H16L22 9H-20Z'],
    [ink,'M-5 10A7 7 0 1 1-19 10A7 7 0 1 1-5 10M17 11A6 6 0 1 1 5 11A6 6 0 1 1 17 11'],
    [null,'M-12 10H11',3,cream]
  ]],
  ['garage-workshop', [ // The open wrench on the garage cards.
    'M-17 8L1-10Q3-24 15-19L8-12L13-7L20-14Q24-1 10 0L-8 18A7 7 0 1 1-17 8Z',
    [blue],[null,'M-10 9L4-5',3,cream],
    [ink,'M-10 13A3 3 0 1 1-16 13A3 3 0 1 1-10 13Z']
  ]],
  ['sandbox-square', [ // The folded paper boat.
    'M-23-2L-14-1L0-16L14-1L23-2L14 13H-14Z',
    [cream],[gold,'M-23-2L6 4L-14 13Z'],[red,'M23-2L14 13H-14Z'],
    [blue,'M0-16L14-1L0 3Z']
  ]],
  ['forest-picnic', [ // Ladybird on the picnic basket.
    'M-13-8L-17-17L-10-15Q0-24 10-15L17-17L13-8C27 16 0 26 0 17C0 26-27 16-13-8Z',
    [ink],[red,'M0-7C21-18 25 16 4 19ZM0-7C-21-18-25 16-4 19Z'],
    [ink,'M12 0a3 3 0 1 1-6 0a3 3 0 1 1 6 0M-6 0a3 3 0 1 1-6 0a3 3 0 1 1 6 0M12 10a2 2 0 1 1-4 0a2 2 0 1 1 4 0M-8 10a2 2 0 1 1-4 0a2 2 0 1 1 4 0'],
    [null,'M-4-14v2M4-14v2',3,cream]
  ]],
  ['christmas-garden', [ // A carrot nose and a knitted hat.
    'M-16-8Q-16-21 0-19Q16-21 16-8L19-3L16 1Q19 19 0 19Q-19 19-16 1L-19-3Z',
    ['#dcf5ff'],[red,'M-16-6Q-16-21 0-19Q16-21 16-6Z'],
    [gold,'M-18-7H18V-1H-18Z'],[null,'M-7 5v1M7 5v1M-4 13Q0 16 4 13',2.5],
    ['#ff7d26','M-1 6L11 10H-2Z',1]
  ]],
  ['seau-express', [
    'M-18-8Q0-30 18-8V-3L13 17H-13L-18-3Z',
    [gold],[red,'M-16-5H16L13 17H-13Z'],[blue,'M-19-9H19V-3H-19Z'],
    [cream,'M0-2L3 4H9L4 8L5 14L0 11L-5 14L-4 8L-9 4H-3Z',0]
  ]],
  ['grand-detour', [ // The acorn audience.
    'M-17-1Q-21-12-5-13L-3-21L4-20L2-13Q20-14 17-1L14 3Q12 16 0 20Q-12 16-14 3Z',
    ['#9b5334'],['#ffac41','M-14 0H14Q14 14 0 20Q-14 14-14 0Z'],
    [null,'M-6 5v1M6 5v1M-3 10Q0 13 3 10',2.5],
    [null,'M-11-6L-8-8M-4-6L-1-8M3-6L6-8',2,cream]
  ]],
  ['etoile-polaire', [
    'M0-23L7-8L23-6L11 5L14 21L0 13L-14 21L-11 5L-23-6L-7-8Z',
    [gold],['#ff8826','M-14 20L0 6L14 20L0 12Z',0],
    [null,'M-6-2v2M6-2v2M-3 4Q0 7 3 4',2.6],
    [null,'M-16-4L-9-5',2.5,cream]
  ]]
]);

export function printLandmark(ctx,id,x,y,scale) {
  const layers=prints.get(id);
  if (!layers) return;
  const [cut,...inks]=layers;
  const outline=new Path2D(cut);
  ctx.save();
  ctx.translate(x,y);
  ctx.scale(scale,scale);
  ctx.rotate(x<175 ? -.16 : .16);
  ctx.lineCap='round';
  ctx.lineJoin='round';
  ctx.lineWidth=7;
  ctx.strokeStyle='#060d30a0';
  ctx.save();
  ctx.translate(0,3);
  ctx.stroke(outline);
  ctx.restore();
  ctx.strokeStyle=cream;
  ctx.stroke(outline);
  for (const [fill,d,width=2,stroke=ink] of inks) {
    const path=d ? new Path2D(d) : outline;
    if (fill) { ctx.fillStyle=fill; ctx.fill(path); }
    if (width) { ctx.strokeStyle=stroke; ctx.lineWidth=width; ctx.stroke(path); }
  }
  ctx.restore();
}
