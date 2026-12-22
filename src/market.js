export function initMarket() {
  const plate = document.querySelector('.liver-plate');
  const still = plate.getAttribute('src');
  let visible = false;
  function syncPlate() {
    const moving = visible && !document.hidden && !document.body.classList.contains('paused');
    const source = moving ? plate.dataset.motion : still;
    if (plate.getAttribute('src') !== source) plate.setAttribute('src', source);
  }
  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    syncPlate();
  }, {rootMargin:'160px'});
  observer.observe(plate);
  new MutationObserver(syncPlate).observe(document.body, {attributes:true, attributeFilter:['class']});
  document.addEventListener('visibilitychange',syncPlate);
}
