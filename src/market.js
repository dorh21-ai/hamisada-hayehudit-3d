export function initMarket() {
  const plate = document.querySelector('.liver-plate');
  // Allow a direct link to the second design while preserving the original
  // Shabbat artwork for visitors without a dish selection.
  if (new URLSearchParams(location.search).get('dish') === 'puree') {
    plate.src = plate.dataset.pureeStill;
    plate.dataset.motion = plate.dataset.pureeMotion;
    plate.alt = 'מנה על פירה עם בצל מטוגן ודגל המסעדה';
  }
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
