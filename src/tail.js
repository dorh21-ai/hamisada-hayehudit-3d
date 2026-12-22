// When the footer enters the viewport, settle each carton onto the shelf.
export function initTail() {
  const row = document.querySelector('.parcel-row');
  if (!row || !('IntersectionObserver' in window)) return;
  const observer = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;
    observer.disconnect();
    if (document.body.classList.contains('paused')) return;
    [...row.children].forEach((box, i) => {
      const rotation = i % 2 ? '8deg' : '-9deg';
      box.animate([{translate:'0 -25%', rotate:rotation}, {translate:'0 0', rotate:'0deg'}],
        {duration:750, delay:Math.abs(i-5)*54, easing:'cubic-bezier(.18,.8,.32,1.12)', fill:'backwards'});
    });
  }, {threshold:.18});
  observer.observe(row);
}
