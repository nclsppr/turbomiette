import { Group, Mesh, MeshBasicMaterial, OctahedronGeometry } from 'three/webgpu';

// A short fan of warm metal sparks on either side of the rear axle.
export function makeDriftSparks(scene) {
  const root = new Group();
  const geometry = new OctahedronGeometry(1);
  const gold = new MeshBasicMaterial({color:0xffcb43, toneMapped:false});
  const ivory = new MeshBasicMaterial({color:0xfff0a1, toneMapped:false});
  const sparks=[];
  for(const side of [-1,1]) {
    for(let i=0;i<4;i++) {
      const spark=new Mesh(geometry,i%2 ? gold : ivory);
      spark.rotation.z=.26 + i*.12;
      spark.rotation.y=side*(.35 + i*.15);
      root.add(spark);sparks.push({spark,side,i});
    }
  }
  root.visible=false;scene.add(root);
  let age=1;
  return (player,dt,rewarded,reduced)=>{
    if(reduced) {root.visible=false;age=1;return;}
    if(rewarded) {
      root.position.set(player.x/100,player.height,-player.y/100);
      root.rotation.y=player.heading;age=0;
    }
    age+=dt;
    root.visible=age<.30;
    if(!root.visible)return;
    const t=age/.30, size=1-t;
    for(const {spark,side,i} of sparks) {
      spark.position.set(-.16-t*(.29+i*.072),.045+.15*Math.sin(t*Math.PI)*(1+i*.12),side*(.14+t*(.12+i*.045)));
      spark.scale.set(size*(.048+i*.007),size*.012,size*.011);
    }
  };
}
