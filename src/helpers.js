// Drawing helpers handed to every model as k. Their comments double as the manual Claude reads (see prompt.js).
import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {toCreasedNormals,mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
// --- manual starts here ---
const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z), PI=Math.PI;
const COL={blue:0xa9c4e8,deep:0x6f95cc,gold:0xe8cf8a,cream:0xf5ead0,white:0xf4f6f8,grey:0xb9c1c9,dark:0x4a5663,black:0x2b3138,red:0xc9705f,green:0x9dbf9a,wood:0xd9b98c,skin:0xe3c3a8,rose:0xe3b3b0,water:0x7fb8e8,steel:0xcfd6dc};
const mats={};
function mat(c='blue',o={}){const key=c+JSON.stringify(o);if(mats[key])return mats[key];
 const m=new THREE.MeshStandardMaterial({color:COL[c]??c,roughness:.55,metalness:0,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:1,...o});
 if(m.opacity<1){m.transparent=true;m.depthWrite=false}return mats[key]=m}
const glass=(c='blue',opacity=.3)=>mat(c,{opacity,roughness:.1});
const line=new THREE.LineBasicMaterial({color:0x1f2a37});
// mesh with drawing-style edge lines; o: {edges:false | angle, pos:[x,y,z], rot:[x,y,z]}
function mesh(g,m='blue',o={}){if(typeof m==='string'||typeof m==='number')m=mat(m);const r=new THREE.Mesh(g,m);r.castShadow=r.receiveShadow=!m.transparent;
 if(o.edges!==false){const e=new THREE.LineSegments(new THREE.EdgesGeometry(g,o.edges??32),line);r.add(e)}
 if(o.pos)r.position.set(...o.pos);if(o.rot)r.rotation.set(...o.rot);return r}
const crease=(g,a=.6)=>toCreasedNormals(g.index?g.toNonIndexed():g,a);
const v2=p=>new THREE.Vector2(p[0],p[1]);
const box=(w,h,d,r=0)=>r?new RoundedBoxGeometry(w,h,d,4,Math.min(r,w/2-1e-4,h/2-1e-4,d/2-1e-4)):new THREE.BoxGeometry(w,h,d);
const cyl=(r1,h,r2=r1,seg=64)=>new THREE.CylinderGeometry(r2,r1,h,seg); // r1 bottom, r2 top, along y, centred
const sphere=(r,...a)=>new THREE.SphereGeometry(r,48,32,...a);
const torus=(R,r,arc=2*PI)=>new THREE.TorusGeometry(R,r,20,96,arc);
// solid of revolution about y from a [r,y] profile (repeat the first point to close it)
const lathe=(pts,arc=2*PI,start=0)=>crease(new THREE.LatheGeometry(pts.map(v2),arc<6.28?48:96,start,arc));
// smooth 2D curve through points
const smooth=(pts,n=48,closed=false)=>{const c=new THREE.CatmullRomCurve3(pts.map(p=>V(p[0],p[1],0)),closed,'centripetal');return c.getPoints(n).map(p=>[p.x,p.y])};
// polygon with rounded corners -> points. r = radius or array per corner
function round(pts,r,n=6){const out=[],N=pts.length;for(let i=0;i<N;i++){const a=v2(pts[(i+N-1)%N]),b=v2(pts[i]),c=v2(pts[(i+1)%N]);let q=Array.isArray(r)?r[i]:r;
 q=Math.min(q,a.distanceTo(b)/2,b.distanceTo(c)/2);if(!q){out.push([b.x,b.y]);continue}
 const s=b.clone().add(a.sub(b).setLength(q)),e=b.clone().add(c.sub(b).setLength(q));
 for(let j=0;j<=n;j++){const t=j/n,u=1-t;out.push([u*u*s.x+2*u*t*b.x+t*t*e.x,u*u*s.y+2*u*t*b.y+t*t*e.y])}}return out}
const circle=(x,y,r,n=40)=>Array.from({length:n},(_,i)=>[x+r*Math.cos(2*PI*i/n),y+r*Math.sin(2*PI*i/n)]);
const rect=(w,h,r=0,x=0,y=0)=>{const p=[[x-w/2,y-h/2],[x+w/2,y-h/2],[x+w/2,y+h/2],[x-w/2,y+h/2]];return r?round(p,r):p};
// extrude an outline (xy) along z by d, centred on z=0. holes = array of outlines
function extrude(pts,d,{holes=[],bevel=0,angle=.6}={}){const s=new THREE.Shape(pts.map(v2));s.holes=holes.map(h=>new THREE.Path(h.map(v2)));
 const g=new THREE.ExtrudeGeometry(s,{depth:d-2*bevel,bevelEnabled:!!bevel,bevelSize:bevel,bevelThickness:bevel,bevelOffset:-bevel,bevelSegments:3,curveSegments:24});
 g.translate(0,0,-d/2+bevel);return crease(g,angle)}
