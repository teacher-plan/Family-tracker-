const $=id=>document.getElementById(id);
let lv='s';try{lv=localStorage.getItem('learn_lv')||'s';}catch(e){}
const still=matchMedia('(prefers-reduced-motion:reduce)').matches;
function view(id){document.querySelectorAll('.view').forEach(v=>v.classList.toggle('on',v.id===id));cancelAnimationFrame(raf);clearTimeout(timer);scrollTo(0,0);}
function level(x){lv=x;try{localStorage.setItem('learn_lv',x);}catch(e){}document.querySelectorAll('[data-lv]').forEach(b=>{b.classList.toggle('on',b.dataset.lv===x);b.setAttribute('aria-pressed',b.dataset.lv===x);});}
let ac;function beep(list){try{ac=ac||new (window.AudioContext||window.webkitAudioContext)();ac.resume();let t=ac.currentTime;list.forEach(([f,d])=>{const o=ac.createOscillator(),v=ac.createGain();o.type='triangle';o.frequency.value=f;v.gain.setValueAtTime(.1,t);v.gain.exponentialRampToValueAtTime(.001,t+d);o.connect(v).connect(ac.destination);o.start(t);o.stop(t+d);t+=d*.7;});}catch(e){}}
// ===== الحركة: الجد يبدأ، وناصر يتبعه بعد لحظة =====
let raf=0,timer=0,now=POSE.stand,i=0;
const ease=t=>t<.5?2*t*t:1-(2-2*t)**2/2;
function move(to,via,done){
  cancelAnimationFrame(raf);clearTimeout(timer);
  const path=[now,...(via?[POSE[via]]:[]),POSE[to]],T=(path.length-1)*850,LAG=420,t0=performance.now();
  const at=ms=>{const k=Math.max(0,Math.min(1,ms/T))*(path.length-1),n=Math.min(path.length-2,Math.floor(k));return blend(path[n],path[n+1],ease(k-n));};
  if(still){now=POSE[to];$('stage').innerHTML=scene(now,now);if(done) done();return;}
  const f=t=>{const ms=t-t0;now=at(ms);$('stage').innerHTML=scene(now,at(ms-LAG));if(ms<T+LAG) raf=requestAnimationFrame(f);else{now=POSE[to];if(done) done();}};
  raf=requestAnimationFrame(f);
}
function salam(k=0){const s=[1,2,0][k];$('stage').innerHTML=scene(POSE.sit,POSE.sit,s,s);if(k<2) timer=setTimeout(()=>salam(k+1),1500);}
function step(n){
  const x=STEPS[i=n],w=x[lv];
  $('dots').innerHTML=STEPS.map((_,k)=>`<i class="${k<=n?'on':''}"></i>`).join('');
  $('ttl').textContent=x.t;$('do').textContent=x.d;$('say').scrollTop=0;
  const note=lv==='s'&&x.ns||x.note;
  $('words').style.display=w||note?'':'none';
  $('words').innerHTML=(w?`<small>أقول${x.n?' 3 مرات':''}</small>${w}`:'')+(note?`<small>${note}</small>`:'')+(x.n?`<div id="beads">${[1,2,3].map(k=>`<button aria-label="المرة ${k}">${k}</button>`).join('')}</div>`:'');
  document.querySelectorAll('#beads button').forEach(b=>b.onclick=()=>{b.classList.toggle('on');if(b.classList.contains('on')) beep([[520,.12]]);});
  $('pv').style.display=n?'':'none';$('nx').textContent=n===STEPS.length-1?'أنهيت':'التالي';
  move(x.pose,x.via,x.turn?()=>{timer=setTimeout(()=>salam(),300);}:null);
}
$('nx').onclick=()=>{if(i<STEPS.length-1) step(i+1);else{view('game');game();}};
$('pv').onclick=()=>step(i-1);
$('go').onclick=()=>{now=POSE.stand;view('lesson');step(0);};
$('play').onclick=()=>{view('game');game();};
document.addEventListener('click',e=>{const b=e.target.closest('[data-lv]');if(b) level(b.dataset.lv);if(e.target.closest('[data-home]')) view('home');});
// ===== رتّب =====
function game(){
  let k=0;$('msg').textContent='اضغط ما تفعله أولًا.';
  $('slots').innerHTML=ORDER.map((_,n)=>`<div>${n+1}</div>`).join('');
  const mixd=ORDER.map((_,n)=>n).sort(()=>Math.random()-.5);
  $('pick').innerHTML=mixd.map(n=>`<button data-n="${n}">${mini(ORDER[n][0])}${ORDER[n][1]}</button>`).join('');
  document.querySelectorAll('#pick button').forEach(b=>b.onclick=()=>{
    if(+b.dataset.n===k){
      const s=$('slots').children[k];s.className='ok';s.innerHTML=mini(ORDER[k][0]);b.disabled=true;k++;beep([[523,.12],[659,.14]]);
      $('msg').textContent=k<ORDER.length?'صحيح! وماذا بعدها؟':'أحسنت! هذه ركعة كاملة.';
      if(k===ORDER.length){$('pick').innerHTML='';const r=document.createElement('button');r.className='btn';r.textContent='العب مرة أخرى';r.style.gridColumn='1/-1';r.onclick=game;$('pick').append(r);}
    }else{b.classList.remove('no');void b.offsetWidth;b.classList.add('no');beep([[240,.18]]);$('msg').textContent='قريب! تذكّر ماذا فعل الجد.';}
  });
}
$('cover').innerHTML=scene(POSE.sujud,POSE.stand).replace(/xMidYMax slice/,'xMidYMid meet');level(lv);
