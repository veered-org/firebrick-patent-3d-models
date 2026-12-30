P3D.model({num:'6,612,440',title:'Banana protective device',view:[20,40],action:'Close the case',start:0,
note:'Follows Figures 1 to 3: two banana-shaped U-section shells hinged along their outer curved edges. The hinge is simplified to a pivot at the point where the shells touch, and the hole pattern is approximated.',
build(k){const {PI,mesh,box,cyl,tube,loft,group,place,merge}=k;
// inches; open position lies flat as in Fig. 1, both shells opening upward, hinge along z at x=0
const ro=1,ri=.85,N=48,B=1.6;
const F=s=>Math.max(.14,Math.pow(1-Math.abs(s)**3,.5));
const P=(s,u,v,sx)=>{const f=F(s),L=Math.hypot(2*B*s,5),nx=5/L,nz=-2*B*s/L,cx=ro+B*s*s;return [sx*(cx+nx*u*f),v*f,5*s+nz*u*f]};
const shellGeo=sx=>{const rings=[];for(let i=0;i<=N;i++){const s=-1+2*i/N,r=[];
  for(let j=0;j<=14;j++){const a=PI*j/14;r.push(P(s,ro*Math.cos(a),-ro*Math.sin(a),sx))}
  for(let j=14;j>=0;j--){const a=PI*j/14;r.push(P(s,ri*Math.cos(a),-ri*Math.sin(a),sx))}
  rings.push(r)}return loft(rings)};
// curved foam pad lying on the inner surface at the bottom of the U, following the shell's bend
const padGeo=(s0,sx)=>{const rings=[];for(let i=0;i<=8;i++){const s=s0-.13+.26*i/8,r=[];
  for(let j=0;j<=10;j++){const a=PI/2-.4+.8*j/10;r.push(P(s,(ri-.01)*Math.cos(a),-(ri-.01)*Math.sin(a),sx))}
  for(let j=10;j>=0;j--){const a=PI/2-.4+.8*j/10;r.push(P(s,(ri-.16)*Math.cos(a),-(ri-.16)*Math.sin(a),sx))}
  rings.push(r)}return loft(rings)};
const padS=[-.64,0,.64];
const shell=(sx,c)=>{
  const wall=mesh(shellGeo(sx),c,{edges:50});
  // plate-like ledge on the inner curved edge at mid-length, top flush with the rim
  const ledge=mesh(box(.4,.12,1.0),c,{pos:[sx*(2*ro+.14),-.06,0]});
  // strip lies on the rim and the ledge top, as in Fig. 2
  const velcro=mesh(box(.44,.03,.9),'dark',{pos:[sx*(2*ro+.08),.015,0]});
  const pads=group(padS.map(s=>mesh(padGeo(s,sx),'cream')));
  const holes=[];for(let i=0;i<=34;i++){const s=-.9+1.8*i/34;const nearPad=padS.some(p=>Math.abs(p-s)<.2);
   for(const u of [-.6,-.45,-.3,-.15,0,.15,.3,.45,.6]){if(nearPad&&Math.abs(u)<.45)continue;const f=F(s),p=P(s,u,0,sx);
    const gi=cyl(.03,.012,.03,10);gi.translate(p[0],-f*Math.sqrt(ri*ri-u*u)+.008,p[2]);holes.push(gi);
    const go=cyl(.03,.012,.03,10);go.translate(p[0],-f*Math.sqrt(ro*ro-u*u)-.008,p[2]);holes.push(go)}}
  const perf=mesh(merge(holes),'black',{edges:false});
  return {wall,ledge,velcro,pads,perf}};
const R=shell(1,'blue'),Lf=shell(-1,'deep');
const edgePts=sx=>Array.from({length:21},(_,i)=>{const s=-.9+1.8*i/20,p=P(s,-(ro+ri)/2,0,sx);p[1]=.025;return p});
const rib=mesh(tube(edgePts(1),.035),'gold');
const groove=mesh(tube(edgePts(-1).map(p=>[p[0],.004,p[2]]),.03),'black',{edges:false});
const hinge=mesh(cyl(.06,1.2),'grey',{rot:[PI/2,0,0]});
return [
{ref:'12',name:'First cover shell',obj:group(R.wall)},
{ref:'19',name:'First shell ledge',obj:group(R.ledge)},
{ref:'18',name:'Rib along hinge edge',obj:group(rib)},
{ref:'28',name:'First shell air holes',obj:group(R.perf)},
{ref:'30',name:'First shell foam pads',obj:group(R.pads),explode:[0,.6,0]},
{ref:'31',name:'First fastener strip',obj:group(R.velcro),explode:[0,.4,0]},
{ref:'20',name:'Second cover shell',obj:group(Lf.wall)},
{ref:'27',name:'Second shell ledge',obj:group(Lf.ledge)},
{ref:'26',name:'Groove for the rib',obj:group(groove)},
{ref:'29',name:'Second shell air holes',obj:group(Lf.perf)},
{ref:'30',name:'Second shell foam pads',obj:group(Lf.pads),explode:[0,.6,0]},
{ref:'31',name:'Second fastener strip',obj:group(Lf.velcro),explode:[0,.4,0]},
{name:'Hinge',obj:group(hinge)}]},
animate(t,p){const e=t*t*(3-2*t);for(let i=6;i<=11;i++)p[i].obj.rotation.z=-Math.PI*e;}});