// round bar along points ([x,y,z]); options closed, straight (no smoothing)
function tube(pts,r,{closed=false,straight=false,seg=120,caps=true}={}){let c;const P=pts.map(p=>V(...p));
 if(straight){c=new THREE.CurvePath();for(let i=0;i<P.length-1;i++)c.add(new THREE.LineCurve3(P[i],P[i+1]));if(closed)c.add(new THREE.LineCurve3(P.at(-1),P[0]))}
 else c=new THREE.CatmullRomCurve3(P,closed,'centripetal');
 const g=[new THREE.TubeGeometry(c,seg,r,16,closed)];
 if(!closed&&caps)for(const [p,t] of [[c.getPointAt(0),c.getTangentAt(0)],[c.getPointAt(1),c.getTangentAt(1)]]){const k=new THREE.CircleGeometry(r,16);k.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0,0,1),t));k.translate(p.x,p.y,p.z);g.push(k)}
 return crease(mergeGeometries(g.map(x=>x.toNonIndexed())),.8)}
// flat ribbon along points: width w along `side`, thickness t
function strap(pts,w,t,side=[0,0,1],seg=80){const c=new THREE.CatmullRomCurve3(pts.map(p=>V(...p)),false,'centripetal'),S=V(...side).normalize(),R=[];
 for(let i=0;i<=seg;i++){const p=c.getPointAt(i/seg),T=c.getTangentAt(i/seg),n=T.clone().cross(S).normalize(),s=n.clone().cross(T).normalize();
  R.push([[1,1],[-1,1],[-1,-1],[1,-1]].map(([a,b])=>p.clone().addScaledVector(s,a*w/2).addScaledVector(n,b*t/2)))}return loft(R)}
// skin through rings of equal point count (each ring = array of Vector3 or [x,y,z]); capped ends
function loft(rings,{caps=true,closed=false,angle=.6}={}){const R=rings.map(r=>r.map(p=>Array.isArray(p)?V(...p):p)),n=R[0].length,pos=[];const tri=(a,b,c)=>pos.push(a.x,a.y,a.z,b.x,b.y,b.z,c.x,c.y,c.z);
 for(let i=0;i<R.length-(closed?0:1);i++){const A=R[i],B=R[(i+1)%R.length];for(let j=0;j<n;j++){const k=(j+1)%n;tri(A[j],B[j],B[k]);tri(A[j],B[k],A[k])}}
 if(caps&&!closed)for(const [r,f] of [[R[0],1],[R.at(-1),0]]){const c=r.reduce((s,p)=>s.add(p),V()).multiplyScalar(1/n);for(let j=0;j<n;j++){const k=(j+1)%n;f?tri(c,r[j],r[k]):tri(c,r[k],r[j])}}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.computeVertexNormals();return toCreasedNormals(g,angle)}
// superellipse ring in the xz plane at height y (exp 2 = ellipse, 4+ = rounded box)
const ring=(rx,rz,y=0,exp=2,cx=0,cz=0,n=72)=>Array.from({length:n},(_,i)=>{const a=2*PI*i/n,c=Math.cos(a),s=Math.sin(a),f=v=>Math.sign(v)*Math.pow(Math.abs(v),2/exp);return V(cx+rx*f(c),y,cz+rz*f(s))});
const group=(...o)=>{const g=new THREE.Group();o.flat().forEach(x=>x&&g.add(x));return g};
const place=(o,pos=[0,0,0],rot=[0,0,0],s=1)=>{o.position.set(...pos);o.rotation.set(...rot);Array.isArray(s)?o.scale.set(...s):o.scale.setScalar(s);return o};
const K={THREE,V,PI,mat,glass,mesh,box,cyl,sphere,torus,lathe,smooth,round,circle,rect,extrude,tube,strap,loft,ring,group,place,crease,merge:g=>mergeGeometries(g.map(x=>x.index?x.toNonIndexed():x)),lerp:(a,b,t)=>a+(b-a)*t,ease:t=>t*t*(3-2*t)};
export {K,V,PI,mat};
