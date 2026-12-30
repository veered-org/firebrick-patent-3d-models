// The 3D stage. Runs inside a sandboxed iframe with no network and no access to the page, because the
// model code it runs was written by an AI from a patent's text. The page talks to it only by messages.
import * as THREE from 'three';
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js';
import {RoomEnvironment} from 'three/examples/jsm/environments/RoomEnvironment.js';
import {K,V,PI,mat} from './helpers.js';

const say=(m,t)=>parent.postMessage(m,'*',t);
const VIEWS={front:[0,0],back:[180,0],right:[90,0],left:[-90,0],top:[0,89.9],bottom:[0,-89.9]};
let S=null; // the loaded model

function load(code){
 let spec=null;
 new Function('P3D',code)({model:s=>{spec=s}});
 if(!spec||typeof spec.build!=='function')throw new Error('The script did not call P3D.model({... build ...})');
 const stage=document.getElementById('stage');
 const renderer=new THREE.WebGLRenderer({antialias:true});
 renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFShadowMap;
 renderer.toneMapping=THREE.NeutralToneMapping;renderer.toneMappingExposure=.95;
 const over=document.createElement('canvas');over.className='over';stage.append(renderer.domElement,over);
 const scene=new THREE.Scene();scene.background=new THREE.Color(0xffffff);
 scene.environment=new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(),.04).texture;scene.environmentIntensity=.6;
 const root=new THREE.Group();scene.add(root);
 const built=spec.build(K);if(!Array.isArray(built)||!built.length)throw new Error('build() returned no parts');
 const parts=built.map(p=>{if(!p||!p.obj||!p.obj.isObject3D)throw new Error('A part has no 3D object: '+(p&&p.name));const h=new THREE.Group();h.add(p.obj);root.add(h);return {...p,name:String(p.name||'Part'),ref:p.ref==null?'':String(p.ref),h,ex:V(...(p.explode||[0,0,0]))}});
 // parts with the same name and numeral are one entry in the list and get one label
 const groups=[];for(const p of parts){let g=groups.find(g=>g.name===p.name&&g.ref===p.ref);if(!g)groups.push(g={name:p.name,ref:p.ref,ghost:!!p.ghost,parts:[]});g.parts.push(p);p.gid=groups.indexOf(g)}
 const labels=groups.map(g=>({name:g.name,ref:g.ref,on:true}));
 const setEx=t=>parts.forEach(p=>p.h.position.copy(p.ex).multiplyScalar(t));
 const bb=()=>{root.updateMatrixWorld(true);const b=new THREE.Box3();parts.forEach(p=>{if(p.h.visible)b.expandByObject(p.h)});return b};
 const canEx=parts.some(p=>p.ex.length()>0),canAct=typeof spec.animate==='function',st0=canAct?(spec.start??0):0;
 const ball=()=>{const b=bb();return {b,c:b.getCenter(V()),r:b.getSize(V()).length()/2}};
 setEx(0);if(canAct)spec.animate(st0,parts);const A=ball();if(!(A.r>0)||!isFinite(A.r))throw new Error('The model is empty');
 setEx(1);const B=ball();setEx(0);let C=A;if(canAct){spec.animate(1,parts);C=ball();spec.animate(st0,parts)}
 // unclaimed parts (broken lines in a design patent): see-through with dashed edges
 const dash=new THREE.LineDashedMaterial({color:0x5c6b7a,dashSize:A.r*.02,gapSize:A.r*.014});
 for(const p of parts)p.obj.traverse(o=>{if(p.ghost){if(o.isMesh){o.material=mat('grey',{opacity:.22,roughness:.4});o.castShadow=false}else if(o.isLineSegments){o.material=dash;o.computeLineDistances()}}
  if(o.isMesh){o.userData.m=o.material;o.userData.see=[].concat(o.material).some(m=>m.transparent);o.userData.g=p.gid}});
 const R=Math.max(B.r,C.r);
 const sun=new THREE.DirectionalLight(0xfff6ea,2);sun.position.copy(A.c).add(V(-.7,1.3,.9).multiplyScalar(R*2));sun.target.position.copy(A.c);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);
 Object.assign(sun.shadow.camera,{left:-R*1.2,right:R*1.2,top:R*1.2,bottom:-R*1.2,near:R*.1,far:R*5});sun.shadow.bias=-.0005;sun.shadow.normalBias=R*.004;scene.add(sun,sun.target);
 const floor=new THREE.Mesh(new THREE.CircleGeometry(R*5,64),new THREE.ShadowMaterial({opacity:.13}));floor.rotation.x=-PI/2;floor.position.y=Math.min(A.b.min.y,B.b.min.y)-A.r*.004;floor.receiveShadow=true;scene.add(floor);
 const cam=new THREE.PerspectiveCamera(28,1,A.r*.02,R*80),ctl=new OrbitControls(cam,renderer.domElement);ctl.enableDamping=true;ctl.minDistance=A.r*.6;ctl.maxDistance=R*14;
 S={spec,renderer,over,scene,root,parts,groups,labels,floor,cam,ctl,A,B,C,setEx,canEx,canAct,st0,ex:0,act:st0,sel:new Set(),opt:{style:'both',which:'all',color:'#D42A2A',fade:true},need:true,spin:false,stage,anchors:[],angle:Array.isArray(spec.view)?spec.view:[35,22]};
 size();view('angled');
 ctl.addEventListener('change',()=>S.need=true);ctl.addEventListener('start',()=>{if(S.spin){S.spin=false;say({ev:'spin',on:false})}});
 addEventListener('resize',()=>{const old=S.cam.aspect;size();const f=k=>dist(1,k);S.cam.position.sub(ctl.target).multiplyScalar(f(S.cam.aspect)/f(old)).add(ctl.target);S.need=true});
 picking();requestAnimationFrame(tick);
 return {title:String(spec.title||''),num:String(spec.num||''),note:String(spec.note||''),canEx,canAct,action:String(spec.action||'Move'),start:st0,groups:groups.map(g=>({name:g.name,ref:g.ref,ghost:g.ghost}))}
}

