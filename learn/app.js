const $=id=>document.getElementById(id);
const pic=k=>`<img src="img/${k}.webp" width="320" height="320" alt="">`;
const PLAY='<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 4.5v15a1 1 0 0 0 1.5.9l12-7.5a1 1 0 0 0 0-1.8l-12-7.5A1 1 0 0 0 7 4.5z"/></svg>',PAUSE='<svg viewBox="0 0 24 24" fill="currentColor"><rect x="5" y="4" width="5" height="16" rx="1.5"/><rect x="14" y="4" width="5" height="16" rx="1.5"/></svg>';
// داخل البرنامج: الإنجاز والنقاط من حساب الطفل. وعند فتح الصفحة وحدها: تجربة بلا نقاط
let APP=null;try{if(parent!==window&&parent.learnDone) APP=parent;}catch(e){}
if(APP) document.documentElement.classList.add('in');
let save={done:{},pts:{}},paused=false;const seen={};
const shown=()=>document.querySelector('.view.on').id;
window.learnState=s=>{save=s;document.documentElement.style.setProperty('--pt',s.top);document.querySelectorAll('[data-chip]').forEach(c=>{const k=c.dataset.chip,d=!!s.done[k];c.textContent=d?'أتممته':s.pts[k]+' نقطة';c.classList.toggle('done',d);});if(paused){paused=false;APP.learnFull(shown()!=='home');if(stage&&shown()==='lesson') stage.start();}};
window.learnBack=()=>{if(shown()==='home') return false;setAuto(false);view('home');return true;};
window.learnPause=()=>{paused=true;setAuto(false);hush();if(stage) stage.stop();};
function view(id){if(APP) APP.learnFull(id!=='home');document.querySelectorAll('.view').forEach(v=>v.classList.toggle('on',v.id===id));hush();clearTimeout(timer);if(stage) stage[id==='lesson'?'start':'stop']();scrollTo(0,0);}
let ac;function beep(list){try{ac=ac||new (window.AudioContext||window.webkitAudioContext)();ac.resume();let t=ac.currentTime;list.forEach(([f,d])=>{const o=ac.createOscillator(),v=ac.createGain();o.type='triangle';o.frequency.value=f;v.gain.setValueAtTime(.1,t);v.gain.exponentialRampToValueAtTime(.001,t+d);o.connect(v).connect(ac.destination);o.start(t);o.stop(t+d);t+=d*.7;});}catch(e){}}
// ===== الصوت: مشغّل واحد يفتحه أول ضغط، ويلوّن الكلمة لحظة نطقها =====
const au=new Audio();au.preload='auto';
let tok=0,raf2=0,lit=null,playing=false;
function mark(el){if(lit===el) return;if(lit) lit.classList.remove('on');lit=el;if(el){el.classList.add('on');const p=el.parentNode;if(mark.p!==p){mark.p=p;p.scrollIntoView({block:'nearest',behavior:'smooth'});}}}
function hush(){tok++;au.pause();cancelAnimationFrame(raf2);mark(null);playing=false;btn();}
function btn(){$('pl').innerHTML=playing?PAUSE:PLAY;$('pl').setAttribute('aria-label',playing?'أوقف الصوت':'اسمع');}
// يشغّل مقطعًا كاملًا أو جزءًا منه، ثم يكمل
function clip(name,els,from=0,to=0){
  const my=tok,W=CLIPS[name];
  return new Promise(ok=>{
    const end=r=>{au.onended=au.onerror=null;cancelAnimationFrame(raf2);if(my===tok){mark(null);ok(r);}};
    au.onended=()=>end(true);au.onerror=()=>end(false);
    const src='audio/'+name+'.mp3';if(au.getAttribute('src')!==src) au.setAttribute('src',src);
    const go=()=>{try{au.currentTime=from;}catch(e){}};if(au.readyState) go();else if(from) au.addEventListener('loadedmetadata',go,{once:true});
    const f=()=>{if(my!==tok) return;const t=au.currentTime;if(to&&t>=to){au.pause();return end(true);}if(els&&!au.seeking){let k=-1;for(let i=0;i<W.length;i++) if(t>=W[i][1]-.05) k=i;mark(k>=0&&t<=W[k][2]+.35?els[k]:null);}raf2=requestAnimationFrame(f);};
    const p=au.play();if(p) p.catch(()=>end(false));raf2=requestAnimationFrame(f);
  });
}
const wait=ms=>{const my=tok;return new Promise(ok=>setTimeout(()=>{if(my===tok) ok();},ms));};
// ===== المسرح: واحد لكل درس =====
let L0=LESSONS.wudu,STEPS=L0.steps,ORDER=L0.order,kind='wudu';
function pickLesson(k){kind=k;L0=LESSONS[k];STEPS=L0.steps;ORDER=L0.order;}
const stages={};let stage=null,timer=0,i=0,auto=false,slow=false;
function build(){
  const old=stage;stage=stages[kind];if(old&&old!==stage){old.stop();old.box.hidden=true;}
  if(stage){stage.box.hidden=false;return;}
  const box=document.createElement('div');box.className='box';$('stage').prepend(box);
  try{stage=window.THREE&&Stage3D.make(box,kind);}catch(e){stage=null;}
  if(stage){stage.view('angle');stage.snap();stage.ontouch=()=>$('hint').classList.add('off');stage.onfree=()=>vw(null);}
  else{ // جهاز لا يعرض ثلاثي الأبعاد: صورة لكل وضعية
    $('views').hidden=true;$('views').style.display='none';$('hint').hidden=true;box.replaceChildren();const im=new Image();im.alt='';box.append(im);
    const set=p=>{im.src='img/'+p+'.webp';},A={mouth:'w-mouth',nose:'w-nose',face:'w-face',armR:'w-arm',armL:'w-arm',head:'w-head',ears:'w-ears',footR:'w-foot',footL:'w-foot',hands:'w-hands',rest:'w-rest'};
    stage={start(){},stop(){},salam(){},view(){},snap(){},reset:set,go(p,s,cb){set(p);if(cb) setTimeout(cb,600);},act(a,n,s,rep,cb){set(A[a]);let k=0;const f=()=>{if(++k<=n){rep(k);setTimeout(f,900);}else cb();};setTimeout(f,900);}};
  }
  stage.box=box;stages[kind]=stage;
}
function vw(v){document.querySelectorAll('[data-v]').forEach(b=>{b.classList.toggle('on',b.dataset.v===v);b.setAttribute('aria-pressed',b.dataset.v===v);});}
// ===== الخطوة: حركة مع تكبيرها، ثم ما يقال فيها =====
function line([c,label,n],k){
  let h='',open=false,s=0;const W=CLIPS[c],q=QURAN.test(c);
  W.forEach(([w],j)=>{if(!open){h+=`<span class="ph" role="button" tabindex="0" data-c="${k}" data-a="${j}">`;open=true;}
    h+=`<i>${q&&c[0]!=='f'&&j===0?'﴿':''}${w}${q&&c[0]!=='f'&&j===W.length-1?'﴾':''}</i> `;
    if(/،$/.test(w)||j===W.length-1){if(/^f\d/.test(c)) h+=`<b>${c[1]}</b>`;h+='</span> ';open=false;}});
  return `${label?`<small>${label}</small>`:''}<div class="ln" data-k="${k}">${h}</div>${n?`<div class="beads">${Array.from({length:n},(_,x)=>`<span>${x+1}</span>`).join('')}</div>`:''}`;
}
const all=x=>[...(x.mv?[[x.mv,'أقول وأنا أتحرك']]:[]),...x.say];
const els=k=>[...document.querySelectorAll(`.ln[data-k="${k}"] i`)];
function step(n,back){
  if(n===STEPS.length-1) seen[kind]=true;
  const x=STEPS[i=n];hush();clearTimeout(timer);
  $('dots').innerHTML=STEPS.map((_,k)=>`<i class="${k<=n?'on':''}"></i>`).join('');
  $('ttl').textContent=x.t;$('do').textContent=x.d;$('say').scrollTop=0;mark.p=null;
  $('words').innerHTML=(x.n?`<small>أكرّرها 3 مرات</small><div class="beads rep">${[1,2,3].map(k=>`<span>${k}</span>`).join('')}</div>`:'')+all(x).map(line).join('')+(x.note?`<small style="margin-top:8px">${x.note}</small>`:'');
  $('pv').style.visibility=n?'':'hidden';$('nx').textContent=n===STEPS.length-1?'أنهيت':'التالي';
  $('pl').style.display=all(x).length?'':'none';$('re').disabled=!x.mv&&!x.turn&&!(x.act&&x.act!=='rest');$('re').style.opacity=$('re').disabled?.45:1;
  run(!back);
}
async function run(move){
  hush();const x=STEPS[i],my=tok,L=all(x);playing=L.length>0;btn();
  document.querySelectorAll('.beads span').forEach(b=>b.classList.remove('on'));
  let k=0,ok=true;
  const bd=[...document.querySelectorAll('.rep span')],moved=new Promise(r=>x.act?stage.act(x.act,x.n||1,slow?.5:1,n=>{if(my===tok&&bd[n-1]) bd[n-1].classList.add('on');},r):stage.go(x.pose,slow?.5:1,r));
  if(x.mv){if(move){ok=await clip(x.mv,els(0));}k=1;}
  if(!x.act||x.after) await moved;else await wait(700);if(my!==tok) return;
  if(L.length>k||x.mv) await wait(350);else await wait(auto?2600:300);
  for(;k<L.length&&ok;k++){
    const n=L[k][2]||1,bd=$('words').querySelectorAll('.beads:not(.rep) span');
    for(let r=0;r<n&&ok;r++){if(x.turn) stage.salam(1.25,3.4);ok=await clip(L[k][0],els(k));if(n>1&&bd[r]) bd[r].classList.add('on');await wait(n>1?450:250);}
  }
  if(x.act&&ok) await moved;if(my!==tok) return;
  playing=false;btn();
  if(auto&&ok){await wait(x.turn?2200:1100);if(i<STEPS.length-1) step(i+1);else setAuto(false);}
}
function setAuto(v){auto=v;$('auto').classList.toggle('on',v);$('auto').setAttribute('aria-pressed',v);$('auto').textContent=v?'أوقف العرض':L0.name;}
$('nx').onclick=()=>{if(i<STEPS.length-1) step(i+1);else{setAuto(false);view('game');game();}};
$('pv').onclick=()=>{setAuto(false);step(i-1,true);};
$('pl').onclick=()=>{if(playing){setAuto(false);hush();}else run(true);};
$('re').onclick=()=>{if(STEPS[i].act) return run(true);const p=i?STEPS[i-1].pose:'stand';if(!STEPS[i].turn) stage.reset(p);run(true);};
$('slow').onclick=()=>{slow=!slow;$('slow').classList.toggle('on',slow);$('slow').setAttribute('aria-pressed',slow);if(STEPS[i].mv||(STEPS[i].act&&STEPS[i].act!=='rest')) $('re').onclick();};
$('auto').onclick=()=>{if(auto){setAuto(false);hush();return;}setAuto(true);if(i===STEPS.length-1){if(kind==='salah') stage.go('stand',1);step(0);}else run(true);};
$('views').onclick=e=>{const b=e.target.closest('[data-v]');if(!b) return;vw(b.dataset.v);stage.view(b.dataset.v);$('hint').classList.add('off');};
// الضغط على جملة يعيدها وحدها
async function phrase(p){setAuto(false);hush();const k=+p.dataset.c,a=+p.dataset.a,c=all(STEPS[i])[k][0],W=CLIPS[c],z=a+p.querySelectorAll('i').length-1;playing=true;btn();const my=tok;
  await clip(c,els(k),a?Math.max(0,(W[a][1]+W[a-1][2])/2):0,z<W.length-1?(W[z][2]+W[z+1][1])/2:0);if(my===tok){playing=false;btn();}}
