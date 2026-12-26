// حركات الوضوء: كل حركة لمسة على سطح الوجه أو الذراع أو القدم، تُحسب من مقاسات كل شخصية.
// محور x في كل ذراع يتجه إلى خارج جهتها، فالحركة نفسها تصلح لليمنى واليسرى.
function Wudu3D(T,{V,L,handQ,flat,signs,mat,ball,canvasTex}){
const {sin,cos,PI,max,min}=Math,TAP=[0,.72,.6];
const add=(a,b,k=1)=>a.map((v,i)=>v+b[i]*k),nrm=a=>{const l=Math.hypot(...a)||1;return a.map(v=>v/l);};
// الجلسة على المقعد، والانحناءات
const SIT={p:[.45,-.1],t:.2,n:.3,h:.35,f:[.36,0],g:[.36,0],k:0},LEAN={t:.42,n:.6,h:.62},FOOT={t:1.0,n:1.0,h:1.0};
const spine=(b,u)=>[b.p[0]+cos(b.t)*L.torso*u,b.p[1]+sin(b.t)*L.torso*u];
// نقطة على سطح الرأس في اتجاه d من مركزه، مع اتجاهها إلى الخارج
function hit(D,d,c=[0,.06,-.015]){
  const {r,p}=D,q=nrm(d),inside=P=>{const y=P[1];if(y>=r[0][0]||y<=r[r.length-1][0]) return false;let i=0;while(r[i+1][0]>y) i++;const u=(r[i][0]-y)/(r[i][0]-r[i+1][0]),m=k=>r[i][k]+(r[i+1][k]-r[i][k])*u,zc=(m(3)+m(4))/2,hd=(m(3)-m(4))/2,w=P[2]>zc?m(1):m(2);return Math.abs(P[0]/w)**p+Math.abs((P[2]-zc)/hd)**p<1;};
  let a=.02,b=.4;for(let i=0;i<22;i++){const m=(a+b)/2;inside(add(c,q,m))?a=m:b=m;}return add(c,q,a);
}
// من إطار الرأس إلى إطار الجسم
function onHead(b,yaw=0){const nb=spine(b,1),o=[0,nb[0]+cos(b.n)*L.neck,nb[1]+sin(b.n)*L.neck],h=b.h*(1-Math.abs(yaw)*.45),rot=([x,y,z])=>[x,y*cos(h)-z*sin(h),y*sin(h)+z*cos(h)];return {pt:P=>add(o,rot(P)),dir:rot};}
// كف تلمس النقطة S: الأصابع نحو d، وباطن الكف نحو n
const palm=(S,d,n,e=[.8,-.5,-.3],at=.075)=>{d=nrm(d);n=nrm(n);return {w:add(add(S,d,-at),n,-.021),d,n,e};};
const REST=b=>b.t>.8?palm([.135,.5,.42],[-.1,-.5,.85],[-.2,-.9,-.36],[1,.25,-.25]):palm([.1,.565,.25],[-.1,-.42,.9],[0,-.93,-.36],[.9,-.1,-.5]);
// مفتاح كامل من جسم وذراعين
function key(b0,R,Lf,x={}){
  const b={...SIT,...b0},q=a=>handQ([-a.d[0],a.d[1],a.d[2]],[-a.n[0],a.n[1],a.n[2]]);R=R||REST(b);Lf=Lf||REST(b);
  return flat({...b,a:R.w,e:R.e,Q:q(R),l:Lf.w,le:Lf.e,LQ:q(Lf),x:[x.yaw||0,x.lr||0,x.ll||0,x.tap||0,x.cup||0,x.dr||0]});
}
const both=(b,f,x)=>key(b,f,f,x);
// موضع المرفق والرسغ كما يرسمهما الهيكل
function bones(b0,A,P){const b={...SIT,...b0},s=spine(b,.86),sh=[.165,...s];let u=add(A.w,sh,-1),d=min(Math.hypot(...u),P.up+P.fore-.003);u=nrm(u);const w=add(sh,u,d),a=(P.up**2-P.fore**2+d*d)/(2*d),h=Math.sqrt(max(0,P.up**2-a*a)),dt=A.e.reduce((t,v,i)=>t+v*u[i],0),pl=nrm(add(A.e,u,-dt));return {el:add(add(sh,u,a),pl,h),w};}
// ===== الحركات: [المفتاح، مدته] =====
// كل حركة: قبل، ودورة تتكرر، وبعد. d موضع القطرات
function acts(P){
  const D=HEADS[P.o.head],face=(b,d,yaw)=>{const H=onHead(b,yaw),s=hit(D,d);return {S:H.pt(s),H};},LN={...LEAN},T0=TAP;
  const cup2=palm([.035,T0[1]-.13,T0[2]],[-.3,.05,1],[-.35,.9,-.1],[.9,-.5,-.2]),cup1=palm([-.0,T0[1]-.13,T0[2]],[-.45,.05,.9],[-.1,1,-.05],[.9,-.5,-.2]);
  const A={};
  // غسل الكفين
  {const m=k=>{const y=T0[1]-.16;return [palm([.012,y,T0[2]-.02+k*.035],[-.12,-.12,1],[-1,.12,0],[.9,-.5,-.2]),palm([.012,y+.01,T0[2]-.02-k*.035],[-.12,-.12,1],[-1,-.12,0],[.9,-.5,-.2])];};
   const g=(k,x)=>key(LN,...m(k),{tap:1,dr:.8,...x});A.hands={src:'R',pre:[[both(LN,cup2,{tap:1}),.9]],loop:[[g(1),.4],[g(-1),.42],[g(1),.42],[g(-1),.42],[g(0),.3]],post:[],peak:1};}
  // المضمضة: ماء من الكف اليمنى إلى الفم، ثم يديره ويخرجه
  const sip=(y,out)=>{const b={...SIT,t:.3,n:.36,h:.2},H=onHead(b),s=hit(D,[0,y-.02,.2],[0,y,0]);return key(b,palm(H.pt(add(s,[-.02,.012,.024+out])),[-.92,.12,.02],[.05,.8,-.6],[.9,-.6,.1],.055),0,{cup:.8});};
  {const M=-.045,s1={...SIT,t:.24,n:.32,h:.22},sp={...SIT,t:.62,n:.85,h:.82},low=palm([.1,.42,.42],[-.3,-.3,.9],[-.3,.8,.2],[.9,-.4,-.2]);
   A.mouth={src:'mouth',pre:[],loop:[[key(LN,cup1,0,{tap:1}),.8],[key(LN,cup1,0,{tap:1,cup:1}),.45],[sip(M,.03),.75],[sip(M,.004),.3],[key(s1,low,0,{yaw:.2}),.5],[key(s1,low,0,{yaw:-.2}),.35],[key(s1,low,0,{yaw:.2}),.35],[key(sp,low,0,{}),.5],[key(sp,low,0,{dr:1}),.2],[key(sp,low,0,{dr:1}),.4],[key(sp,low,0,{}),.15]],post:[],peak:3};
   const N=-.008;A.nose={src:'nose',pre:[],loop:[[key(LN,cup1,0,{tap:1}),.9],[key(LN,cup1,0,{tap:1,cup:1}),.5],[sip(N,.03),.8],[sip(N,.0),.4],[sip(N,.0),.5],[key(sp,low,0,{}),.7],[key(sp,low,0,{dr:1}),.2],[key(sp,low,0,{dr:1}),.5],[key(sp,low,0,{}),.2]],post:[],peak:3};}
  // الوجه: من منابت الشعر إلى الذقن
  {const b={...SIT,t:.36,n:.52,h:.55},pt=(d,up,x)=>{const {S,H}=face(b,d),n=H.dir(nrm([-d[0],-d[1]*.4,-d[2]]));return both(b,palm(S,H.dir(up),n,[.9,-.5,.1],.07),{dr:.9,...x});};
   A.face={src:'face',pre:[],loop:[[both(LN,cup2,{tap:1}),.75],[both(LN,cup2,{tap:1,cup:1}),.45],[pt([.42,.16,1],[-.12,1,.0],{cup:.3,dr:.2}),.75],[pt([.52,-.2,1],[-.1,1,.1]),.5],[pt([.62,-.75,1],[-.1,1,.25]),.5],[pt([.62,-.75,1.15],[-.1,1,.25]),.2]],post:[],peak:2};}
  // اليد مع المرفق: تمتد تحت الماء، والأخرى تدلكها من الأصابع إلى المرفق
  const arm=right=>{const b={...SIT,t:.36,n:.62,h:.72},O=palm([.0,T0[1]-.14,T0[2]+.03],[-.12,.14,1],[-.25,.95,0],[.75,-.75,-.1]),B=bones(b,O,P),ax=nrm(add(B.el,B.w,-1));
   const rub=(u,s,dr=1)=>{const Pn=u<0?add(B.w,ax,u*.13):add(B.w,add(B.el,B.w,-1),u),r=u<0?.018:.022+.01*u,up=nrm([-.25*s,.95,.2]),S=add(Pn,up,r),w=palm([-S[0],S[1],S[2]],[-.9,-.12,.42],[.25*s,-.95,-.2],[.9,.15,-.3],.07);return right?key(b,O,w,{tap:1,dr,yaw:-.12}):key(b,w,O,{tap:1,dr,yaw:.12});};
   return {src:right?'L':'R',pre:[[right?key(b,O,0,{tap:1}):key(b,0,O,{tap:1}),.9]],loop:[[rub(-.8,1,.4),.5],[rub(.1,1),.45],[rub(.62,1),.45],[rub(1.02,1),.45],[rub(1.02,-1),.3],[rub(.4,-1),.5]],post:[],peak:2};};
  A.armR=arm(true);A.armL=arm(false);
  // الرأس: من مقدمه إلى قفاه
  {const b={...SIT,t:.26,n:.45,h:.5},th=a=>{const H=onHead(b),dl=[.34*(.4+.6*sin(max(.3,min(2.8,a)))),sin(a),cos(a)],s=hit(D,dl,[0,.09,-.02]),n=nrm([-dl[0]*.5,-dl[1],-dl[2]]),d=[-.42,cos(a)*.9,-sin(a)*.9];return both(b,palm(H.pt(s),H.dir(d),H.dir(n),[1,.25,.35],.08),{dr:0});};
   A.head={src:'R',pre:[[both(LN,cup2,{tap:1}),.8],[both(LN,cup2,{tap:1,dr:.5}),.5],[both({...LN},palm([.05,.55,.5],[-.3,.3,1],[-.5,.85,0]),{}),.35]],loop:[[th(.75),.8],[th(1.2),.45],[th(1.7),.45],[th(2.2),.45],[th(2.6),.45]],post:[],peak:3};}
  // الأذنان: السبابة داخلهما، والإبهام خلفهما
  {const b={...SIT,t:.24,n:.34,h:.35},H=onHead(b),[ey,ez,ry,rz]=D.ear,i0=D.r.findIndex(q=>q[0]<=ey),x=D.r[i0][1]+rz*.02,E=(a,r,o=0)=>{const S=[x+o,ey+sin(a)*ry*r,ez+rz*.4+cos(a)*rz*r],d=H.dir([-.62,.62,-.35]),n=H.dir([-.7,-.35,.1]);return both(b,palm(H.pt(S),d,n,[1,-.5,.25],.135),{});};
   A.ears={src:'R',pre:[[both(LN,cup2,{tap:1}),.8],[both(LN,cup2,{tap:1,dr:.4}),.4]],loop:[[E(0,.1,.02),.85],[E(0,.35),.35],[E(PI/2,.5),.35],[E(PI,.5),.35],[E(PI*1.5,.5),.35],[E(PI*2,.35),.35]],post:[[E(PI*.8,1.05,-.03),.45],[E(PI*1.3,1.0,-.03),.5]],peak:3};}
  // القدم إلى الكعبين
  const foot=right=>{const FZ=TAP[2]+.09,lift=.15,b={...SIT,...FOOT,...(right?{f:[FZ,-.0]}:{g:[FZ,-.0]})},rub=(z,y,s,dr=1)=>{const S=[-.082-.03*s,lift+y,FZ+z],w=palm([S[0],S[1],S[2]],[-.55,-.28,.75],[.35*s,-.9,-.3],[.9,.3,-.4],.07),x={tap:1,dr,[right?'lr':'ll']:lift};return right?key(b,0,w,x):key(b,w,0,x);};
   const st={...SIT,...(right?{f:[FZ,0]}:{g:[FZ,0]})};return {src:right?'L':'R',pre:[[key(st,0,0,{[right?'lr':'ll']:lift,tap:.0}),.9]],loop:[[rub(.0,.07,0,.5),.6],[rub(-.07,.09,0),.45],[rub(-.13,.12,-1),.45],[rub(-.13,.12,1),.4],[rub(-.05,.085,0),.4]],post:[[key(st,0,0,{[right?'lr':'ll']:lift}),.7]],peak:2};};
  A.footR=foot(true);A.footL=foot(false);
  A.rest={src:'R',pre:[],loop:[],post:[[key({}),.7]],peak:0};
  return A;
}
// ===== الماء والمكان =====
const water=new T.MeshStandardMaterial({color:'#7CCBE0',roughness:.12,transparent:true,opacity:.78,emissive:'#3FA9C6',emissiveIntensity:.25}),brass=mat('#C9A24A',.35,{metalness:.55}),stone=mat('#E9D3A8',.95);
const box=(m,x,y,z,w,h,d)=>{const o=new T.Mesh(new T.BoxGeometry(w,h,d),m);o.position.set(x,y,z);o.castShadow=o.receiveShadow=true;return o;};
const cyl=(m,x,y,z,r,h,rx=0)=>{const o=new T.Mesh(new T.CylinderGeometry(r,r,h,18),m);o.position.set(x,y,z);o.rotation.x=rx;o.castShadow=true;return o;};
function props(p){
  const g=p.root,[,ty,tz]=TAP;
  // مقعد حجري، ومصرف، وعمود الصنبور
  g.add(box(stone,0,.155,-.16,.46,.31,.36),box(mat('#0E7C7B',.7),0,.315,-.16,.48,.02,.38));
  const tile=canvasTex(128,128,(c,W)=>{c.fillStyle='#D8EFEA';c.fillRect(0,0,W,W);c.strokeStyle='#0E7C7B';c.lineWidth=5;c.strokeRect(0,0,W,W);c.fillStyle='#F2803A';c.beginPath();for(let i=0;i<16;i++){const a=i*PI/8,r=i%2?18:40;c.lineTo(W/2+cos(a)*r,W/2+sin(a)*r);}c.fill();},4,3);
  const pad=new T.Mesh(new T.PlaneGeometry(.84,.66),new T.MeshStandardMaterial({map:tile,roughness:.6}));pad.rotation.x=-PI/2;pad.position.set(0,.004,tz-.02);pad.receiveShadow=true;g.add(pad,cyl(mat('#7E8AA0',.5),0,.007,tz,.05,.008));
const side=cyl(brass,-.13,ty+.1,tz+.04,.014,.26);side.rotation.z=PI/2;const grip=box(brass,-.12,ty+.142,tz+.04,.018,.012,.07);
  g.add(side,grip,cyl(brass,-.26,ty/2+.05,tz+.04,.016,ty+.1),cyl(brass,0,ty+.07,tz+.04,.015,.07),ball(brass,0,ty+.1,tz+.04,.02),ball(brass,-.26,ty+.105,tz+.04,.024),cyl(brass,-.26,.015,tz+.04,.05,.03),cyl(brass,-.12,ty+.125,tz+.04,.007,.03));
  const st=new T.Mesh(new T.CylinderGeometry(.0085,.0105,1,12),water);st.visible=false;g.add(st);p.stream=st;
  p.cups=p.hands.map(h=>{const c=ball(water,0,-.062,.02,.03,.04,.012);c.castShadow=false;c.visible=false;h.add(c);return c;});
  p.drops=Array.from({length:26},()=>{const d=ball(water,0,-1,0,.0075,.011,.0075);d.castShadow=false;d.visible=false;d.v=[0,0,0];g.add(d);return d;});p.nd=0;
  p.acts=acts(p);p.cur=key({});p.ks=[p.cur,p.cur];p.ts=[0,1];p.end=1;
}
// ===== التشغيل =====
const CAM={wide:[.66,.22,2.75,-.42],body:[.72,.3,2.45,-.42],face:[.95,.2,2.05,-.36],low:[.5,.36,2.45,-.42]},SEE={mouth:'face',nose:'face',face:'face',head:'face',ears:'face',footR:'low',footL:'low',rest:'wide',hands:'body',armR:'body',armL:'body'};
const api={cam:[...CAM.wide],props};let run=null,last=0,want=CAM.wide;
api.act=(ps,name,n,speed,rep,cb)=>{
  const t0=performance.now()/1000;want=CAM[SEE[name]];
  ps.forEach((p,i)=>{
    const a=p.acts[name],list=[...a.pre];const marks=[];let tt=0;a.pre.forEach(k=>tt+=k[1]);
    for(let r=0;r<n;r++){a.loop.forEach(k=>{list.push(k);tt+=k[1];});marks.push(tt/speed+.05);}
    list.push(...a.post);if(name!=='rest') list.push([key({}),.9]);
    p.ks=signs([p.cur,...list.map(k=>[...k[0]])]);p.ts=[0];list.forEach(k=>p.ts.push(p.ts[p.ts.length-1]+k[1]/speed));
    p.src=a.src;p.t0=t0+i*.45;p.pk=min(p.ks.length-1,1+a.pre.length+a.peak);if(i===0) run={t0,marks,rep,cb,end:p.ts[p.ts.length-1]+.45,k:0};
  });
};
// إيقاف على لحظة واحدة من الحركة: للصور
api.pin=(ps,name,ix)=>{want=CAM[SEE[name]];api.cam=[...want];run=null;ps.forEach(p=>{const a=p.acts[name],k=[...a.pre,...a.loop,...a.post],q=k[min(k.length-1,ix??a.pre.length+a.peak)][0];p.ks=[q,q];p.ts=[0,1];p.t0=0;p.src=a.src;});};
const tmp=new T.Vector3();
function source(p){const h=p.src==='R'?p.hands[0]:p.src==='L'?p.hands[1]:null;if(h) tmp.set(0,-.06,.01).applyMatrix4(h.matrix);else tmp.set((Math.random()-.5)*(p.src==='face'?.14:.02),p.src==='nose'?-.05:p.src==='face'?-.13:-.09,p.src==='face'?.13:.16).applyMatrix4(p.head.matrix);return tmp;}
api.frame=(ps,t,still)=>{
  const dt=min(.05,max(0,t-last));last=t;for(let i=0;i<4;i++) api.cam[i]+=(want[i]-api.cam[i])*min(1,dt*3);
  ps.forEach((p,i)=>{
    const v=still&&run?p.ks[p.pk]:along3(p,t-(p.t0||0));p.cur=v;p.pose(v,0,sin(t*(1.7+i*.4))*.0025);p.root.children.forEach(c=>c.matrixAutoUpdate&&c.updateMatrix());
    const [, , , tap,cup,dr]=v.slice(30),on=tap>.35;p.stream.visible=on;
    if(on){ // ينتهي عند الكف أو القدم أو الأرض
      let y=.01;p.hands.forEach(h=>{const q=tmp.set(0,-.07,0).applyMatrix4(h.matrix);if(Math.hypot(q.x-TAP[0],q.z-TAP[2])<.085&&q.y<TAP[1]+.03) y=max(y,q.y+.012);});p.feet.forEach(f=>{if(f.position.y>.08&&Math.abs(f.position.x)<.1) y=max(y,f.position.y+.05);});
      const top=TAP[1]+.035;p.stream.position.set(p.feet.some(f=>f.position.y>.08)?(p.src==='L'?-.05:.05):0,(top+y)/2,TAP[2]+.04-.04*(y<TAP[1]-.3?1:0));p.stream.scale.set(1+.12*sin(t*31),top-y,1);}
    p.cups.forEach((c,k)=>{const o=cup>.12&&(k===0||p.src==='face');c.visible=o;if(o) c.scale.set(.03*cup,.04*cup,.013*cup);});
    p.nd+=max(0,dr)*dt*34;
    p.drops.forEach(d=>{if(d.visible){d.v[1]-=5.5*dt;d.position.x+=d.v[0]*dt;d.position.y+=d.v[1]*dt;d.position.z+=d.v[2]*dt;if(d.position.y<.01) d.visible=false;}else if(p.nd>=1){p.nd-=1;const s=source(p);d.position.set(s.x+(Math.random()-.5)*.05,s.y,s.z+(Math.random()-.5)*.05);d.v=[(Math.random()-.5)*.25,.05,(Math.random()-.5)*.25+(p.src==='mouth'||p.src==='nose'?.35:0)];d.visible=true;}});
    p.nd=min(p.nd,3);
  });
  if(run){const u=t-run.t0;while(run&&run.k<run.marks.length&&u>=run.marks[run.k]){run.k++;run.rep&&run.rep(run.k);}if(run&&u>=run.end){const f=run.cb;run=null;f&&f();}}
};
const along3=(p,t)=>api.along(p.ks,p.ts,t);
return api;
}