/* ---------- camera ---------- */
const dir=(az,el)=>{az*=PI/180;el*=PI/180;return V(Math.sin(az)*Math.cos(el),Math.sin(el),Math.cos(az)*Math.cos(el))};
const labelled=()=>S.opt.which==='all'||(S.opt.which==='selected'&&S.sel.size>0);
// leave room at both sides for the labels
const dist=(r,asp,lab=labelled())=>{const a=lab?asp*.62:asp;return r/Math.sin(14*PI/180)*(a<1?1/a:1)*1.02};
const frameOf=(e,a)=>({c:S.A.c.clone().addScaledVector(S.B.c.clone().sub(S.A.c),e).addScaledVector(S.C.c.clone().sub(S.A.c),a),r:S.A.r+(S.B.r-S.A.r)*e+(S.C.r-S.A.r)*a});
const actPart=()=>S.canAct&&S.st0<1?Math.max(0,(S.act-S.st0)/(1-S.st0)):0;
function aim(cam,v,asp,e=S.ex,a=actPart(),lab){const [az,el]=v==='angled'?S.angle:VIEWS[v]||S.angle,{c,r}=frameOf(e,a);cam.aspect=asp;cam.updateProjectionMatrix();cam.position.copy(c).addScaledVector(dir(az,el),dist(r,asp,lab));cam.up.set(0,1,0);cam.lookAt(c);cam.updateMatrixWorld();return c}
function view(v){S.ctl.target.copy(aim(S.cam,v,S.cam.aspect));S.ctl.update();S.need=true}
function refit(o){const n=frameOf(S.ex,actPart()),d=n.c.clone().sub(o.c);S.ctl.target.add(d);S.cam.position.add(d).sub(S.ctl.target).multiplyScalar(n.r/o.r).add(S.ctl.target);S.need=true}
function size(){const w=S.stage.clientWidth||600,h=S.stage.clientHeight||400,d=Math.min(devicePixelRatio,2);S.renderer.setSize(w,h);S.over.width=w*d;S.over.height=h*d;S.over.style.width=w+'px';S.over.style.height=h+'px';S.cam.aspect=w/h;S.cam.updateProjectionMatrix();S.need=true}

