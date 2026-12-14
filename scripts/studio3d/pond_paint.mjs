// Pigments below the ice, in pond texels. Keep the surface normals,
// fractures and the two skaters' actual blade marks above this layer.
export async function underIce(sharp,w,h) {
  const body='M 42 0 C 43 14 26 24 8 21 C -7 19 -12 4 -39 6 C -27 -7 -17 -4 -5 -12 C 17 -28 42 -19 42 0 Z';
  const tail='M -25 0 Q -41 -6 -63 -19 C -62 -6 -55 3 -44 4 Q -56 8 -61 21 Q -37 20 -25 0 Z';
  const fin='M 13 14 C 13 28 -3 36 -19 31 Q -14 19 -4 14 Z';
  const fish=(pose,mark,scales)=>`
    <g transform="${pose}">
      <g transform="translate(-4 11)" opacity=".45" fill="#083f80">
        <path d="${body}"/><path d="${tail}"/>
      </g>
      <g fill="url(#silk)" stroke="#fff1bf" stroke-width="1.4">
        <path d="${tail}"/><path d="${fin}"/><path d="${fin}" transform="scale(1 -1)"/>
      </g>
      <path d="M-34 3 Q-48 1 -58 -12 M-33 5 L-54 15 M7 18 L-9 28 M7 -18 L-9 -28"
            fill="none" stroke="#fff3bd" stroke-width="1.4"/>
      <path d="${body}" fill="url(#${scales})"/>
      <path d="${mark}" fill="#ff5120"/>
      <path d="M-22 2 Q-8 -3 7 0 C5 8 -14 4 -22 2" fill="#ffe887"/>
      <path d="M17 -13 Q22 -17 28 -13 M-8 -9 Q-4 -12 1 -11"
            stroke="#fff8e6" fill="none" stroke-width="2.8" stroke-linecap="round"/>
      ${[-1,1].map(sign=>`
        <g transform="translate(33 ${sign*11})">
          <circle r="4.6" fill="#fffceb"/><circle r="3.6" fill="#202550"/>
          <circle r="1.4" cx="1" cy="-1" fill="white"/>
        </g>`).join('')}
    </g>`;
  const grad=(name,a,b,c)=>`<linearGradient id="${name}" x2="0" y2="1">
    <stop stop-color="${a}"/><stop offset=".43" stop-color="${b}"/>
    <stop offset="1" stop-color="${c}"/></linearGradient>`;
  const bubbles=[[174,137,5],[161,117,2],[186,132,3],[395,199,5],[405,216,2.8],
    [389,211,1.7],[384,225,4],[132,290,2],[122,284,4],[451,99,3],[460,102,1.8]];
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 572 396" width="${w*3}" height="${h*3}">
    <defs>
      ${grad('silk','#fff5c8','#ff9e37','#ff6915')}
      ${grad('gold','#ff5e13','#ffcb35','#fc6a0c')}
      ${grad('pearl','#fbbf81','#fff9e9','#fbceb6')}
    </defs>
    ${fish('translate(146 183) rotate(-53) scale(1.08)',
      'M-24 0 Q-9 -8 -6 -9 Q7 0 14 -12 C18 5 -2 17 -13 7 Z M26 -7 a9 8 0 1 1 -1 0','pearl')}
    ${fish('translate(433 164) rotate(139) scale(.96)',
      'M-18 2 Q-6 -11 4 -10 C10 0 0 8 7 19 Q-8 16 -18 2 M28 -7 a6 5 0 1 1 -1 0','gold')}
    ${bubbles.map(([x,y,r])=>`<g transform="translate(${x} ${y})">
      <circle r="${r}" fill="#439ada" stroke="#d8fcff" stroke-width="1.4"/>
      <circle cx="${-.28*r}" cy="${-.35*r}" r="${.32*r}" fill="#ffffff"/></g>`).join('')}
  </svg>`;
  return sharp(Buffer.from(svg)).resize(w,h).ensureAlpha().raw().toBuffer();
}
