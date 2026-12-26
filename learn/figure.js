// شخصية جانبية تتجه إلى اليسار. كل وضعية نقاط مفاصل، والحركة انتقال بينها. الأرض عند y=0.
const POSE={
  stand:{ank:[0,-7],kn:[-2,-50],hip:[3,-96],sh:[1,-154],hd:[-3,-186],el:[7,-126],hn:[1,-98],hr:-12,ft:0},
  bow:{ank:[2,-7],kn:[4,-50],hip:[14,-94],sh:[-50,-98],hd:[-84,-99],el:[-26,-76],hn:[-1,-54],hr:-84,ft:0},
  sujud:{ank:[42,-13],kn:[-6,-13],hip:[24,-52],sh:[-38,-38],hd:[-68,-23],el:[-32,-22],hn:[-60,-6],hr:-112,ft:70},
  sit:{ank:[20,-9],kn:[-42,-15],hip:[8,-28],sh:[4,-88],hd:[0,-120],el:[-1,-56],hn:[-32,-33],hr:-12,ft:-160},
  kneel:{ank:[36,-10],kn:[-4,-14],hip:[2,-62],sh:[-8,-118],hd:[-16,-149],el:[-6,-88],hn:[-10,-62],hr:-20,ft:60}
};
const mix=(a,b,t)=>Array.isArray(a)?a.map((v,i)=>v+(b[i]-v)*t):a+(b-a)*t;
const blend=(a,b,t)=>Object.fromEntries(Object.keys(a).map(k=>[k,mix(a[k],b[k],t)]));
// turn: 0 جانبي، 1 يلتفت يمينًا (بعيدًا عنا)، 2 يلتفت يسارًا (نحونا)
function headSvg(o,turn){
  const s=o.skin,c=o.cap;
  const cap=o.kumma?`<path d="M-21-7c-1-24 43-24 42 0z" fill="#fff" stroke="${c}" stroke-width="1.500"/><path d="M-18-14l5-5 5 5 5-5 5 5 5-5 5 5 5-5" fill="none" stroke="${c}" stroke-width="2.200"/>`
    :`<path d="M-23-5c-5-32 52-34 47 1-14-7-32-7-47-1z" fill="${c}"/><path d="M-21-11c12-10 30-14 43-3M-15-20c12-6 24-4 32 5" fill="none" stroke="#fff" stroke-width="2.500" opacity=".8"/>`;
  if(turn===1) return `<circle r="21" fill="${s}"/><path d="M-21-2c0 14 8 20 21 20s21-6 21-20z" fill="${o.beard?'#EDEDF0':'#4A372E'}"/>${cap}`;
  const eyes=turn===2?'<circle cx="-8" cy="0" r="2.700" fill="#1D2B4F"/><circle cx="8" cy="0" r="2.700" fill="#1D2B4F"/>':'<path d="M-15 0q4 4 8 1" fill="none" stroke="#1D2B4F" stroke-width="2.600" stroke-linecap="round"/>';
  const beard=!o.beard?'':turn===2?'<path d="M-20 3c0 26 10 32 20 32s20-6 20-32c-6 6-12 7-20 7s-14-1-20-7z" fill="#fff" stroke="#DDE0E8" stroke-width="1"/>':'<path d="M9-2C8 8-4 9-17 8c-1 16 3 26 11 27 12 0 19-14 19-36z" fill="#fff" stroke="#DDE0E8" stroke-width="1"/>';
  const mouth=turn===2?'<path d="M-5 10q5 4 10 0" fill="none" stroke="#7A3B2A" stroke-width="2.200" stroke-linecap="round"/>':'<path d="M-17 10q4 3 8 1" fill="none" stroke="#7A3B2A" stroke-width="2.200" stroke-linecap="round"/>';
  return `<circle r="21" fill="${s}"/>${turn===2?'':`<path d="M-20-2q-8 5-1 8z" fill="${s}"/><circle cx="6" cy="3" r="4" fill="#B97B4E"/>`}${beard}${eyes}${mouth}${cap}`;
}
function figure(p,o){
  const P=(...k)=>'M'+k.map(x=>p[x].map(n=>n.toFixed(1)).join(' ')).join('L');
  const L=(d,w,c)=>`<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const e=o.edge,r=o.robe,hem=[mix(p.kn[0],p.ank[0],.72),mix(p.kn[1],p.ank[1],.72)],legs=P('hip','kn')+'L'+hem,body=P('hip','sh'),arm=P('sh','el','hn');
  const foot=`<g transform="translate(${p.ank[0]} ${p.ank[1]}) rotate(${p.ft})"><path d="M8-4C2-8-8-6-18 1c-4 4 0 7 4 7H6c6 0 7-8 2-12z" fill="${o.skin}"/></g>`;
  const cuff=[p.el[0]+(p.hn[0]-p.el[0])*.72,p.el[1]+(p.hn[1]-p.el[1])*.72];
  return `<g transform="translate(${o.x} ${o.y}) scale(${o.s})">${foot}${L(legs,37,e)}${L(body,42,e)}${L(legs,33,r)}${L(body,38,r)}`
    +`<g transform="translate(${p.hd[0]} ${p.hd[1]}) rotate(${p.hr+(o.turn?12:0)})">${headSvg(o,o.turn||0)}</g>`
    +`<circle cx="${p.hn[0]}" cy="${p.hn[1]}" r="7.500" fill="${o.skin}"/>${L('M'+p.sh+'L'+p.el+'L'+cuff,17,e)}${L('M'+p.sh+'L'+p.el+'L'+cuff,13.5,r)}</g>`;
}
const JADD={x:176,y:262,s:1,skin:'#C08257',cap:'#B23A5B',beard:1,robe:'#FFFFFF',edge:'#D5D9E4'};
const NASSER={x:318,y:278,s:.68,skin:'#D79A6C',cap:'#0E7C7B',kumma:1,robe:'#EAF6F4',edge:'#B9D6D0'};
const ROOM=(()=>{
  const arch=x=>`<path d="M${x} 214v-84c0-52 76-52 76 0v84z" fill="#FFF3DA"/><path d="M${x+9} 214v-82c0-40 58-40 58 0v82z" fill="#BFE6E3"/><path d="M${x+38} 102v112M${x+9} 150h58" stroke="#FFF3DA" stroke-width="4"/>`;
  return `<path d="M0 0h400v300H0z" fill="#F0D9AE"/><path d="M0 0h400v26H0z" fill="#0E7C7B"/><path d="M0 26${Array.from({length:20},()=>'l10 10 10-10').join('')}" fill="#0E7C7B"/>${arch(196)}${arch(300)}`
  +'<path d="M12 214v-96c0-74 116-74 116 0v96z" fill="#0E7C7B"/><path d="M26 214v-94c0-56 88-56 88 0v94z" fill="#D8EFEA"/><path d="M70 72l6 10 11 2-8 8 2 12-11-6-11 6 2-12-8-8 11-2z" fill="#E0A93B"/>'
  +'<path d="M286 26v26" stroke="#8A5F32" stroke-width="3"/><path d="M272 54h28l-5 24h-18z" fill="#FFE6A8" stroke="#8A5F32" stroke-width="3"/>'
  +'<path d="M0 214h400v86H0z" fill="#B5654A"/><path d="M0 214h400" stroke="#8E4A34" stroke-width="4"/>'
  +'<path d="M44 246h206l16 28H30z" fill="#0E7C7B"/><path d="M58 251h180l11 18H46z" fill="none" stroke="#E0A93B" stroke-width="2.500"/>'
  +'<path d="M250 268h110l10 20H240z" fill="#F2803A"/><path d="M259 272h93l6 12H250z" fill="none" stroke="#FFF3DA" stroke-width="2"/>';
})();
const scene=(a,b,turnA=0,turnB=0)=>`<svg viewBox="0 0 400 300" preserveAspectRatio="xMidYMax slice" role="img" aria-label="الجد وحفيده يصليان">${ROOM}${figure(a,{...JADD,turn:turnA})}${figure(b,{...NASSER,turn:turnB})}</svg>`;
const mini=k=>{return `<svg viewBox="${{stand:'-108 -218',bow:'-126 -178',sujud:'-116 -160',sit:'-116 -172'}[k]} 224 224" aria-hidden="true">${figure(POSE[k],{...JADD,x:0,y:0})}</svg>`;};
