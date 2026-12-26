// المسرح ثلاثي الأبعاد: الجد وحفيده يصليان، والكاميرا تدور حولهما.
// القبلة نحو +z، ويمين المصلي نحو -x. كل وضعية أرقام للمفاصل، والحركة منحنى ناعم يمر بها.
const Stage3D=(()=>{
const T=THREE,V=(x,y,z)=>new T.Vector3(x,y,z),{sin,cos,PI,max,min}=Math;
// أطوال العظام بالمتر
const L={shin:.42,thigh:.44,torso:.52,neck:.21,up:.29,fore:.27};
// كف: اتجاه الأصابع d واتجاه باطن الكف n (لليد اليمنى، واليسرى مرآة)
function handQ(d,n){const y=V(...d).normalize().negate(),z=V(...n);z.addScaledVector(y,-z.dot(y)).normalize();const x=new T.Vector3().crossVectors(y,z);return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x,y,z));}
const DOWN=[[0,-1,.05],[1,0,0]],KNEE=[[0,-1,.12],[0,-.1,-1]],FLOOR=[[.05,0,1],[0,-1,0]],LAP=[[.0,-.36,.93],[0,-.93,-.36]],MID=[[0,-.8,.5],[.2,-.6,-.6]];
// p الورك [y,z]، t ميل الجذع، n اتجاه الرقبة، h ميل الرأس، f قدم اليمنى [z مقدم القدم، رفع الكعب]، g اليسرى، k الركبة على الأرض، a الرسغ [x,y,z]، e اتجاه المرفق
const K={
  stand:{p:[.925,0],t:.02,n:.16,h:.42,f:[.1,0],g:[.1,0],k:0,a:[.245,.79,.03],q:DOWN,e:[.25,0,-1]},
  half:{p:[.925,-.06],t:.8,n:.95,h:1,f:[.1,0],g:[.1,0],k:0,a:[.17,.63,.2],q:MID,e:[.5,.1,-.6]},
  bow:{p:[.92,-.12],t:1.56,n:1.56,h:1.5,f:[.1,0],g:[.1,0],k:0,a:[.13,.555,.145],q:KNEE,e:[.9,.1,-.1]},
  squat:{p:[.56,-.02],t:.5,n:.55,h:.6,f:[.1,.95],g:[.1,.95],k:.1,a:[.16,.47,.36],q:MID,e:[.8,0,-.5]},
  kneel:{p:[.5,.42],t:.42,n:.6,h:.75,f:[.1,1.2],g:[.1,1.2],k:1,a:[.22,.34,.66],q:MID,e:[.7,.1,-.6]},
  sujud:{p:[.49,.5],t:2.08,n:2.14,h:2.02,f:[.1,1.25],g:[.1,1.25],k:1,a:[.235,.045,.93],q:FLOOR,e:[1,.55,-.45]},
  rise:{p:[.38,.33],t:1.05,n:1.1,h:1.1,f:[.1,1.25],g:[.06,1.7],k:1,a:[.2,.17,.64],q:MID,e:[1,.2,-.4]},
  sit:{p:[.235,.12],t:.06,n:.18,h:.5,f:[.1,1.25],g:[-.02,2.7],k:1,a:[.108,.25,.41],q:LAP,e:[.7,-.1,-.6]}
};
for(const k in K) K[k].Q=handQ(...K[k].q);
// الطريق بين وضعيتين يمر بوضعيات وسيطة طبيعية
const VIA={'stand>bow':['half'],'bow>stand':['half'],'stand>sujud':['squat','kneel'],'sujud>stand':['kneel','squat'],'sujud>sit':['rise'],'sit>sujud':['rise'],'stand>sit':['squat','kneel'],'sit>stand':['kneel','squat']};
const flat=o=>[...o.p,o.t,o.n,o.h,...o.f,...o.g,o.k,...o.a,...o.e,o.Q.x,o.Q.y,o.Q.z,o.Q.w];
function path(from,to){
  const ks=[from,...(VIA[from+'>'+to]||[]),to].map(k=>flat(K[k]));
  for(let i=1;i<ks.length;i++){let d=0;for(let j=16;j<20;j++) d+=ks[i][j]*ks[i-1][j];if(d<0) for(let j=16;j<20;j++) ks[i][j]*=-1;}
  return ks;
}
// Catmull-Rom مع بداية ونهاية هادئتين
function at(ks,u){
  const n=ks.length-1;if(n<1) return ks[0];
  u=u<=0?0:u>=1?1:u*u*u*(u*(u*6-15)+10);
  const s=min(n-1,Math.floor(u*n)),t=u*n-s,a=ks[max(0,s-1)],b=ks[s],c=ks[s+1],d=ks[min(n,s+2)];
  return b.map((_,i)=>{const m=(c[i]-a[i])/2,w=(d[i]-b[i])/2,t2=t*t,t3=t2*t;return (2*t3-3*t2+1)*b[i]+(t3-2*t2+t)*m+(3*t2-2*t3)*c[i]+(t3-t2)*w;});
}
// ===== أدوات الرسم =====
const mat=(c,r=.85,o={})=>new T.MeshStandardMaterial({color:c,roughness:r,...o});
const ball=(m,x,y,z,sx,sy=sx,sz=sx)=>{const o=new T.Mesh(ballG,m);o.position.set(x,y,z);o.scale.set(sx,sy,sz);o.castShadow=true;return o;};
let ballG;
// سطح يُبنى من حلقات على مسار: الدشداشة والأكمام
class Loft{
  constructor(m,nr,ns,flip){
    this.nr=nr;this.ns=ns;const g=this.g=new T.BufferGeometry(),n=nr*ns+2,ix=[];
    this.p=new Float32Array(n*3);g.setAttribute('position',new T.BufferAttribute(this.p,3));
    for(let r=0;r<nr-1;r++) for(let s=0;s<ns;s++){const a=r*ns+s,b=r*ns+(s+1)%ns;flip?ix.push(a,a+ns,b,b,a+ns,b+ns):ix.push(a,b,a+ns,b,b+ns,a+ns);}
    for(let s=0;s<ns;s++){const e=(nr-1)*ns;flip?ix.push(n-2,s,(s+1)%ns,n-1,e+(s+1)%ns,e+s):ix.push(n-2,(s+1)%ns,s,n-1,e+s,e+(s+1)%ns);}
    g.setIndex(ix);this.m=new T.Mesh(g,m);this.m.castShadow=this.m.receiveShadow=true;this.m.frustumCulled=false;
  }
  // f(u) تعيد {c مركز، a محور x، b محور ثان}
  set(f,floor){
    const P=this.p,{nr,ns}=this;let i=0,o;
    const put=(x,y,z)=>{P[i++]=x;P[i++]=max(floor,y);P[i++]=z;};
    for(let r=0;r<nr;r++){o=f(r/(nr-1));if(r===0) this.c0=o.c.clone();for(let s=0;s<ns;s++){const q=s/ns*2*PI,C=cos(q),S=sin(q);put(o.c.x+o.a.x*C+o.b.x*S,o.c.y+o.a.y*C+o.b.y*S,o.c.z+o.a.z*C+o.b.z*S);}}
    put(this.c0.x,this.c0.y,this.c0.z);put(o.c.x,o.c.y,o.c.z);
    this.g.attributes.position.needsUpdate=true;this.g.computeVertexNormals();
  }
}
const cr=(P,u)=>{const n=P.length-1,s=min(n-1,Math.floor(u*n)),t=u*n-s,a=P[max(0,s-1)],b=P[s],c=P[s+1],d=P[min(n,s+2)],t2=t*t,t3=t2*t;return b.map((_,i)=>.5*(2*b[i]+(c[i]-a[i])*t+(2*a[i]-5*b[i]+4*c[i]-d[i])*t2+(3*b[i]-a[i]-3*c[i]+d[i])*t3));};
function canvasTex(w,h,draw,rx=1,ry=1){const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(rx,ry);t.anisotropy=4;return t;}
// ===== الشخصية =====
class Person{
  constructor(o){
    this.o=o;const g=this.root=new T.Group();g.position.set(o.x,0,o.z);g.scale.setScalar(o.s);
    const robe=mat(o.robe,.9,{side:T.DoubleSide}),skin=mat(o.skin,.7),trim=mat(o.trim,.8);
    this.shin=new Loft(robe,18,24,1);this.body=new Loft(robe,56,30,1);this.sl=[new Loft(robe,24,18),new Loft(robe,24,18)];
    g.add(this.shin.m,this.body.m,this.sl[0].m,this.sl[1].m);
    // الطوق والفراخة العمانية
    this.collar=new T.Mesh(new T.TorusGeometry(.066,.0075,8,28),trim);g.add(this.collar);
    this.tassel=new T.Group();const cord=new T.Mesh(new T.CapsuleGeometry(.0065,.075,4,8),trim);cord.position.y=-.045;this.tassel.add(cord,ball(trim,0,-.094,0,.012,.018,.012));g.add(this.tassel);
    this.neck=new T.Mesh(new T.CylinderGeometry(.045,.05,.13,16),skin);g.add(this.neck);
    // الكفان
    this.hands=[-1,1].map(sd=>{
      const h=new T.Group(),k=o.child?1.12:1;h.add(ball(skin,0,-.035,0,.036*k,.05*k,.019*k));
      [-.026,-.009,.009,.026].forEach((x,i)=>{const f=new T.Mesh(new T.CapsuleGeometry(.0088*k,[.045,.055,.053,.04][i],4,8),skin);f.position.set(x*k,-.1,0);f.rotation.z=x*2.2;f.castShadow=true;h.add(f);});
      const t=new T.Mesh(new T.CapsuleGeometry(.0105*k,.04,4,8),skin);t.position.set(sd*.043*k,-.052,.003);t.rotation.z=sd*.6;t.castShadow=true;h.add(t);
      g.add(h);return h;});
    // القدمان: المحور عند مقدم القدم
    this.feet=[-1,1].map(sd=>{
      const f=new T.Group(),b=new T.Group(),t=new T.Group();
      b.add(ball(skin,0,.028,-.135,.034,.03,.04),ball(skin,0,.034,-.07,.036,.032,.075),ball(skin,0,.022,-.005,.042,.022,.045),ball(skin,0,.075,-.125,.032,.06,.034));
      [[-1,.017,.052],[-.45,.013,.05],[0,.0125,.044],[.42,.0115,.037],[.8,.0105,.028]].forEach(([x,r,z])=>t.add(ball(skin,-sd*x*-.034,.014,z,r,r*.85,r*1.35)));
      f.add(b,t);f.b=b;f.t=t;g.add(f);return f;});
    this.head=this.makeHead(skin);g.add(this.head);
    this.pose(flat(K.stand),0);
  }
  makeHead(skin){
    const o=this.o,h=new T.Group(),dark=mat('#1C1A22',.35),white=mat('#ffffff',.4),hair=mat(o.hair,.95);
    h.add(ball(skin,0,0,0,.102,.125,.112),ball(skin,0,-.052,.02,.086,.074,.088));
    h.add(ball(skin,0,-.012,.115,.016,.024,.02),ball(skin,0,-.026,.119,.022,.014,.016));
    [-1,1].forEach(s=>{
      h.add(ball(skin,s*.102,-.008,-.004,.014,.03,.02));
      const e=new T.Group();e.position.set(s*.04,.016,.094);e.rotation.y=s*.28;
      e.add(ball(white,0,0,0,.0205,.0165,.012),ball(dark,0,-.0035,.0085,.0098,.0105,.006),ball(white,.003,.0005,.0142,.0026));
      const lid=ball(skin,0,.008,.0015,.0225,.0135,.0145);e.add(lid);h.add(e);
      const br=new T.Mesh(new T.CapsuleGeometry(o.child?.0042:.0062,.028,4,8),hair);br.position.set(s*.041,.046,.105);br.rotation.set(0,s*.3,PI/2-s*.14);h.add(br);
      if(o.child) h.add(ball(mat('#DB8468',1),s*.06,-.032,.0815,.016,.011,.0075));
    });
    if(o.child){
      const m=new T.Mesh(new T.TorusGeometry(.021,.0042,6,16,PI),mat('#9B4B3C',.8));m.position.set(0,-.06,.1);m.rotation.set(-.25,0,PI);h.add(m);
      h.add(ball(hair,0,.02,-.022,.107,.115,.1));
      // الكمّة العمانية المطرزة
      const tx=canvasTex(512,96,(c,w,H)=>{c.fillStyle='#fff';c.fillRect(0,0,w,H);c.strokeStyle='#0E7C7B';c.lineWidth=5;c.strokeRect(-9,6,w+18,H-12);for(let i=0;i<16;i++){const x=i*32+16;c.beginPath();c.moveTo(x-16,H/2);c.lineTo(x,20);c.lineTo(x+16,H/2);c.lineTo(x,H-20);c.closePath();c.stroke();c.fillStyle=i%2?'#F2803A':'#0E7C7B';c.beginPath();c.arc(x,H/2,7,0,7);c.fill();}});
      const k=new T.Group(),side=new T.Mesh(new T.CylinderGeometry(.103,.114,.082,36,1,true),new T.MeshStandardMaterial({map:tx,roughness:.9}));side.castShadow=true;
      const top=ball(white,0,.039,0,.103,.016,.103);k.add(side,top);k.position.set(0,.098,-.008);k.rotation.x=-.1;h.add(k);
    }else{
      // لحية بيضاء ومصر
      h.add(ball(hair,0,-.082,.03,.09,.082,.082),ball(hair,0,-.13,.05,.06,.066,.05),ball(hair,0,-.02,-.03,.105,.1,.09));
      [-1,1].forEach(s=>{const m=new T.Mesh(new T.CapsuleGeometry(.0105,.034,4,8),hair);m.position.set(s*.02,-.048,.112);m.rotation.set(0,s*.3,PI/2+s*.35);h.add(m);h.add(ball(hair,s*.08,-.052,.03,.02,.052,.04));});
      const lip=ball(mat('#A65A4A',.8),0,-.062,.112,.017,.005,.006);h.add(lip);
      const tx=canvasTex(256,64,(c,w,H)=>{c.fillStyle='#B23A5B';c.fillRect(0,0,w,H);c.fillStyle='#F6D9C4';for(let i=0;i<8;i++){c.beginPath();c.ellipse(i*32+16,H/2,8,14,.6,0,7);c.fill();}c.fillStyle='#8E2543';for(let i=0;i<8;i++){c.beginPath();c.ellipse(i*32+16,H/2,3.5,8,.6,0,7);c.fill();}c.fillStyle='#E0A93B';c.fillRect(0,2,w,4);c.fillRect(0,H-6,w,4);},5,1);
      const mm=new T.MeshStandardMaterial({map:tx,roughness:.9}),plain=mat('#A93355',.9),g=new T.Group();
      g.add(ball(plain,0,.03,-.008,.108,.085,.112));
      [[.018,.106,.027,.1,.16],[.05,.099,.027,-.2,-.12],[.079,.079,.025,.12,.1]].forEach(([y,r,q,rx,rz])=>{const w=new T.Mesh(new T.TorusGeometry(r,q,12,40),mm);w.position.set(0,y,-.008);w.rotation.set(PI/2+rx,rz,0);w.scale.z=1.15;w.castShadow=true;g.add(w);});
      const tail=ball(plain,.055,-.03,-.122,.035,.075,.018);tail.rotation.z=.25;g.add(tail,ball(plain,.04,.03,-.128,.03,.024,.024));
      g.position.y=.07;g.rotation.x=-.16;h.add(g);
    }
    h.scale.setScalar(o.child?1.38:1.16);return h;
  }
  leg(H,f,k){ // يعيد الركبة والكاحل
    const s=sin(f[1]),c=cos(f[1]),A=[max(.05,.08*c+.12*s),f[0]-.12*c+.08*s];
    let dy=A[0]-H[0],dz=A[1]-H[1],d=Math.hypot(dy,dz),D=min(d,L.shin+L.thigh-.002);
    const a=(L.thigh**2-L.shin**2+D*D)/(2*D),h=Math.sqrt(max(0,L.thigh**2-a*a)),uy=dy/d,uz=dz/d;
    let ky=H[0]+uy*a+uz*h,kz=H[1]+uz*a-uy*h; // نحو الأمام
    const fy=.075,fz=A[1]+Math.sqrt(max(0,L.shin**2-(A[0]-fy)**2));
    return {A,k:[ky+(fy-ky)*k,kz+(fz-kz)*k]};
  }
  pose(v,yaw,br=0){
    const [py,pz,t,n,hp,f0,f1,g0,g1,k,ax,ay,az,ex,ey,ez,qx,qy,qz,qw]=v,H=[py,pz];
    const R=this.leg(H,[f0,f1],k),Q=this.leg(H,[g0,g1],k),kn=[(R.k[0]+Q.k[0])/2,(R.k[1]+Q.k[1])/2],an=[max(R.A[0],Q.A[0])*.7+min(R.A[0],Q.A[0])*.3,(R.A[1]+Q.A[1])/2];
    const S=u=>[py+cos(t)*L.torso*u,pz+sin(t)*L.torso*u],nb=S(1),lp=(a,b,u)=>[a[0]+(b[0]-a[0])*u,a[1]+(b[1]-a[1])*u],kk=max(0,min(1,k));
    const floor=.006,ring=(P)=>u=>{const p=cr(P,u),e=.075,a=cr(P,max(0,u-e)),b=cr(P,min(1,u+e));let ty=b[0]-a[0],tz=b[1]-a[1],l=Math.hypot(ty,tz)||1;ty/=l;tz/=l;return {c:V(0,p[0],p[1]),a:V(p[2],0,0),b:V(0,-tz*p[3],ty*p[3])};};
    // الساقان، ثم من الركبة إلى الطوق
    const z1=(.12-.044*kk),ext=lp(an,kn,1.0);
    const dk=[kn[0]-an[0],kn[1]-an[1]],dl=Math.hypot(...dk),e=[dk[0]/dl,dk[1]/dl],past=.075*kk;
    this.shin.set(ring([[...lp(an,kn,.02-.1*(1-kk)),.15+.026*kk,z1],[...lp(an,kn,.35),.15+.022*kk,z1],[...lp(an,kn,.72),.15+.02*kk,z1],[...ext,.15+.018*kk,z1+.004],[kn[0]+e[0]*(.05+past*.4),kn[1]+e[1]*(.05+past*.4),.13,z1*.8],[kn[0]+e[0]*(.07+past*.6),kn[1]+e[1]*(.07+past*.6),.05,z1*.3]]),floor);
    const d2=[kn[0]-py,kn[1]-pz],m2=Math.hypot(...d2),w=[d2[0]/m2,d2[1]/m2],cp=.085*kk+.03,zt=.142-.03*kk;
    const mix=(a,b)=>a.map((q,i)=>q+(b[i]-q)*kk),hem=lp(an,kn,-.08);
    this.body.set(ring([mix([...hem,.178,.144],[kn[0]+w[0]*cp,kn[1]+w[1]*cp,.05,.03]),mix([...lp(hem,kn,.33),.176,.143],[kn[0]+w[0]*cp*.85,kn[1]+w[1]*cp*.85,.105,zt*.55]),mix([...lp(hem,kn,.68),.174,.142],[kn[0]+w[0]*cp*.5,kn[1]+w[1]*cp*.5,.15,zt*.85]),[...kn,.172,zt],[...lp(kn,H,.5),.178,zt+.008],[...lp(kn,H,.84),.185,.146],[...S(.1),.186,.15],[...S(.3),.178,.142+br],[...S(.62),.192,.14+br*1.5],[...S(.84),.196,.118+br],[...S(.94),.15,.09],[...S(1.02),.062,.062]]),floor);
    // الرقبة والرأس
    const hd=[nb[0]+cos(n)*L.neck*(this.o.child?1.08:1.04),nb[1]+sin(n)*L.neck*(this.o.child?1.08:1.04)],nm=lp(nb,hd,.3);
    this.neck.position.set(0,nm[0],nm[1]);this.neck.rotation.x=n;
    this.collar.position.set(0,S(1.0)[0],S(1.0)[1]);this.collar.rotation.x=t+PI/2;
    const tb=S(.93);this.tassel.position.set(.028,tb[0]-sin(t)*.098,tb[1]+cos(t)*.098);this.tassel.rotation.x=t>1.2?0:t*.6-.1;
    this.head.position.set(0,hd[0],hd[1]);this.head.rotation.set(hp*(1-Math.abs(yaw)*.45),yaw,0,'YXZ');
    // الذراعان
    [-1,1].forEach((sd,i)=>{
      const s0=S(.86),sh=V(sd*.165,s0[0],s0[1]),wr=V(sd*ax,ay,az),dv=wr.clone().sub(sh),d=min(dv.length(),L.up+L.fore-.003),u=dv.normalize();wr.copy(sh).addScaledVector(u,d);
      const a=(L.up**2-L.fore**2+d*d)/(2*d),h=Math.sqrt(max(0,L.up**2-a*a)),pl=V(sd*ex,ey,ez);pl.addScaledVector(u,-pl.dot(u)).normalize();
      const el=sh.clone().addScaledVector(u,a).addScaledVector(pl,h),cu=wr.clone().sub(el).normalize(),P=[[sd*.075,sh.y-cos(t)*.055,sh.z-sin(t)*.055,.02],[sd*.138,sh.y-cos(t)*.022,sh.z-sin(t)*.022,.056],[sh.x+sd*.012,sh.y-cos(t)*.03,sh.z-sin(t)*.03,.068],[...sh.clone().lerp(el,.5).toArray(),.064],[...el.toArray(),.058],[...el.clone().lerp(wr,.5).toArray(),.055],[...el.clone().lerp(wr,.93).toArray(),.056]];
      this.sl[i].set(q=>{const p=cr(P,q),x=.12,A=cr(P,max(0,q-x)),B=cr(P,min(1,q+x)),tg=V(B[0]-A[0],B[1]-A[1],B[2]-A[2]).normalize(),ref=Math.abs(tg.x)>.9?V(0,0,1):V(1,0,0),b1=new T.Vector3().crossVectors(tg,ref).normalize(),a1=new T.Vector3().crossVectors(b1,tg);return {c:V(p[0],p[1],p[2]),a:a1.multiplyScalar(p[3]),b:b1.multiplyScalar(p[3])};},floor);
      const hq=new T.Quaternion(qx,qy,qz,qw).normalize();if(sd>0){hq.y*=-1;hq.z*=-1;}
      this.hands[i].position.copy(wr);this.hands[i].quaternion.copy(hq);
    });
    [[R,f0,f1],[Q,g0,g1]].forEach(([,z,p],i)=>{const f=this.feet[i];f.position.set((i?1:-1)*.082,.004,z);f.b.rotation.x=p;f.t.rotation.x=max(0,p-1.35);f.position.y=.004+max(0,p-1.6)*.035;});
  }
}
// ===== المكان =====
function room(sc){
  const floor=new T.Mesh(new T.PlaneGeometry(6.2,6.2),mat('#B5654A',1));floor.rotation.x=-PI/2;floor.position.set(-.45,0,.45);floor.receiveShadow=true;sc.add(floor);
  const rug=(x,z,w,l,c1,c2,c3)=>{
    const tx=canvasTex(256,512,(c,W,H)=>{c.fillStyle=c1;c.fillRect(0,0,W,H);c.strokeStyle=c2;c.lineWidth=7;c.strokeRect(16,16,W-32,H-32);c.lineWidth=3;c.strokeRect(30,30,W-60,H-60);c.fillStyle=c3;c.beginPath();c.moveTo(56,H-56);c.lineTo(56,190);c.bezierCurveTo(56,110,W/2-10,110,W/2,60);c.bezierCurveTo(W/2+10,110,W-56,110,W-56,190);c.lineTo(W-56,H-56);c.closePath();c.fill();c.lineWidth=5;c.stroke();c.fillStyle=c2;for(let i=0;i<8;i++){const a=i*PI/4;c.beginPath();c.ellipse(W/2+cos(a)*20,235+sin(a)*20,12,5,a,0,7);c.fill();}});
    const m=new T.Mesh(new T.PlaneGeometry(w,l),new T.MeshStandardMaterial({map:tx,roughness:1}));m.rotation.set(-PI/2,0,PI);m.position.set(x,.005,z);m.receiveShadow=true;sc.add(m);};
  rug(0,.52,.82,1.72,'#0E7C7B','#E0A93B','#12938F');rug(-.95,.32,.66,1.26,'#C95F1C','#FFE4CC','#F2803A');
  // غرفة من أربعة جدران بوجه واحد: الجدار القريب من الكاميرا يختفي وحده فلا يحجب المصلين
  let G;const wall=(shape,c,z,x=0,y=0)=>{const m=new T.Mesh(new T.ShapeGeometry(shape,24),new T.MeshBasicMaterial({color:c}));m.rotation.y=PI;m.position.set(x,y,z);G.add(m);return m;};
  const arch=(w,h,r)=>{const s=new T.Shape();s.moveTo(-w,0);s.lineTo(-w,h);s.bezierCurveTo(-w,h+r*.7,-w*.25,h+r*.75,0,h+r);s.bezierCurveTo(w*.25,h+r*.75,w,h+r*.7,w,h);s.lineTo(w,0);return s;};
  const D=3.1,CX=-.45,CZ=.45;
  [0,1,2,3].forEach(k=>{
    G=new T.Group();G.position.set(CX,0,CZ);G.rotation.y=k*PI/2;sc.add(G);
    const W=new T.Shape();W.moveTo(-D,0);W.lineTo(-D,2.5);for(let i=0;i<16;i++){const x=-D+i*D/8,s=D/16;W.lineTo(x+s/2,2.5);W.lineTo(x+s/2,2.68);W.lineTo(x+s*1.5,2.68);W.lineTo(x+s*1.5,2.5);}W.lineTo(D,2.5);W.lineTo(D,0);
    wall(W,k%2?'#EED5A8':'#F6E3BF',D);const b=new T.Shape();b.moveTo(-D,0);b.lineTo(-D,.34);b.lineTo(D,.34);b.lineTo(D,0);wall(b,k%2?'#DDB985':'#E6C595',D-.01);
    if(k===0){wall(arch(.72,1.25,.62),'#0E7C7B',D-.02);wall(arch(.58,1.2,.52),'#D8EFEA',D-.03);wall(arch(.44,1.12,.42),'#BFE0DA',D-.04);}
    (k===0?[-1.95,1.95]:[-1.7,0,1.7]).forEach(x=>{wall(arch(.4,.8,.34),'#FFF8E8',D-.02,x,.75);wall(arch(.32,.78,.28),'#A9DCE6',D-.03,x,.79);const q=new T.Shape();q.moveTo(-.32,0);q.quadraticCurveTo(-.1,.34,.32,.2);q.lineTo(.32,0);wall(q,'#C9A27A',D-.035,x,.79);});
    if(k===0) star();
  });
  function star(){const st=new T.Shape();for(let i=0;i<16;i++){const a=i*PI/8+PI/2,r=i%2?.07:.13;st[i?'lineTo':'moveTo'](cos(a)*r,sin(a)*r);}wall(st,'#E0A93B',D-.04,0,1.98);}
}
function make(el){
  let rn;try{rn=new T.WebGLRenderer({antialias:true,alpha:true,powerPreference:'high-performance'});}catch(e){return null;}
  ballG=ballG||new T.SphereGeometry(1,28,20);
  rn.setPixelRatio(min(2,devicePixelRatio||1));rn.shadowMap.enabled=true;rn.shadowMap.type=T.PCFSoftShadowMap;rn.outputColorSpace=T.SRGBColorSpace;
  const cv=rn.domElement;cv.style.cssText='width:100%;height:100%;display:block;touch-action:none;cursor:grab';cv.setAttribute('role','img');cv.setAttribute('aria-label','الجد سعود وحفيده ناصر يصليان. اسحب لتدوير المشهد');el.append(cv);
  const sc=new T.Scene(),cam=new T.PerspectiveCamera(32,1,.1,40);
  sc.add(new T.HemisphereLight('#FFF8EC','#D9A57E',2.1));
  const sun=new T.DirectionalLight('#FFF1D6',2.1);sun.position.set(2.6,4.6,-1.2);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);Object.assign(sun.shadow.camera,{left:-2.4,right:2.4,top:2.6,bottom:-2.2,near:.5,far:10});sun.shadow.bias=-.0006;sun.shadow.normalBias=.02;sun.shadow.radius=5;sc.add(sun);
  const fill=new T.DirectionalLight('#FFF6EA',1.25);fill.position.set(1.2,2.2,4);sc.add(fill);
  room(sc);
  const jadd=new Person({x:0,z:0,s:1,skin:'#B97F55',robe:'#FFFFFF',trim:'#C9A24A',hair:'#F4F4F6'}),nasser=new Person({x:-.95,z:.02,s:.68,skin:'#D09A6E',robe:'#EDF6FB',trim:'#F2803A',hair:'#2A211E',child:1});
  sc.add(jadd.root,nasser.root);
  // ===== الكاميرا =====
  const VIEWS={angle:[.95,.2],side:[PI/2,.1],front:[0,.16],back:[PI-.25,.28],top:[.6,1.25]};
  const now={a:.95,e:.2,z:1,h:.72,f:.35},goal={...now};let touched=false;
  const ptr=new Map();let pinch=0;
  cv.addEventListener('pointerdown',e=>{cv.setPointerCapture(e.pointerId);ptr.set(e.pointerId,[e.clientX,e.clientY]);cv.style.cursor='grabbing';pinch=0;});
  cv.addEventListener('pointermove',e=>{const p=ptr.get(e.pointerId);if(!p) return;const dx=e.clientX-p[0],dy=e.clientY-p[1];ptr.set(e.pointerId,[e.clientX,e.clientY]);
    if(ptr.size===1){goal.a-=dx*.0085;goal.e=max(.03,min(1.42,goal.e+dy*.006));if(!touched){touched=true;if(api.ontouch) api.ontouch();}if(api.onfree) api.onfree();}
    else{const [a,b]=[...ptr.values()],d=Math.hypot(a[0]-b[0],a[1]-b[1]);if(pinch) zoom(pinch/d);pinch=d;}});
  const up=e=>{ptr.delete(e.pointerId);pinch=0;cv.style.cursor='grab';};cv.addEventListener('pointerup',up);cv.addEventListener('pointercancel',up);
  const zoom=k=>{goal.z=max(.5,min(1.5,goal.z*k));};
  cv.addEventListener('wheel',e=>{e.preventDefault();zoom(e.deltaY>0?1.08:.93);},{passive:false});
  // ===== الحركة =====
  let cur='stand',mv={ks:[flat(K.stand)],t0:0,d:1},done=null,yaw=[[0,0]],yt=0,on=false,raf=0,still=matchMedia('(prefers-reduced-motion:reduce)').matches;
  const LAG=.38,yawAt=t=>{let i=0;while(i<yaw.length-1&&t>=yaw[i+1][0]) i++;const a=yaw[i],b=yaw[i+1];if(!b) return a[1];let u=(t-a[0])/(b[0]-a[0]);u=u*u*(3-2*u);return a[1]+(b[1]-a[1])*u;};
  function frame(ms){
    raf=on?requestAnimationFrame(frame):0;
    const t=ms/1000,w=el.clientWidth,h=el.clientHeight;if(!w||!h) return;
    if(cv.W!==w||cv.H!==h){cv.W=w;cv.H=h;rn.setSize(w,h,false);cam.aspect=w/h;cam.updateProjectionMatrix();}
    const u=(t-mv.t0)/mv.d,b=sin(t*1.7)*.0025;
    jadd.pose(at(mv.ks,still?1:u),yawAt(t-yt),b);nasser.pose(at(mv.ks,still?1:(t-LAG-mv.t0)/mv.d),yawAt(t-yt-LAG),sin(t*2.1)*.0025);
    if(done&&(still||t-LAG-mv.t0>=mv.d)){const f=done;done=null;f();}
    const low=cur==='sujud'||cur==='sit';goal.h=low?.42:.9;goal.f=cur==='sujud'?.55:cur==='sit'?.3:cur==='bow'?.25:.1;
    const s=still?1:.1;for(const k in now) now[k]+=(goal[k]-now[k])*s;
    const fit=max(1,1.28/cam.aspect),R=(low?3.6:4.15)*fit;now.R=now.R?now.R+(R-now.R)*.06:R;
    const r=now.R*now.z,tx=-.42;cam.position.set(tx+sin(now.a)*cos(now.e)*r,now.h+sin(now.e)*r,now.f+cos(now.a)*cos(now.e)*r);cam.position.y=max(.12,cam.position.y);cam.lookAt(tx,now.h,now.f);
    rn.render(sc,cam);
  }
  const api={
    start(){if(!on){on=true;raf=requestAnimationFrame(frame);}},stop(){on=false;cancelAnimationFrame(raf);},
    reset(p){cur=p;mv={ks:[flat(K[p])],t0:0,d:1};yaw=[[0,0]];done=null;},
    go(p,speed=1,cb){const ks=path(cur,p);yaw=[[0,0]];if(cur===p){done=null;if(cb) cb();return 0;}cur=p;mv={ks,t0:performance.now()/1000,d:[0,1.5,2.1,3][ks.length-1]/speed};done=cb||null;return mv.d;},
    salam(a,b){yt=performance.now()/1000;yaw=[[0,0],[.7,-1.2],[a,-1.2],[a+1,1.2],[b,1.2],[b+.8,0]];},
    view(v){const [a,e]=VIEWS[v];goal.a=a+Math.round((goal.a-a)/(2*PI))*2*PI;goal.e=e;goal.z=1;},
    zoom,VIEWS,get cur(){return cur;},snap(){Object.assign(now,goal);now.R=0;}
  };
  return api;
}
return {make};
})();