/* ---------- highlighting ---------- */
function paint(){const on=S.sel.size>0;S.root.traverse(o=>{
  if(o.isMesh&&o.userData.m){const s=S.sel.has(o.userData.g);o.material=!on?o.userData.m:s?mat(S.opt.color,o.userData.see?{opacity:.55,roughness:.4}:{roughness:.5}):S.opt.fade?mat('grey',{opacity:.13,roughness:.6}):o.userData.m;o.castShadow=!o.material.transparent}});
 S.parts.forEach(p=>p.obj.traverse(o=>{if(o.isLineSegments)o.visible=!(on&&S.opt.fade&&!S.sel.has(p.gid))}));S.need=true}

/* ---------- which part is where on screen: every part drawn in its own flat colour, off screen ---------- */
const flat=[],none=new THREE.MeshBasicMaterial({colorWrite:false,depthWrite:false});
const flatMat=i=>flat[i]??=new THREE.MeshBasicMaterial({color:new THREE.Color().setRGB((i+1&255)/255,(i+1>>8)/255,0,THREE.LinearSRGBColorSpace),side:THREE.DoubleSide,toneMapped:false,fog:false});
function idMap(cam,W,H){const {renderer,scene,root,floor}=S,keep=[],fl=floor.visible,bg=scene.background,env=scene.environment;
 root.traverse(o=>{if(o.isLineSegments||o.isLine||o.isPoints){keep.push([o,null,o.visible]);o.visible=false}else if(o.isMesh)keep.push([o,o.material])});
 floor.visible=false;scene.background=new THREE.Color(0);scene.environment=null;const sh=renderer.shadowMap.autoUpdate;renderer.shadowMap.autoUpdate=false;
 const rt=new THREE.WebGLRenderTarget(W,H,{colorSpace:THREE.NoColorSpace}),out=[];
 for(const see of [false,true]){for(const [o,m] of keep)if(m)o.material=!see&&o.userData.see?none:flatMat(o.userData.g??0);
  renderer.setRenderTarget(rt);renderer.clear();renderer.render(scene,cam);const px=new Uint8Array(W*H*4);renderer.readRenderTargetPixels(rt,0,0,W,H,px);out.push(px)}
 renderer.setRenderTarget(null);rt.dispose();renderer.shadowMap.autoUpdate=sh;for(const [o,m,v] of keep)m?o.material=m:o.visible=v;floor.visible=fl;scene.background=bg;scene.environment=env;
 const at=(px,i)=>px[i*4]+px[i*4+1]*256-1;return {W,H,solid:i=>at(out[0],i),all:i=>at(out[1],i)}}
// for each part, the visible spot nearest the middle of what shows of it, as fractions of the picture
function anchors(cam,asp){const W=asp>=1?420:Math.round(420*asp),H=Math.round(W/asp),M=idMap(cam,W,H),n=S.groups.length,res=Array(n).fill(null);
 for(const read of [M.solid,M.all]){const a=Array.from({length:n},()=>({n:0,x:0,y:0,best:1e9}));
  for(let i=0;i<W*H;i++){const g=read(i);if(g>=0&&g<n&&!res[g]){a[g].n++;a[g].x+=i%W;a[g].y+=i/W|0}}
  for(let y=1;y<H-1;y++)for(let x=1;x<W-1;x++){const i=y*W+x,g=read(i);if(g<0||g>=n||res[g]||!a[g].n)continue;const q=a[g],inner=read(i-1)===g&&read(i+1)===g&&read(i-W)===g&&read(i+W)===g,d=(x-q.x/q.n)**2+(y-q.y/q.n)**2+(inner?0:W*W/16);if(d<q.best){q.best=d;q.px=x;q.py=y}}
  a.forEach((q,g)=>{if(!res[g]&&q.n>2&&q.px!=null)res[g]={g,x:(q.px+.5)/W,y:1-(q.py+.5)/H}})}
 return res}

