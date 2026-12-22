export function initStory() {
  const section = document.querySelector('.sabbath');
  const choices = section.querySelectorAll('.meal-choices button');
  const courses = [...section.querySelectorAll('.meal-item button')];
  const order = section.querySelector('.order-meal');
  const photo = section.querySelector('.sabbath-table');
  const salads = section.querySelector('#meal-salad');
  const fish = section.querySelector('#meal-fish');
  const easternFish = fish.textContent;
  const urls = {
    east: order.getAttribute('href'),
    ashkenaz: 'https://jewish-restaurant.co.il/product/סעודת-ליל-שבת-א-אידישע-מאמע/'
  };

  function updatePhoto() {
    const selected = section.querySelector('button[aria-expanded="true"]');
    photo.classList.toggle('show-challah', selected?.getAttribute('aria-controls') === 'meal-challah');
  }
  for (const button of choices) {
    button.addEventListener('click', () => {
      const kind = button.dataset.kind;
      if (section.dataset.meal === kind) return;
      section.dataset.meal = kind;
      for (const other of choices) other.setAttribute('aria-pressed', String(other === button));
      order.href = urls[kind];
      order.setAttribute('aria-label', 'הוסיפו סעודת ' + button.querySelector('img').alt + ' לסל באתר המסעדה');
      salads.querySelector('.ashkenaz-salad').hidden = kind === 'east';
      salads.querySelector('.reading-copy').hidden = kind !== 'east';
      salads.querySelector('img').hidden = kind !== 'east';
      fish.textContent = kind === 'east' ? easternFish : 'מנת דגים בסגנון אשכנזי, אחרי החלות והסלטים.';
      if (!section.querySelector('button[aria-expanded="true"]')) courses[1].click();
    });
  }
  for (const button of courses) {
    button.addEventListener('click', () => {
      const expand = button.getAttribute('aria-expanded') !== 'true';
      for (const item of courses) {
        const open = item === button && expand;
        item.setAttribute('aria-expanded', String(open));
        document.getElementById(item.getAttribute('aria-controls')).hidden = !open;
      }
      updatePhoto();
    });
  }
}
