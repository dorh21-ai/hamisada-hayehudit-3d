export const menuItems = [
  {id:'schnitzel', color:'#dc4c34'},
  {id:'salmon', color:'#535b32', file:'teriyaki-salmon.glb', width:843, center:[981.5,486]},
  {id:'soup', color:'#87382a', file:'bowl-dish.glb', width:840, center:[1007,486.5]}
];

// Slide selection is independent of the scroll position. #salmon and #soup
// also work as direct preview links without adding entries to Back history.
export function courseNav(hero, change, isPaused) {
  const nav=hero.querySelector('.courses');
  const buttons=Array.from(nav.querySelectorAll('button'));
  const titles=Array.from(hero.querySelectorAll('[data-title]'));
  const stage=hero.querySelector('.scene-stage');
  const theme=document.querySelector('meta[name=theme-color]');
  const status=hero.querySelector('#scene-status');
  const total=buttons.length;
  let current=-1, start=null;
  function select(i, direction, fromRoute=false) {
    if(i===current||!buttons[i])return;
    const previous=current;
    current=i;
    if(!fromRoute){
      history.replaceState(history.state,'','#'+menuItems[i].id);
    }
    const dir=direction??(i>previous?1:-1);
    const animate=previous!==-1&&!isPaused();
    const name=buttons[i].textContent.trim();
    hero.dataset.course=String(i);
    hero.style.transition=animate?'background-color .64s cubic-bezier(.4,0,.2,1)':'none';
    hero.style.backgroundColor=theme.content=menuItems[i].color;
    buttons.forEach((b,j)=>{
      if(i===j)b.setAttribute('aria-current','true');
      else b.removeAttribute('aria-current');
    });
    titles.forEach((el,j)=>{
      el.getAnimations().forEach(a=>a.cancel());
      el.hidden=j!==current;
      if(j===current&&animate) el.animate([
        {opacity:0,translate:(dir*-11)+'% 0'},
        {opacity:1,translate:'0% 0'}
      ],{duration:570,easing:'cubic-bezier(.18,.72,.18,1)'});
    });
    stage.setAttribute('aria-label',name+' עם מרכיבים מרחפים');
    stage.querySelector('canvas').setAttribute('aria-label','תלת־ממד · '+name+' · גרירה על המנה לסיבוב, החלקה לצדה למעבר בין מנות');
    status.textContent=name+' · '+(i+1)+' מתוך '+total;
    change(i,previous,dir,animate);
  }
  function move(step,focus=false) {
    const i=(current+step+total)%total;
    if(focus)buttons[i].focus({preventScroll:true});
    select(i,step);
  }
  buttons.forEach((button,index)=>{
    button.addEventListener('click',()=>select(index));
    button.addEventListener('keydown',event=>{
      if(!['Home','End'].includes(event.key))return;
      event.preventDefault();
      const i=event.key==='Home'?0:total-1;
      buttons[i].focus({preventScroll:true});
      select(i);
    });
  });
  document.addEventListener('keydown',event=>{
    if(event.defaultPrevented||event.altKey||event.metaKey||event.ctrlKey||
       event.target.closest('input, textarea, select, [contenteditable], .header')||
       hero.getBoundingClientRect().bottom<innerHeight*.3)return;
    if(event.key==='ArrowLeft'||event.key==='ArrowRight'){
      event.preventDefault();
      if(!event.repeat)move(event.key==='ArrowLeft'?1:-1,nav.contains(event.target));
    }
  });
  stage.addEventListener('pointerdown',e=>{
    if(!e.isPrimary||e.button!==0)return;
    // On desktop a drag on the plate itself controls its viewing angle.
    // A drag in the surrounding space changes slides.
    if(e.pointerType==='mouse'){
      if(e.target.hasPointerCapture(e.pointerId))return;
      stage.setPointerCapture(e.pointerId);
    }
    start={x:e.clientX,y:e.clientY,id:e.pointerId};
  });
  stage.addEventListener('pointercancel',()=>{start=null});
  stage.addEventListener('pointerup',e=>{
    if(!start||start.id!==e.pointerId)return;
    const dx=e.clientX-start.x,dy=e.clientY-start.y;
    start=null;
    // In RTL the next slide enters from the left.
    if(Math.abs(dx)>Math.max(40,Math.abs(dy)*1.35))move(Math.sign(dx));
  });
  function route(){
    const target=menuItems.findIndex(item=>location.hash==='#'+item.id);
    if(target!==-1||current===-1||location.hash==='#top')select(Math.max(target,0),undefined,true);
  }
  window.addEventListener('hashchange',route);
  nav.hidden=false;
  route();
}