/* ---------- labels ---------- */
function drawLabels(x,W,H,an,k=1){ // k = size factor for small pictures in a sheet
 const o=S.opt,hits=[];if(!labelled())return hits;
 const want=an.filter(a=>a&&S.labels[a.g].on&&(o.which==='all'||S.sel.has(a.g)));if(!want.length)return hits;
 const text=g=>{const l=S.labels[g];return o.style==='num'?(l.ref||l.name):o.style==='name'?l.name:[l.ref,l.name].filter(Boolean).join('  ')};
 const mid=want.reduce((s,a)=>s+a.x,0)/want.length;let L=want.filter(a=>a.x<mid),Rr=want.filter(a=>a.x>=mid);
 const cap=Math.ceil(want.length*.62);const move=(f,t,s)=>{f.sort((a,b)=>s*(a.x-b.x));while(f.length>cap)t.push(f.shift())};move(L,Rr,-1);move(Rr,L,1);
 const most=Math.max(L.length,Rr.length),f=Math.max(8*k,Math.min(Math.min(W/52,H/26)*k,H*.92/most/1.55)),pad=f*.45,colW=W*.2;
 x.font=`${f}px Arial,Helvetica,"Liberation Sans",sans-serif`;x.textBaseline='middle';
 const wrap=s=>{if(x.measureText(s).width<=colW)return [s];const w=s.split(' '),a=[];let c='';for(const t of w){const n=c?c+' '+t:t;if(c&&x.measureText(n).width>colW){a.push(c);c=t}else c=n}a.push(c);if(a.length>3){a.length=3;a[2]=a[2].replace(/.{0,2}$/,'')+'…'}return a.map(l=>{while(l.length>4&&x.measureText(l).width>colW*1.12)l=l.slice(0,-2).replace(/…?$/,'')+'…';return l})};
 for(const [list,left] of [[L,true],[Rr,false]]){list.sort((a,b)=>a.y-b.y);
  const it=list.map(a=>{const t=wrap(text(a.g)),w=Math.max(...t.map(s=>x.measureText(s).width))+pad*2,h=t.length*f*1.2+pad*.8;return {a,t,w,h,y:a.y*H-h/2}});
  const tot=it.reduce((s,i)=>s+i.h,0),gap=Math.min(f*.45,Math.max(1,(H*.97-tot)/Math.max(1,it.length)));
  const lay=()=>{let y=H*.015;for(const i of it){i.y=Math.max(i.a.y*H-i.h/2,y);y=i.y+i.h+gap}y=H*.985;for(const i of [...it].reverse()){i.y=Math.min(i.y,y-i.h);y=i.y-gap}};lay();
  // swap neighbours whose lines cross
  const end=i=>[left?W*.012+i.w:W*.988-i.w,i.y+i.h/2],turn=(p,q,r)=>(q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0]);
  const cross=(i,j)=>{const a=end(i),b=[i.a.x*W,i.a.y*H],c=end(j),d=[j.a.x*W,j.a.y*H];return turn(a,b,c)*turn(a,b,d)<0&&turn(c,d,a)*turn(c,d,b)<0};
  for(let n=0,again=true;again&&n<12;n++){again=false;for(let i=0;i<it.length-1;i++)if(cross(it[i],it[i+1])){[it[i],it[i+1]]=[it[i+1],it[i]];lay();if(cross(it[i],it[i+1])){[it[i],it[i+1]]=[it[i+1],it[i]];lay()}else again=true}}
  for(const i of it){const X=left?W*.012:W*.988-i.w,cy=i.y+i.h/2,ex=left?X+i.w:X,ax=i.a.x*W,ay=i.a.y*H,s=S.sel.has(i.a.g),col=s?o.color:'#2B3646';
   x.lineWidth=Math.max(.8,f*.085);x.strokeStyle='#fff';x.globalAlpha=.75;x.lineWidth*=2.6;line();x.globalAlpha=1;x.lineWidth/=2.6;x.strokeStyle=col;line();
   x.fillStyle=col;x.beginPath();x.arc(ax,ay,f*.2,0,7);x.fill();
   x.beginPath();x.roundRect(X,i.y,i.w,i.h,f*.35);x.fillStyle=s?col:'rgba(255,255,255,.94)';x.fill();x.strokeStyle=s?col:'#C3CAD4';x.lineWidth=Math.max(.7,f*.06);x.stroke();
   x.fillStyle=s?'#fff':'#1F2937';i.t.forEach((t,j)=>x.fillText(t,X+pad,i.y+pad*.4+f*1.2*(j+.5)));hits.push({g:i.a.g,x:X,y:i.y,w:i.w,h:i.h});
   function line(){x.beginPath();x.moveTo(ex,cy);x.lineTo(ax,ay);x.stroke()}}}
 return hits}
