// Paper souvenirs printed behind the circuit. Positions are in the
// 320 × 200 plan, with a different empty spot for each special stage.
const places=new Map([
  ['breakfast',[39,31,0.63,-10]],
  ['unicorn-bedroom',[47,91,0.99,-10]],
  ['garage-workshop',[274,101,0.99,8]],
  ['sandbox-square',[132,102,1.22,-9]],
  ['forest-picnic',[166,84,0.84,-8]],
  ['christmas-garden',[110,105,1,8]],
  ['seau-express',[266,41,0.91,7]],
  ['grand-detour',[157,81,0.88,7]],
  ['etoile-polaire',[166,74,0.85,-7]]
]);

const smile=`<g stroke="none" fill="#202445">
  <circle cx="-6" r="2"/><circle cx="6" r="2"/>
  <path d="M-3 3Q0 7 3 3" fill="none" stroke="#202445" stroke-width="1.8"/>
  <path d="M-10 3h2M8 3h2" stroke="#ff7291" stroke-width="3"/>
</g>`;

// A single die-cut silhouette gives each drawing a cream rim and a
// short paper shadow, even where the antenna or fins stick out.
const drawings=new Map([
  ['breakfast',[
    'M-21-5Q-24-25-8-20Q5-30 10-12L18-12Q26-12 23-4C34 17 10 25-11 18L-26 10Z',
    `<path fill="#bdeffd" d="M-11 0C-35-20-11-28-5-11C-2-30 18-20 2-3Z"/>
    <path d="M-14-15L-9-8M3-15L0-9" stroke="white"/>
    <path fill="#222549" d="M-17 2L-26 9L-15 11M10-6L14-13M17-4L21-9"/>
    <circle cx="14" cy="-13" r="2"/><circle cx="21" cy="-9" r="2"/>
    <ellipse cy="6" rx="22" ry="14" fill="#ffcb27"/>
    <path d="M-13-5Q-19 7-11 18L-6 19Q-13 7-7-7ZM-2-8Q-9 8 0 20H5Q-3 6 3-8Z" fill="#38294a" stroke="none"/>
    <path d="M6-3Q10-3 13-1" fill="none" stroke="#fff9a4"/>
    <g transform="translate(11 6) scale(.76)">${smile}</g>`
  ]],
  ['unicorn-bedroom',[
    'M1-25A24 24 0 1 0 24 8L25-9L19-16L6-12Z',
    `<path fill="#ffb729" d="M1-24A23 23 0 1 0 22 9A21 21 0 0 1 1-24Z"/>
    <path fill="#ffe784" stroke="none" d="M-3-22C-25-19-27 16-4 18Q6 20 13 14C-7 14-15-8-3-22Z"/>
    <path d="M-15-5Q-14 0-9-2" fill="none"/><path d="M-16 1h3" stroke="#ff8a90" stroke-width="3"/>
    <path fill="white" d="M-7 20C-16 20-16 9-8 9C-6-1 9-2 12 7C24 4 28 20 17 20Z"/>
    <path d="M-7 16H13" stroke="#c9e7fc"/>
    <path fill="#fff5a7" d="M14-18L17-12L24-11L19-6L20 1L14-2L8 1L9-6L4-11L11-12Z"/>`
  ]],
  ['garage-workshop',[
    'M-7-16A7 7 0 1 1 7-16H14Q21-16 21-6L26-5V9H21Q21 19 12 19H-12Q-21 19-21 9H-26V-5L-21-6Q-21-16-14-16Z',
    `<path d="M0-13V-21" stroke-width="4"/><circle cy="-21" r="4" fill="#ff5275"/>
    <rect x="-25" y="-4" width="50" height="13" rx="3" fill="#ff943c"/>
    <rect x="-20" y="-14" width="40" height="32" rx="8" fill="#6acde3"/>
    <rect x="-18" y="-12" width="36" height="25" rx="6" fill="#d9fbff" stroke="none"/>
    <rect x="-15" y="-7" width="30" height="19" rx="6" fill="#25335c"/>
    <path d="M-8-1V3M8-1V3" stroke-width="4" stroke="#64ffec"/>
    <path d="M-3 5Q0 9 3 5" fill="none" stroke="#ffdf58"/>
    <path d="M-6-10H6" stroke="#578db2"/>`
  ]],
  ['sandbox-square',[
    'M-23-3Q-19-12-8-13Q-10-25 1-25L11-23L9-10L14-4L24-11Q31-3 22 8Q10 25-13 19Q-29 13-23-3Z',
    `<path d="M0-10Q2-23 8-18M0-10Q-2-26-8-21" stroke="#0a5589" stroke-width="5" fill="none"/>
    <path d="M0-10Q2-23 8-18M0-10Q-2-26-8-21" stroke="#64e8f0" fill="none"/>
    <path fill="#399cec" d="M-23 3C-23-14 0-18 9-2Q12 5 17 3Q13-8 25-10Q27-3 23 1Q29 9 17 8C13 23-23 26-23 3Z"/>
    <path stroke="none" fill="#b5f2f5" d="M-21 7Q-5 16 15 9C8 22-17 22-21 7Z"/>
    <path d="M-16-5Q-13-8-9-8" stroke="#8ff5ff" fill="none"/>
    <path d="M3 9Q14 4 9 14Q3 17 3 9Z" fill="#1682d5"/>
    <g transform="translate(-8 3) scale(.92)">${smile}</g>`
  ]],
  ['forest-picnic',[
    'M-24 0Q-22-24 0-24Q22-24 24 0Q24 6 15 6L21 18Q14 25-1 23Q-26 25-22 10L-16 5Q-24 5-24 0Z',
    `<path d="M-8 20Q-23 20-22 8Q-9 8-8 20ZM9 20Q12 6 20 8Q21 20 9 20Z" fill="#9eda47"/>
    <path fill="#ffefbb" d="M-11 0Q-21 24 0 22Q21 24 11 0Z"/>
    <path fill="#fb4f4e" d="M-23-1C-19-29 19-29 23-1Q23 5 12 4Q0 2-12 4Q-23 5-23-1Z"/>
    <path d="M-18-1Q0-5 18-1" stroke="#d62e48" fill="none" stroke-width="5"/>
    <g fill="#fffbe1" stroke="none"><circle cy="-13" r="5"/><circle cx="-13" cy="-6" r="3.5"/><circle cx="13" cy="-6" r="3.5"/></g>
    <g transform="translate(0 11)">${smile}</g>`
  ]],
  ['christmas-garden',[
    'M-18-6Q-18-24 0-24Q19-24 18-5Q31 10 21 13L15 22Q9 27 0 23Q-14 27-17 20L-21 13Q-32 10-18-6Z',
    `<path fill="#ffa929" d="M-16 20Q-10 14-1 20Q-8 28-16 20ZM1 20Q10 14 16 20Q8 28 1 20Z"/>
    <path fill="#293258" d="M-16-3C-20-28 20-28 16-3Q31 16 17 10C12 24-12 24-17 10Q-31 16-16-3Z"/>
    <path stroke="none" fill="#fffcf4" d="M0-11C-16-24-22 0 0 2C22 0 16-24 0-11ZM-12 5Q-15 18 0 18Q15 18 12 5Z"/>
    <circle cx="-7" cy="-7" r="1.3"/><circle cx="7" cy="-7" r="1.3"/>
    <path d="M-4-4L0-6L4-4L0 0Z" fill="#ffb72f" stroke-width="1.5"/>
    <path fill="#ff3a60" d="M-16-2Q0 3 16-2L17 4L9 5L13 14L6 16L2 6L-16 4Z"/>
    <path d="M-9 1v3M-3 2v3M4 2v3M10 1v3M7 11l3-1" stroke="#ffe6ab"/>`
  ]]
]);

export function souvenirBounds(course) {
  const place=places.get(course.id);
  if (!place || course.sprintLeg) return null;
  const [x,y,k]=place;
  return {x,y,radius:34*k};
}

export function souvenir(course) {
  const place=places.get(course.id), drawing=drawings.get(course.trackID ?? course.id);
  if (!place || !drawing) return '';
  const [x,y,scale,angle]=place, [outline,art]=drawing;
  return `<g id="souvenir" transform="translate(${x} ${y}) scale(${scale}) rotate(${angle})" stroke="#19234c" stroke-width="2.2">
    <defs><path id="cut" d="${outline}"/></defs>
    <use href="#cut" y="3" opacity=".22" stroke-width="7"/>
    <use href="#cut" fill="#fffdf1" stroke="#fffdf1" stroke-width="7"/>
    ${art}
  </g>`;
}
