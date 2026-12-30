P3D.model({num:'3,005,282',title:'Toy building brick',view:[30,28],action:'Press the bricks together',start:1,
note:'Follows the preferred 2 x 4 brick of Figures 2 to 5: open face up, studs underneath, three tubes inside. The upper brick is shifted two studs lengthwise as in Figures 4 and 5. Sizes are assumed in proportion to the plan and sections.',
build(k){const {PI,mesh,box,cyl,lathe,group,place,glass}=k;
// units ~mm; stud pitch 8. Base plate at the bottom, cavity opens upward (as drawn)
const W=31.8,D=15.8,H=9.6,t=1.2,b=1.2,P=8,SH=1.8,SR=2.4,TR=P*Math.SQRT2/2-SR;
const at=(g,c,p)=>place(mesh(g,c),p);
const base=c=>group(at(box(W,b,D),c,[0,b/2,0]));
const sides=c=>group([-1,1].map(s=>at(box(W,H-b,t),c,[0,b+(H-b)/2,s*(D/2-t/2)])));
const ends=c=>group([-1,1].map(s=>at(box(t,H-b,D-2*t),c,[s*(W/2-t/2),b+(H-b)/2,0])));
const studs=c=>group([-1.5,-.5,.5,1.5].flatMap(i=>[-.5,.5].map(j=>at(cyl(SR,SH),c,[i*P,-SH/2,j*P]))));
const tubes=c=>group([-1,0,1].map(i=>at(lathe([[SR,b],[TR,b],[TR,H],[SR,H],[SR,b]]),c,[i*P,0,0])));
// cavity 15 shown as a faint volume inside the walls
const cav=()=>group(place(mesh(box(W-2*t-.1,H-b-.1,D-2*t-.1),glass('water',.08),{edges:false}),[0,b+(H-b)/2,0]));
// lower brick 2a, whole
const low=group(base('deep'),sides('deep'),ends('deep'),studs('deep'),tubes('deep'));
low.position.y=SH;
// upper brick 2, split by numeral; seated on 2a with its studs inside 2a's cavity
const up=[['10','Base plate',base('blue')],['11','Side walls',sides('blue')],['12','End walls',ends('blue')],
 ['21','Studs underneath',studs('gold')],['22','Inner tubes',tubes('gold')],['15','Cavity',cav()]];
const parts=up.map(([ref,name,o])=>({ref,name,obj:group(place(o,[2*P,0,0]))}));
parts.forEach(p=>p.obj.position.y=SH+H);
parts.push({ref:'2a',name:'Lower brick',obj:low});
return parts},
animate(t,p){const e=t*t*(3-2*t),y=1.8+9.6+(1-e)*9;for(let i=0;i<6;i++)p[i].obj.position.y=y}});