function overlay(){const d=S.over.width/S.stage.clientWidth,x=S.over.getContext('2d');x.setTransform(1,0,0,1,0,0);x.clearRect(0,0,S.over.width,S.over.height);x.scale(d,d);S.hits=drawLabels(x,S.stage.clientWidth,S.stage.clientHeight,S.anchors)}

/* ---------- loop and clicks ---------- */
let last=0,lastId=0,settle=false;
function tick(ts){requestAnimationFrame(tick);const dt=Math.min(.05,(ts-last)/1000);last=ts;S.ctl.autoRotate=S.spin;S.ctl.autoRotateSpeed=1.4;S.ctl.update(dt);
 if(S.need||S.spin){S.need=false;settle=true;S.renderer.render(S.scene,S.cam);if(ts-lastId>90)mark(ts)}else if(settle){settle=false;mark(ts)}}
function mark(ts){lastId=ts;if(labelled())S.anchors=anchors(S.cam,S.cam.aspect);overlay()}
function picking(){let d=null;const el=S.renderer.domElement;
 el.addEventListener('pointerdown',e=>d=[e.offsetX,e.offsetY]);
 el.addEventListener('pointerup',e=>{if(!d||Math.hypot(e.offsetX-d[0],e.offsetY-d[1])>5)return;const X=e.offsetX,Y=e.offsetY;let g=(S.hits||[]).find(h=>X>=h.x&&X<=h.x+h.w&&Y>=h.y&&Y<=h.y+h.h)?.g;
  if(g==null){const W=500,H=Math.round(500/S.cam.aspect),M=idMap(S.cam,W,H),i=(H-1-Math.min(H-1,Y/S.stage.clientHeight*H|0))*W+Math.min(W-1,X/S.stage.clientWidth*W|0);g=M.solid(i);if(g<0)g=M.all(i);S.need=true}
  say({ev:'pick',g:g>=0?g:null})})}

/* ---------- pictures ---------- */
function shoot(w,h,v,{lab=true,ex=S.ex,act=S.act,k=1,floor=true,plain=false}={}){ // one picture on a 2D canvas
 const {renderer}=S,cam=v?new THREE.PerspectiveCamera(28,1,S.A.r*.02,S.cam.far):S.cam.clone(),keep=[S.ex,S.act],fl=S.floor.visible;
 S.setEx(ex);if(S.canAct)S.spec.animate(act,S.parts);S.ex=ex;S.act=act;
 if(v)aim(cam,v,w/h,ex,actPart(),lab&&labelled());else{const q=dist(1,w/h)/dist(1,S.cam.aspect);cam.position.sub(S.ctl.target).multiplyScalar(q).add(S.ctl.target);cam.aspect=w/h;cam.updateProjectionMatrix();cam.updateMatrixWorld()}
 S.floor.visible=floor&&cam.position.y>S.floor.position.y;const pr=renderer.getPixelRatio(),sz=renderer.getSize(new THREE.Vector2());renderer.setPixelRatio(1);renderer.setSize(w,h,false);renderer.render(S.scene,cam);
 const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d');x.drawImage(renderer.domElement,0,0);
 if(lab&&!plain)drawLabels(x,w,h,anchors(cam,w/h),k);
 renderer.setPixelRatio(pr);renderer.setSize(sz.x,sz.y);S.floor.visible=fl;[S.ex,S.act]=keep;S.setEx(S.ex);if(S.canAct)S.spec.animate(S.act,S.parts);S.need=true;return c}
