P3D.model({num:'528,671',title:'Animal-trap',view:[30,35],action:'Spring the trap',start:0,
note:'Follows Figures 1 to 3: set as in Figures 1 and 2, sprung as in Figure 3. Wire gauge, coil turns and wood thickness are assumed.',
build(k){const {PI,mesh,box,cyl,torus,tube,extrude,rect,circle,group}=k;
// x = length (front of trap with the trigger toward +x), z = across, base top at y=0
const L=3,W=1.5,T=.2,cx=.35,cy=.08,r=.012;
const base=mesh(box(L,T,W),'wood',{pos:[0,-T/2,0]});
// transverse coil spring 4 round the z axis at the pivot
const hel=[];for(let i=0;i<=560;i++){const a=i/560*16*2*PI;hel.push([cx+.065*Math.cos(a),cy+.065*Math.sin(a),-.55+1.1*i/560])}
const coil=mesh(tube(hel,r,{seg:900}),'steel',{edges:false});
// inner transverse extension 5 through the coil into both ears
const ext=mesh(tube([[cx,cy,-.68],[cx,cy,.68]],r,{straight:true}),'steel');
// perforated ears 6 with shanks into the base
const ear=z=>group(mesh(torus(.035,.012),'grey',{pos:[cx,cy,z]}),mesh(box(.03,cy-.035,.025),'grey',{pos:[cx,(cy-.035)/2,z]}));
const ears=group(ear(-.66),ear(.66));
// arm 3: wire end carried rearward and bent down into the base
const arm=mesh(tube([[cx,cy-.06,.55],[cx-.05,.012,.55],[-.05,.012,.55],[-.08,-.06,.55]],r,{straight:true}),'steel');
// jaw 2 loop, pivot on the coil axis, points +x when sprung; V-shaped front 8 bent down
const jp=[[0,0,-.58],[.12,0,-.6],[.8,0,-.54],[1.02,0,-.38],[1.08,-.02,-.12],[1.12,-.07,0],[1.08,-.02,.12],[1.02,0,.38],[.8,0,.54],[.12,0,.6],[0,0,.58]];
const jawG=group(mesh(tube(jp,r,{seg:200}),'steel'));jawG.position.set(cx,cy,0);
// trigger pieces: each in its own pivot group at the pintle
const tx=.47,ty=.04,piv=[];
const P=(...o)=>{const g=group(...o);g.position.set(tx,ty,0);piv.push(g);return group(g)};
const plate=extrude(rect(.8,.5,0,.42,0),.06,{holes:[circle(.68,0,.07,28)]});plate.rotateX(-PI/2);plate.translate(0,.03,0);
const trig=P(mesh(plate,'wood'));
const hole=P(mesh(cyl(.07,.062,.07,28),'dark',{pos:[.68,.03,0],edges:false}));
const bottom=P(mesh(box(.22,.012,.22),'grey',{pos:[.68,-.006,0]}));
// catch 10: doubled sheet metal at the rear, rising to a rearward shoulder
const catchP=P(mesh(box(.04,.2,.16),'grey',{pos:[.03,.13,0]}),mesh(box(.09,.015,.16),'grey',{pos:[-.005,.225,0]}),mesh(box(.12,.012,.16),'grey',{pos:[.11,.066,0]}));
const eye=P(mesh(cyl(.022,.18),'grey',{rot:[PI/2,0,0]}));
const pintle=mesh(tube([[tx,-.06,-.12],[tx,ty,-.12],[tx,ty,.12],[tx,-.06,.12]],.009,{straight:true}),'steel');
// locking bar 9 linked to staple 14a at the rear, passing over jaw and coil to the catch
const sx=-1.35;
const staple=mesh(tube([[sx,-.05,-.06],[sx,.1,-.06],[sx,.1,.06],[sx,-.05,.06]],.012,{straight:true}),'steel');
const bl=tx-.03-sx;
const barG=group(mesh(tube([[0,0,0],[.1,.08,0],[bl*.5,.1,0],[bl-.25,.11,0],[bl,.1,0]],r),'steel'));barG.position.set(sx,.1,0);
base.userData.s={jawG,barG,piv};
return [{name:'Wooden base',ref:'1',obj:base},{name:'Spring jaw',ref:'2',obj:group(jawG)},{name:'Arm',ref:'3',obj:arm},
{name:'Coil spring',ref:'4',obj:coil},{name:'Inner extension',ref:'5',obj:ext},{name:'Perforated ears',ref:'6',obj:ears},
{name:'Locking bar',ref:'9',obj:group(barG)},{name:'Catch',ref:'10',obj:catchP},{name:'Hinged trigger',ref:'11',obj:trig},
{name:'Pintle-eye',ref:'13',obj:eye},{name:'Pintle',ref:'14',obj:pintle},{name:'Rear staple',ref:'14a',obj:staple},
{name:'Bait opening',ref:'15',obj:hole},{name:'Bait plate',ref:'16',obj:bottom}]},
animate(t,p){const {jawG,barG,piv}=p[0].obj.userData.s,e=x=>x*x*(3-2*x),cl=x=>Math.max(0,Math.min(1,x));
 const a=e(cl(t*6)),c=e(cl((t-.12)*4)),b=e(cl((t-.3)*3));
 piv.forEach(g=>g.rotation.z=.08*(1-a));
 // bar swings aside and drops to rest on the base top, as in Figure 3
 barG.rotation.set(0,-.7*c,-.06*c);
 jawG.rotation.z=Math.PI*(1-b)}});
