// غلاف «واحة وعّول»: الصفحة الرئيسية، قارئ القصص، وأسئلة الفهم
const $=id=>document.getElementById(id);
let save={pts:0,done:{}};
try{save=JSON.parse(localStorage.getItem('oasis'))||save;}catch(e){}
const keep=()=>{try{localStorage.setItem('oasis',JSON.stringify(save));}catch(e){}};
const award=(id,n)=>{const first=!save.done[id];if(first){save.pts+=n;save.done[id]=1;keep();}return first;};
// مؤثرات قصيرة فقط، بلا موسيقى
let ac;function beep(list){try{ac=ac||new (window.AudioContext||window.webkitAudioContext)();ac.resume();let t=ac.currentTime;list.forEach(([f,d,g])=>{const o=ac.createOscillator(),v=ac.createGain();o.type='triangle';o.frequency.setValueAtTime(f,t);if(g) o.frequency.exponentialRampToValueAtTime(g,t+d);v.gain.setValueAtTime(.12,t);v.gain.exponentialRampToValueAtTime(.001,t+d);o.connect(v).connect(ac.destination);o.start(t);o.stop(t+d);t+=d*.7;});}catch(e){}}
function view(id){document.querySelectorAll('.view').forEach(v=>v.classList.toggle('on',v.id===id));hush();if(id==='hub') hub();}
function hub(){
  $('pts').textContent='نقاطك: '+save.pts;
  $('gDone').textContent=save.done.box?'العب من جديد':'العب';$('gDone').className=save.done.box?'done':'';
  $('books').innerHTML=STORIES.map((s,i)=>{const p=s.pages[s.cover];return `<button class="card" data-story="${i}">${ART.svg(ART.bg[p.bg]+p.art().replace(/<g class="tap"[^>]*>/g,'<g>'))}<div><h3>${s.title}</h3><span>${s.series}، ${s.mins} دقائق</span><b class="${save.done[s.id]?'done':''}">${save.done[s.id]?'قرأتها':'اقرأ'}</b></div></button>`;}).join('');
  $('goals').innerHTML=STORIES.map(s=>`<li><b>${s.title}:</b> ${s.value}.</li>`).join('')+'<li><b>صندوق خالة سلمى:</b> حفظ الأمانة والسر، والصدق عند الخطأ. لا تقول اللعبة ذلك للطفل، بل يكتشفه من نتائج اختياره.</li><li>لا تُحتسب القصة إلا بعد إجابة أسئلة الفهم كلها، ومن يخطئ يعود إلى صفحة الدليل.</li>';
}
document.addEventListener('click',e=>{
  if(e.target.closest('[data-home]')){if(window.stopGame) stopGame();view('hub');}
  const b=e.target.closest('[data-story]');if(b) openStory(+b.dataset.story);
});
// ===== القارئ =====
let st,pg,qi,order;
function openStory(i){st=STORIES[i];pg=0;qi=-1;view('reader');page();}
function dots(n,on){$('dots').innerHTML=Array.from({length:n},(_,k)=>`<i class="${k<=on?'on':''}"></i>`).join('');}
function page(back){
  hush();const p=st.pages[pg];dots(st.pages.length,pg);
  $('stage').innerHTML=`<div id="scene">${ART.svg(ART.bg[p.bg]+p.art(),st.title)}</div><div id="text">${p.t.split('\n').map(l=>`<p>${l}</p>`).join('')}${p.src?`<small>${p.src}</small>`:''}</div><div class="foot">${back?'<button class="btn" id="nx">عرفت الجواب</button>':(pg?'<button class="btn alt" id="pv">السابق</button>':'')+`<button class="btn" id="nx">${pg===st.pages.length-1?'إلى الأسئلة':'التالي'}</button>`}</div>`;
  const t=$('scene').querySelector('.tap');
  const hit=()=>{t.classList.remove('jolt');void t.getBoundingClientRect();t.classList.add('jolt');beep([[520,.12,760],[760,.16,420]]);const s=document.createElement('div');s.className='say';s.textContent=t.dataset.say;$('scene').querySelectorAll('.say').forEach(x=>x.remove());$('scene').append(s);setTimeout(()=>s.remove(),1500);};
  t.onclick=hit;t.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();hit();}};
  if($('pv')) $('pv').onclick=()=>{pg--;page();};
  $('nx').onclick=()=>{if(back) return quiz();if(pg<st.pages.length-1){pg++;page();}else{qi=0;order=null;quiz();}};
  $('speak').hidden=!voice();
}
function quiz(){
  hush();$('speak').hidden=true;
  if(qi>=st.qs.length) return finish();
  const q=st.qs[qi];dots(st.qs.length,qi);
  order=order||q.a.map((_,i)=>i).sort(()=>Math.random()-.5);
  $('stage').innerHTML=`<div id="quiz"><h2>${q.q}</h2>${order.map(i=>`<button class="ans" data-i="${i}">${q.a[i]}</button>`).join('')}<div id="hint" role="status"></div></div>`;
  document.querySelectorAll('.ans').forEach(b=>b.onclick=()=>{
    if(+b.dataset.i===0){
      b.className='ans yes';beep([[523,.14],[659,.14],[784,.22]]);document.querySelectorAll('.ans').forEach(x=>x.disabled=true);
      setTimeout(()=>{if($('reader').classList.contains('on')&&$('quiz')){qi++;order=null;quiz();}},900);
    }else{
      b.className='ans no';b.disabled=true;beep([[260,.2,180]]);
      $('hint').innerHTML='<div class="hintbox">قريب! الجواب مختبئ في القصة.<button class="btn" id="look">أرني الصفحة</button></div>';
      $('look').onclick=()=>{pg=q.back;page(true);};
    }
  });
}
function finish(){
  const first=award(st.id,10);beep([[523,.12],[659,.12],[784,.12],[1046,.3]]);dots(1,0);
  $('stage').innerHTML=`<div class="end"><svg aria-hidden="true"><use href="#ibex"></use></svg><h2>${first?'كسبت 10 نقاط!':'أحسنت القراءة!'}</h2><p class="dinner"><b>سؤال لعشاء الليلة</b>${st.dinner}</p><button class="btn" data-home>إلى الواحة</button></div>`;
}
// القراءة الصوتية بصوت الجهاز، إن وُجد صوت عربي
const voice=()=>{try{return speechSynthesis.getVoices().find(v=>/^ar/i.test(v.lang));}catch(e){return null;}};
function hush(){try{speechSynthesis.cancel();}catch(e){}}
$('speak').onclick=()=>{if(speechSynthesis.speaking) return hush();const u=new SpeechSynthesisUtterance(st.pages[pg].t.replace(/[﴿﴾]/g,''));u.voice=voice();u.lang=u.voice.lang;u.rate=.9;speechSynthesis.speak(u);};
try{speechSynthesis.onvoiceschanged=()=>{if(st&&$('scene')) $('speak').hidden=!voice();};}catch(e){}
hub();