$('words').onclick=e=>{const p=e.target.closest('.ph');if(p) phrase(p);};
$('words').onkeydown=e=>{const p=e.target.closest('.ph');if(p&&(e.key==='Enter'||e.key===' ')){e.preventDefault();phrase(p);}};
document.addEventListener('visibilitychange',()=>{if(document.hidden){setAuto(false);hush();if(stage) stage.stop();}else if(stage&&!paused&&$('lesson').classList.contains('on')) stage.start();});
function open3d(k){pickLesson(k);setAuto(false);$('lesson').classList.add('on');build();if(kind==='salah') stage.reset('stand');view('lesson');if(stage.snap) stage.snap();step(0);}
document.querySelectorAll('[data-go]').forEach(b=>b.onclick=()=>open3d(b.dataset.go));
document.querySelectorAll('[data-play]').forEach(b=>b.onclick=()=>{pickLesson(b.dataset.play);view('game');game();});
document.addEventListener('click',e=>{if(e.target.closest('[data-home]')){setAuto(false);view('home');}});
// ===== النقاط: بعد إتمام الدرس ثم ترتيب خطواته، مرة واحدة =====
async function award(){
  if(!APP||save.done[kind]) return;
  const m=$('msg'),k=kind,b=(t,f)=>{const x=document.createElement('button');x.className='btn';x.textContent=t;x.onclick=f;m.append(x);};
  if(!seen[k]){m.textContent=L0.done+' شاهد الدرس كاملًا مع الجد، ثم رتّب الخطوات لتكسب نقاطه.';b('إلى الدرس',()=>open3d(k));return;}
  m.textContent='لحظة، نحفظ نقاطك...';const p=save.pts[k],r=await APP.learnDone(k);if(kind!==k||shown()!=='game') return;
  if(r){save.done[k]=1;m.textContent=L0.done+` كسبت ${p} نقطة!`;beep([[523,.12],[659,.12],[784,.12],[1046,.3]]);}
  else{m.textContent='لم تُحفظ النقاط بعد. تحقق من الاتصال، ثم حاول مرة أخرى.';b('حاول مرة أخرى',award);}
}
// ===== رتّب =====
function game(){
  let k=0;$('msg').textContent='اضغط ما تفعله أولًا.';
  $('slots').innerHTML=ORDER.map((_,n)=>`<div>${n+1}</div>`).join('');
  const mixd=ORDER.map((_,n)=>n).sort(()=>Math.random()-.5);
  $('pick').innerHTML=mixd.map(n=>`<button data-n="${n}">${pic(ORDER[n][0])}${ORDER[n][1]}</button>`).join('');
  document.querySelectorAll('#pick button').forEach(b=>b.onclick=()=>{
    if(+b.dataset.n===k){
      const s=$('slots').children[k];s.className='ok';s.innerHTML=pic(ORDER[k][0]);b.disabled=true;k++;beep([[523,.12],[659,.14]]);
      $('msg').textContent=k<ORDER.length?'صحيح! وماذا بعدها؟':L0.done;if(k===ORDER.length) award();
      if(k===ORDER.length){$('pick').innerHTML='';const r=document.createElement('button');r.className='btn';r.textContent='العب مرة أخرى';r.style.gridColumn='1/-1';r.onclick=game;$('pick').append(r);}
    }else{b.classList.remove('no');void b.offsetWidth;b.classList.add('no');beep([[240,.18]]);$('msg').textContent='قريب! تذكّر ماذا فعل الجد.';}
  });
}
btn();
if(APP) APP.learnReady();