const TITLE={angled:'Angled',front:'Front',right:'Right side',left:'Left side',back:'Back',top:'Top',bottom:'Bottom'};
function sheet(w,h,{lab=false,captions=true,plain=false}={}){
 const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,w,h);const cw=w/3|0,ch=h/2|0,cap=captions?Math.round(ch*.07):0;
 const cells=[['angled'],['front'],['right'],['back'],['top'],S.canEx?['angled',{ex:1},'Taken apart']:S.canAct?['angled',{act:1},S.spec.action||'Moved']:['bottom']];
 cells.forEach(([v,o={},t],i)=>{const X=(i%3)*cw,Y=(i/3|0)*ch;x.drawImage(shoot(cw,ch-cap,v,{ex:0,act:S.st0,...o,lab,k:1.5,plain,floor:i===0||!!o.ex}),X,Y);
  if(cap){x.fillStyle='#1F2937';x.font=`600 ${cap*.55}px Arial,Helvetica,"Liberation Sans",sans-serif`;x.textAlign='center';x.textBaseline='middle';x.fillText(t||TITLE[v],X+cw/2,Y+ch-cap/2);x.textAlign='left'}
  x.strokeStyle='#D8DEE6';x.lineWidth=Math.max(1,w/1500);x.strokeRect(X,Y,cw,ch)});return c}

/* ---------- messages from the page ---------- */
const DO={
 load:m=>load(m.code),
 view:m=>view(m.v),
 zoom:m=>{S.cam.position.sub(S.ctl.target).multiplyScalar(m.f).add(S.ctl.target);S.need=true},
 spin:m=>{S.spin=m.on},
 explode:m=>{const o=frameOf(S.ex,actPart());S.ex=m.t;S.setEx(S.ex);refit(o)},
 act:m=>{const o=frameOf(S.ex,actPart());S.act=m.t;S.spec.animate(S.act,S.parts);refit(o)},
 select:m=>{const was=labelled();S.sel=new Set(m.g);paint();relabel(was)},
 labels:m=>{S.labels=m.labels;S.need=true},
 options:m=>{const was=labelled();Object.assign(S.opt,m.o);paint();relabel(was)},
 shot:m=>shoot(m.w,m.h,m.v).toDataURL('image/jpeg',.93),
 sheet:m=>sheet(m.w,m.h,m).toDataURL('image/jpeg',.9),
 check:m=>{const s=S.sel;S.sel=new Set();paint();const c=sheet(1500,1000,{captions:false,plain:true}).toDataURL('image/jpeg',.85);S.sel=s;paint();return c},
};
function relabel(was){if(was!==labelled()){const f=(labelled()?1:-1);const a=dist(1,S.cam.aspect,true)/dist(1,S.cam.aspect,false);S.cam.position.sub(S.ctl.target).multiplyScalar(f>0?a:1/a).add(S.ctl.target)}S.need=true}
addEventListener('message',e=>{if(e.source!==parent||!e.data||!Object.hasOwn(DO,e.data.do))return;const m=e.data;
 try{say({re:m.id,ok:true,v:DO[m.do](m)})}catch(err){const w=/WebGL/.test(err.message)?'webgl':'';say({re:m.id,ok:false,why:w,err:(err.name+': '+err.message).slice(0,400)})}});
say({ev:'ready'});
