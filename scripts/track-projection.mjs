// The playfield corners are measured on the finished diorama, clockwise from
// the far left. Solve the perspective transform from the unit square.
export function projection({corners, rise, anchors}, {x:width,y:depth}) {
  const [[ax,ay],[bx,by],[cx,cy],[dx,dy]]=corners;
  const u=bx-cx, v=dx-cx, w=ax-bx+cx-dx;
  const r=by-cy, s=dy-cy, t=ay-by+cy-dy;
  const det=u*s-r*v;
  const g=(w*s-t*v)/det, h=(u*t-r*w)/det;
  const p=(a,b,d,x,y)=>((b-a+g*b)*x+(d-a+h*d)*y+a)/(g*x+h*y+1);
  const plane=(x,y,z=0)=>{
    const i=x/width, j=1-y/depth;
    return [p(ax,bx,dx,i,j)+rise[0]*z/800, p(ay,by,dy,i,j)+rise[1]*z/800];
  };
  if (!anchors) return plane;

  // The illustrated bed, ramps and tunnel are at different heights. Register
  // their surveyed endpoints (metres) and interpolate residual parallax locally.
  const controls = [...anchors,[0,0,0,dx,dy],[width/800,0,0,cx,cy],
    [width/800,depth/800,0,bx,by],[0,depth/800,0,ax,ay]];
  const offsets = controls.map(([mx,my,mz,u,v])=>{
    const x=mx*800, y=my*800, [a,b]=plane(x,y,mz*800);
    return {x,y,du:u-a,dv:v-b};
  });
  return (x,y,z=0)=>{
    const [u,v]=plane(x,y,z);
    let du=0,dv=0,weight=1;
    for (const a of offsets) {
      const d2=((x-a.x)**2+(y-a.y)**2)/(500**2);
      const w=Math.exp(-d2)/Math.max(d2,1e-12);
      du+=w*a.du; dv+=w*a.dv; weight+=w;
    }
    return [u+du/weight,v+dv/weight];
  };
}

// Apply the lateral displacement BEFORE projection. Rotating a screen-space
// normal would skew both the gate width and its angle in a three-quarter view.
export function projectGate(gate, project) {
  const {x,y,z,dx,dy,width}=gate;
  const at = distance=>project(x-dy*distance,y+dx*distance,z);
  return {center:at(0),left:at(width/2),right:at(-width/2)};
}

export function layoutData(course, camera) {
  const stable = n=>Math.round(n*1e6);
  return JSON.stringify([
    camera,
    course.route.map(({x,y})=>[x,y].map(stable)),
    course.gateGeometry.map(({x,y,z,dx,dy,width})=>[x,y,z,dx,dy,width].map(stable))
  ]);
}
