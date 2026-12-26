// «صندوق خالة سلمى»: يجري وعّول ويقفز وهو يحمل أمانة. لا تُذكر القيمة للطفل، بل تغيّر اختياراته اللعب نفسه:
// - الاحتفاظ بصرّة ليست له يثقّل قفزته، وردّها يكسبه رفيقًا يجمع معه التمر.
// - فتح الصندوق يجلب النحل، وحفظه يقوّي الحبال.
{
const cv=$('cv'),G=1650,JUMP=600,SKY=[['#BFE6E3','#F4D9A6','#E3B778','#FFD27A'],['#F9C27E','#E99B62','#C97F4C','#FFE6A8'],['#26386B','#4A4A78','#6D5A6B','#FFF3D1']];
let c=cv.getContext('2d'),W,H,run=0,last,S,raf=0;
const LEN=[3500,4100,4400],SPEED=[178,196,212];
const newGame=()=>({ease:0,dates:0,ropes:3,purse:'none',open:false,returned:false,told:false});
function stage(n){
  // مسافات عشوائية لكنها عادلة: أقصر فراغ أطول من قفزة كاملة
  const o=[],d=[];let x=560,k=0;
  while(x<LEN[n]-420){
    const r=Math.random(),t=k<2?'rock':r<.34?'rock':r<.6?'bush':r<.82?'water':'log';
    const w={rock:34,bush:44,water:78+n*8,log:60}[t],h={rock:28,bush:34,water:0,log:24}[t];
    const skip=S.ease&&k%(S.ease>1?2:3)===1; // كل إعادة تخفف العوائق
    if(!skip) o.push({t,x,w,h});
    for(let i=0;i<4;i++) d.push({x:x+w/2-54+i*36,y:78+Math.sin((i+.5)/4*Math.PI)*42});
    if(S.open&&n===2&&k%3===1&&!skip) o.push({t:'bee',x:x+190,w:28,h:22,fly:92});
    x+=300+n*12+Math.random()*150;k++;
  }
  Object.assign(S,{n,x:0,y:0,vy:0,jumps:0,o,d,hurt:0,t:0,msg:n?'':'المس الشاشة لتقفز، ومرتين لتقفز أعلى',msgT:4,held:n===1?{x:LEN[1]*.45}:null,ropesAt:S.ropes,datesAt:S.dates});
}
function size(){const r=cv.getBoundingClientRect(),dpr=Math.min(2,devicePixelRatio||1);if(!r.width) return;cv.width=r.width*dpr;cv.height=r.height*dpr;W=Math.max(360,Math.min(760,r.width));H=r.height*W/r.width;c.setTransform(cv.width/W,0,0,cv.width/W,0,0);}
const heavy=()=>S.purse==='kept';
function jump(){if(!run) return;if(S.jumps<2){S.vy=JUMP*(heavy()?.84:1)*(S.jumps?.86:1);S.jumps++;beep([[heavy()?240:340,.12,heavy()?330:620]]);}}
function hud(){$('hDates').textContent='تمر '+S.dates;$('hRope').textContent='الحبال '+S.ropes+' من 3';}
function step(dt){
  S.t+=dt;S.msgT-=dt;S.hurt-=dt;S.x+=SPEED[S.n]*dt;
  S.vy-=G*dt;S.y+=S.vy*dt;if(S.y<=0){S.y=0;S.vy=0;S.jumps=0;}
  const px=S.x+PX;
  S.o.forEach(o=>{
    if(o.t==='bee') o.x-=46*dt;
    if(S.hurt>0||o.hit) return;
    const over=px+18>o.x+4&&px-20<o.x+o.w-4;if(!over) return;
    const bad=o.t==='water'?S.y<2&&px>o.x+10&&px<o.x+o.w-10:o.t==='bee'?S.y+52>o.fly&&S.y+8<o.fly+o.h:S.y<o.h-5;
    if(bad){o.hit=1;S.hurt=1.3;S.ropes--;hud();beep([[200,.25,90]]);
      if(S.ropes<=0) return fall();}
  });
  S.d.forEach(d=>{if(d.got) return;const near=S.returned&&S.n>0?64:30;if(Math.abs(d.x-px)<near&&Math.abs(d.y-(S.y+34))<near+8){d.got=1;S.dates++;hud();beep([[880,.07,1100]]);}});
  if(S.held&&heavy()&&!S.held.said&&S.x+W*.6>S.held.x){S.held.said=1;S.msg='«هل رأى أحد صرّتي؟»';S.msgT=3.5;}
  if(run&&S.x>LEN[S.n]) arrive();
}
const PX=92;
// ===== الرسم =====
const blob=(x,y,rx,ry,f)=>{c.fillStyle=f;c.beginPath();c.ellipse(x,y,rx,ry,0,0,7);c.fill();};
const line=(p,w,s)=>{c.strokeStyle=s;c.lineWidth=w;c.lineCap='round';c.lineJoin='round';c.beginPath();p.forEach((a,i)=>i?c.lineTo(a[0],a[1]):c.moveTo(a[0],a[1]));c.stroke();};
const path=(d,f)=>{c.fillStyle=f;c.fill(new Path2D(d));};
function hills(off,base,amp,len,col){c.fillStyle=col;c.beginPath();c.moveTo(0,H);for(let x=0;x<=W+12;x+=12) c.lineTo(x,base-Math.sin((x+off)/len)*amp-Math.sin((x+off)/len*2.3)*amp*.35);c.lineTo(W+12,H);c.fill();}
// جبال الحجر في الأفق
function peaks(off,g,h,col){c.fillStyle=col;c.beginPath();c.moveTo(-10,g);const w=74,s=Math.floor(off/w);for(let i=-1;i<=W/w+2;i++){const k=((s+i)*7919%13+13)%13/13;c.lineTo(i*w-off%w,g-h*(.45+k*.55));c.lineTo(i*w-off%w+w*.5,g-h*(.3+k*.2));}c.lineTo(W+80,g);c.fill();}
function ibex(x,y,t,air,hurt,purse){
  c.save();c.translate(x,y);if(hurt&&Math.floor(t*14)%2) c.globalAlpha=.45;c.scale(1.12,1.12);
  blob(0,0,26,4,'rgba(29,43,79,.16)');const a=air?.5:Math.sin(t*17)*.75;
  [[-15,a,'#AD7040'],[13,-a,'#AD7040'],[-10,-a,'#C98B52'],[18,a,'#C98B52']].forEach(([lx,r,f])=>{const kx=lx+Math.sin(r)*10,ky=-11,fx=kx+Math.sin(r-.35)*9;line([[lx,-22],[kx,ky],[fx,-2]],6,f);line([[fx,-3],[fx+3,-2]],6,'#5B3D2E');});
  blob(1,-29,25,13,'#D99C62');blob(-3,-24,18,7,'#EFC893');line([[-23,-34],[-30,-40]],6,'#5B3D2E');
  line([[19,-34],[28,-50]],13,'#D99C62');line([[17,-40],[29,-37]],7,'#F2803A');line([[17,-40],[4,-44+Math.sin(t*12)*4],[-6,-42+Math.sin(t*12+1)*6]],5,'#D9651F');
  c.lineCap='round';c.strokeStyle='#5B3D2E';c.lineWidth=6;c.beginPath();c.moveTo(30,-62);c.quadraticCurveTo(24,-90,-2,-78);c.stroke();c.strokeStyle='#9A6E50';c.lineWidth=3.500;c.setLineDash([2,4]);c.beginPath();c.moveTo(29,-64);c.quadraticCurveTo(23,-88,0,-78);c.stroke();c.setLineDash([]);
  blob(33,-54,12,10,'#D99C62');blob(43,-50,8,6.500,'#FBE6C8');blob(24,-56,8,4,'#AD7040');blob(36,-57,3.200,3.200,'#1D2B4F');blob(37,-58,1.100,1.100,'#fff');line([[42,-47],[47,-48]],2,'#5B3D2E');line([[38,-43],[37,-36]],5,'#5B3D2E');
  // الصندوق والحبال
  path('M-20-62h30v22h-30z','#8A5F32');path('M-22-68h34v8h-34z','#A9743C');blob(-5,-54,3,3,'#E0A93B');for(let i=0;i<S.ropes;i++) line([[-15+i*10,-68],[-15+i*10,-40]],2.500,'#F3E1BE');
  if(purse){blob(-20,-33+Math.sin(t*17)*2,9,10,'#B23A5B');line([[-25,-42],[-15,-42]],3,'#E0A93B');}
  c.restore();
}
function bird(x,y,t){c.save();c.translate(x,y);const f=Math.sin(t*9)*12;path(`M0 0Q-14 ${-10-f}-30 ${-4-f}Q-14 2 0 6Q14 2 30 ${-4-f}Q14 ${-10-f} 0 0z`,'#7A4A2B');blob(4,2,11,6,'#9C6B41');blob(14,0,5,4.500,'#FBE6C8');line([[18,0],[21,2]],3,'#E0A93B');c.restore();}
function draw(){
  const s=SKY[S.n],g=H*.74;c.clearRect(0,0,W,H);c.fillStyle=s[0];c.fillRect(0,0,W,H);
  if(S.n===2) for(let i=0;i<26;i++) blob((i*97+30)%W,(i*53)%(g*.55)+60,1.500,1.500,'#FFF3D1');
  blob(W*.78,H*.2,30,30,s[3]);if(S.n===2) blob(W*.78+11,H*.2-7,26,26,s[0]);
  for(let i=0;i<3;i++){const x=((i*230-S.x*.05)%(W+200)+W+200)%(W+200)-90,y=H*(.24+i*.09);if(S.n<2){c.fillStyle='rgba(255,255,255,.55)';c.beginPath();c.roundRect?c.roundRect(x,y,96,20,10):c.rect(x,y,96,20);c.fill();c.beginPath();c.roundRect?c.roundRect(x+20,y-14,46,24,12):c.rect(x+20,y-14,46,24);c.fill();}}
  peaks(S.x*.08,g,H*.3,S.n===2?'#30407A':S.n?'#F0AE72':'#C9DDC9');peaks(S.x*.11+130,g,H*.2,S.n===2?'#374684':S.n?'#E9A066':'#D3DDB9');
  hills(S.x*.15,g-70,34,120,S.n===2?'#3B4275':S.n?'#E8A968':'#DDE3BE');hills(S.x*.4+80,g-26,20,86,s[1]);
  c.fillStyle=s[2];c.fillRect(0,g,W,H-g);
  c.fillStyle='rgba(255,255,255,.16)';for(let i=0;i<9;i++){const x=((i*131-S.x)%(W+140)+W+140)%(W+140)-70;c.fillRect(x,g+22+(i%4)*26,46,5);}
  for(let i=0;i<4;i++){const gap=W*.9,x=((i*gap-S.x*.7)%(gap*4)+gap*4)%(gap*4)-60;line([[x,g],[x+4,g-86]],10,'#9C6B41');[-1,-.5,.5,1].forEach(k=>{c.strokeStyle='#2F8A5B';c.lineWidth=7;c.beginPath();c.moveTo(x+4,g-86);c.quadraticCurveTo(x+4+k*26,g-112,x+4+k*46,g-84+Math.abs(k)*8);c.stroke();});}
  S.o.forEach(o=>{const x=o.x-S.x;if(x>W+60||x<-140) return;
    if(o.t==='rock'){path(`M${x} ${g}l5-20 12-9 13 7 5 22z`,'#7E6A5C');path(`M${x+5} ${g-20}l12-9 4 10-9 6z`,'#A08A79');}
    if(o.t==='bush'){blob(x+12,g-13,13,13,'#2F8A5B');blob(x+30,g-15,15,16,'#3E9E68');blob(x+22,g-24,11,11,'#3E9E68');[[10,-16],[28,-22],[36,-10]].forEach(q=>blob(x+q[0],g+q[1],2.500,2.500,'#F2803A'));}
    if(o.t==='log'){path(`M${x} ${g}v-22h54v22z`,'#8A5F32');blob(x+55,g-11,6,11,'#D9A877');blob(x+55,g-11,3,6,'#8A5F32');}
    if(o.t==='water'){path(`M${x} ${g}h${o.w}l-9 26h-${o.w-18}z`,'#2E9CB5');line([[x+16,g+8+Math.sin(S.t*4)*2],[x+o.w*.4,g+8]],3,'#BFEAF2');line([[x+o.w*.5,g+16],[x+o.w-18,g+16+Math.sin(S.t*4)*2]],3,'#BFEAF2');}
    if(o.t==='bee'){const y=g-o.fly-10+Math.sin(S.t*7+o.x*.01)*6;blob(x+10,y-9,8,6,'rgba(255,255,255,.85)');blob(x+14,y,14,10,'#FFC83D');line([[x+10,y-8],[x+10,y+8]],4,'#1D2B4F');line([[x+18,y-7],[x+18,y+7]],4,'#1D2B4F');blob(x+4,y-1,1.800,1.800,'#1D2B4F');}
  });
  S.d.forEach(d=>{if(d.got) return;const x=d.x-S.x;if(x<-20||x>W+20) return;const y=g-d.y-10+Math.sin(S.t*4+d.x)*3;blob(x,y,7,10,'#8E3D1E');blob(x-2,y-3,2,3.500,'#D98A5F');blob(x,y-10,4,2.500,'#E0A93B');});
  if(S.held&&heavy()){const x=S.held.x-S.x;if(x>-60&&x<W+60){path(`M${x-17} ${g}l5-46q12-12 24 0l5 46z`,'#fff');blob(x,g-62,14,14,'#C98B5C');path(`M${x-17} ${g-64}q17-32 34 0q-17-8-34 0z`,'#2F6FA8');path(`M${x-12} ${g-58}q12 30 24 0z`,'#fff');blob(x-5,g-63,2,2,'#1D2B4F');blob(x+4,g-63,2,2,'#1D2B4F');}}
  const end=LEN[S.n]+PX+70-S.x;if(end<W+120){if(S.n===2){path(`M${end} ${g}v-90h120v90z`,'#F0D5A4');path(`M${end+40} ${g}v-44q18-26 36 0v44z`,'#7A4A2B');blob(end+58,g-68,7,7,'#FFD27A');}else{line([[end,g],[end,g-54]],6,'#7A4A2B');path(`M${end-6} ${g-74}h58l12 13-12 13h-58z`,'#F2803A');}}
  if(S.returned&&S.n>0) bird(PX+16+Math.sin(S.t*2)*14,g-S.y-150+Math.sin(S.t*3)*8,S.t);
  ibex(PX,g-S.y,S.t,S.y>0,S.hurt>0,heavy());
  if(S.msg&&S.msgT>0){c.font="800 19px 'Baloo Bhaijaan 2',Tajawal,sans-serif";c.textAlign='center';c.direction='rtl';const w=Math.min(W-24,c.measureText(S.msg).width+34);c.fillStyle='#fff';c.beginPath();if(c.roundRect) c.roundRect(W/2-w/2,86,w,44,18);else c.rect(W/2-w/2,86,w,44);c.fill();c.fillStyle='#1D2B4F';c.fillText(S.msg,W/2,115,w-20);}
}
function loop(t){if(!run) return;const dt=Math.min(.033,(t-last)/1000||0);last=t;step(dt);if(run||S) draw();if(run) raf=requestAnimationFrame(loop);}
function go(){$('dlg').classList.remove('on');run=1;last=performance.now();hud();cancelAnimationFrame(raf);raf=requestAnimationFrame(loop);}
function ask(h,p,btns,small){run=0;$('dlgIn').innerHTML=`<h2>${h}</h2><p>${p}</p>${small?`<small>${small}</small>`:''}`;btns.forEach(([t,f,alt])=>{const b=document.createElement('button');b.className='btn'+(alt?' alt':'');b.textContent=t;b.onclick=()=>{beep([[500,.08,640]]);f();};$('dlgIn').append(b);});$('dlg').classList.add('on');setTimeout(()=>{const b=$('dlgIn').querySelector('button');if(b) b.focus({preventScroll:true});},350);}
const next=n=>{S.ease=0;S.ropes=Math.max(S.ropes,2);stage(n);go();};
function fall(){ask('انفكّت الحبال!','جلس وعّول، وربط الصندوق من جديد، وقال: «لن أصل بأمانة مكسورة.»',[['أعد المرحلة',()=>{S.ropes=3;S.dates=S.datesAt;S.ease++;stage(S.n);go();}]]);}
function arrive(){
  if(S.n===0) return ask('صرّة على الطريق!','فيها قطع فضية تلمع، ولا أحد حولها.\nهمس وعّول: «يمكنني أن أشتري بها جبلًا من التمر!»',[['خذها معك',()=>{S.purse='kept';next(1);}],['ابحث عن صاحبها',findOwner]]);
  if(S.n===1){const box=()=>ask('الصندوق يهتز!','شيء في الداخل يقول: «بلوب... بلوب.»\nلا أحد يراك. ماذا تفعل؟',[['نظرة صغيرة فقط',()=>{S.open=true;ask('أوه!','فاحت رائحة العسل في الوادي كله...\nوسمع وعّول من بعيد: «زززززز»',[['اركض!',()=>next(2)]]);}],['أتركه مغلقًا',()=>{S.ropes=3;ask('عقدة جديدة','ربط وعّول حبلًا إضافيًا وقال: «لا بد أن أصل قبل أن تنام خالة سلمى.»\nعادت الحبال كلها قوية.',[['أكمل الطريق',()=>next(2)]]);}]]);
    return heavy()?ask('ظهرك يؤلمك','لماذا صارت القفزات ثقيلة؟ الصرّة تخشخش مع كل خطوة.\nوالعم حمدان ما زال يبحث هناك عند النخلة.',[['أعيدها إليه',()=>findOwner(box)],['أكمل بها',box,1]]):box();}
  heavy()?ask('زوج خالة سلمى','فتح الباب رجل حزين. إنه العم حمدان!\nقال: «ضاعت صرّتي اليوم، وفيها ثمن دواء أمي.»\nنظر وعّول إلى الأرض.',[['«هذه صرّتك. سامحني.»',()=>{S.purse='late';finale();}]]):finale();
}
function findOwner(then){S.purse='back';S.returned=true;const f=typeof then==='function'?then:()=>next(1);
  ask('العم حمدان!','وصف الصرّة قبل أن يراها: «حمراء، ورباطها ذهبي.»\nفرح حتى طارت كمّته! وقال: «سيرافقك صقري شهاب. إنه يحب جمع التمر.»',[['هيا يا شهاب!',f]]);}
function finale(){
  if(S.open&&!S.told) return ask('خالة سلمى تنظر إلى الصندوق','قالت: «هل فتحه أحد؟»\nسكت وعّول. النحلة الأخيرة ما زالت فوق قرنه.',[['«نعم، أنا فتحته.»',()=>{S.told=true;end();}],['«لا أعرف...»',()=>ask('زززز','هبطت النحلة على أنف وعّول، وعليها نقطة عسل.\nنظرت خالة سلمى إلى النحلة، ثم إليه، وانتظرت بابتسامة.',[['«أنا فتحته. آسف.»',()=>{S.told=true;end();}]])]]);
  end();
}
async function end(){
  const g=S,clean=S.purse==='back'&&!S.open;ask('طرق وعّول الباب...','',[]);
  const r=await award('box');if(S!==g||!$('game').classList.contains('on')) return;
  if(r==='fail') return ask('لم تُحفظ النقاط بعد','تحقق من الاتصال، ثم حاول مرة أخرى.',[['حاول مرة أخرى',end]]);
  const first=r==='new';beep([[523,.12],[659,.12],[784,.12],[1046,.3]]);
  const gift=clean?'في الصندوق عسل لأطفال الحارة، وتحته وشاح صغير عليه اسم وعّول!\nقالت: «خبأته هنا لأنني عرفت أنك لن تفتحه.»'
    :S.told?'ابتسمت وقالت: «نقص العسل قليلًا، لكن صدقك أحلى منه.»\nثم أعطته وشاحًا صغيرًا. كان مخبأً في الصندوق مفاجأةً له!'
    :'في الصندوق عسل لأطفال الحارة. ملأت خالة سلمى صحنًا لوعّول وقالت: «ردَدتَ الصرّة، فارتاح قلبك وقلبنا.»';
  ask('وصل الصندوق!',gift,[[clean?'العب من جديد':'جرّب طريقًا آخر',start],['إلى الواحة',()=>{stopGame();view('hub');},1]],(first?'كسبت '+OASIS.find(o=>o.id==='box').pts+' نقطة. ':'')+'جمعت '+S.dates+' من التمر.'+(clean?'':' للحكاية نهاية أخرى لم ترها بعد.'));
}
function start(){S=newGame();stage(0);size();hud();draw();ask('صندوق خالة سلمى','سلّمك العم سعيد صندوقًا وقال: «أوصله إلى خالة سلمى خلف الجبل. هو أمانة عندك.»\nاقفز فوق العوائق، واحفظ الحبال الثلاثة.',[['انطلق!',go]]);}
window.stopGame=()=>{run=0;cancelAnimationFrame(raf);$('dlg').classList.remove('on');};
$('playGame').onclick=()=>{view('game');start();};
cv.onpointerdown=e=>{e.preventDefault();jump();};
addEventListener('keydown',e=>{if(run&&(e.code==='Space'||e.code==='ArrowUp')){e.preventDefault();if(!e.repeat) jump();}});
addEventListener('resize',()=>{if($('game').classList.contains('on')&&S){size();draw();}});
window.pauseGame=()=>{if(run) ask('استراحة','وعّول يشرب الماء وينتظرك.',[['أكمل',go]]);};
document.addEventListener('visibilitychange',()=>{if(document.hidden) pauseGame();});
// صورة الغلاف من اللعبة نفسها
S=newGame();stage(0);S.x=430;S.y=30;S.t=1.1;S.msg='';S.d.forEach(d=>{if(d.x<S.x+PX+30) d.got=1;});
{const main=c,cover=$('cover');c=cover.getContext('2d');W=440;H=220;c.setTransform(800/440,0,0,800/440,0,0);draw();c=main;}
window.__game={get s(){return S},get run(){return run},LEN,PX,step:n=>{for(let i=0;i<n&&run;i++) step(1/60);if(S) draw();},jump};
}
