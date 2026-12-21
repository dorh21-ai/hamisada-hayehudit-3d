import {makeCholent, makeSoup} from './soups.js';
import {makeKugel} from './kugel.js';
import {makeChallah} from './challah.js';

// Letter outlines follow the very tall monoline lettering in the supplied logo.
const letters={
  'ח':[186,'M0 385V16Q0 0 16 0H170Q186 0 186 16V385H117V64H69V385Z'],
  'מ':[208,'M18 385V72Q18 58 0 52V0H68Q86 0 86 15V33L128 0H178Q208 0 208 30V318Q208 385 142 385H113V323H125Q139 323 139 313V63H87V385Z'],
  'י':[94,'M23 180V71Q23 57 0 54V0H78Q93 0 93 15V180Z'],
  'ן':[94,'M23 453V71Q23 57 0 54V0H78Q93 0 93 15V453Z'],
  'ר':[160,'M0 0H140Q160 0 160 21V385H90V63H0Z'],
  'ק':[188,'M0 0H170Q188 0 188 17V321Q188 385 125 385H93V323H105Q119 323 119 309V64H0ZM0 110H68V453H0Z'],
  'ו':[94,'M23 385V71Q23 57 0 54V0H78Q93 0 93 15V385Z'],
  'ע':[200,'M0 0H76L109 312Q131 302 131 268V69Q131 57 116 54V0H184Q200 0 200 16V277Q200 350 148 364L0 396V333L40 325Z'],
  'ף':[190,'M0 16Q0 0 16 0H174Q190 0 190 16V453H121V64H64V158H90V223H15Q0 223 0 207Z'],
  'ג':[155,'M29 0H125Q141 0 141 16V255L155 385H89L80 330H74Q62 380 0 385V313Q72 304 72 246V65H29Z'],
  'ל':[170,'M0 -68H69V0H154Q170 0 170 16V77L103 385H31L102 64H16Q0 64 0 48Z'],
  'ה':[187,'M0 0H170Q187 0 187 17V385H118V64H0ZM0 122H69V385H0Z'],
  '!':[81,'M0 13Q0 0 15 0H65Q81 0 81 13V90L68 283H13L0 90ZM5 316H76V385H5Z'],
  ' ':[70,'']
};
const titles=['','חמין!','מרק עוף','קוגל!','חלה!'];
function lettering(word){
  let x=0,paths='';
  for(const letter of [...word].reverse()){
    const [width,path]=letters[letter];
    paths+='<path transform="translate('+x+' 0)" d="'+path+'"/>';
    x+=width+32;
  }
  return '<svg viewBox="0 0 '+(x-32)+' 387" fill="currentColor" preserveAspectRatio="none">'+paths+'</svg>';
}
export const menuItems=[
  {color:'#dc4c34',tilt:.552},
  {color:'#87382a',tilt:.62,make:makeCholent,sizes:[.112,.18,.202],weight:[1.12,.64,.72],
   text:'חמין של שבת עם תפוחי אדמה שחומים, שעועית וביצה שספגה את כל הטעמים.'},
  {color:'#ac6019',tilt:.69,make:makeSoup,sizes:[.147,.133,.213],weight:[.96,1.16,1.29],
   text:'מרק עוף זהוב עם פרוסות גזר, עלי פטרוזיליה וחופן שקדי מרק.'},
  {color:'#535b32',tilt:.56,make:makeKugel,sizes:[.194,.097,.13],weight:[1.13,1.22,1.05],
   text:'קוגל ירושלמי עם אטריות מקורמלות, פלפל שחור וקצוות פריכים.'},
  {color:'#843447',tilt:.59,make:makeChallah,sizes:[.147,.263,.101],weight:[1.21,1.07,1.16],
   text:'חלה קלועה לשבת, עם קרום זהוב ושומשום. הכי כיף לבצוע בידיים.'}
];
const sat=t=>Math.max(0,Math.min(1,t)),ease=t=>t*t*(3-2*t);
const rgb=menuItems.map(({color:c})=>[1,3,5].map(i=>parseInt(c.slice(i,i+2),16)));
export function courseNav(hero,reduced,change){
  const journey=hero.parentElement, nav=hero.querySelector('.courses');
  const btns=[...nav.querySelectorAll('button')];
  const secondary=hero.querySelector('.other-title'),main=hero.querySelector('img.headline');
  const text=hero.querySelector('.dish-description'),base=hero.querySelector('.description');
  const theme=document.querySelector('meta[name=theme-color]');
  const cue=hero.querySelector('.scroll-cue');
  const titlesHTML=titles.map(title=>lettering(title));
  let last=-1,step=0,current=0,lastValue=-1;
  function seek(i){
    const y=journey.offsetTop+i*step;
    window.scrollTo({top:y,behavior:reduced.matches?'instant':'smooth'});
  }
  btns.forEach((button,i)=>{
    button.addEventListener('click',()=>seek(i));
    button.addEventListener('keydown',e=>{
      const k=e.key;
      if(k!=='ArrowLeft'&&k!=='ArrowRight')return;
      e.preventDefault();
      const j=(i+(k==='ArrowLeft'?1:4))%5;
      btns[j].focus({preventScroll:true});seek(j);
    });
  });
  cue.addEventListener('click',e=>{
    if(current<4){e.preventDefault();seek(current+1);}
  });
  nav.hidden=false;
  journey.classList.add('active');
  function size(){
    const old=step;
    const at=old?-journey.getBoundingClientRect().top/old:0;
    step=Math.round(Math.max(395,hero.offsetHeight*.82));
    if(old!==step)journey.style.setProperty('--travel',step*4+'px');
    if(old&&old!==step&&at>0&&at<=4)window.scrollTo({top:journey.offsetTop+step*at,behavior:'instant'});
    change();
  }
  function progress(){
    const t=Math.min(4,Math.max(0,-journey.getBoundingClientRect().top/step));
    const f=Math.floor(t);
    return f+ease(sat((t-f-.155)/.69));
  }
  function paint(value){
    if(lastValue===value)return;
    lastValue=value;
    const i=Math.round(value);
    const a=Math.floor(value),b=Math.min(4,a+1),k=value-a;
    const alpha=1-Math.abs(value-i)*1.96;
    if(i!==last){
      current=i;last=i;hero.dataset.course=String(i);
      theme.content=menuItems[i].color;
      btns.forEach((button,j)=>i===j?button.setAttribute('aria-current','true'):button.removeAttribute('aria-current'));
      cue.setAttribute('aria-label',i===4?'גלילה למידע נוסף':'למנה הבאה');
      secondary.innerHTML=i?titlesHTML[i]:'';
      text.textContent=menuItems[i].text||'';
      base.hidden=!!i;text.hidden=!i;
      main.hidden=!!i;
    }
    hero.style.backgroundColor='rgb('+rgb[a].map((c,i)=>Math.round(c+(rgb[b][i]-c)*k)).join(',')+')';
    (i?secondary:main).style.opacity=String(alpha);
    (i?text:base).style.opacity=String(alpha);
    hero.style.setProperty('--scroll-title',(i-value)*hero.offsetHeight*.31+'px');
  }
  window.addEventListener('resize',size,{passive:true});size();
  return {paint,progress};
}
