document.querySelectorAll('.fluunt-network details').forEach((menu) => {
  menu.addEventListener('pointerenter', (event) => {
    if (event.pointerType === 'mouse') menu.open = true;
  });
  menu.addEventListener('pointerleave', (event) => {
    if (event.pointerType === 'mouse' && !menu.contains(document.activeElement)) menu.open = false;
  });
  menu.addEventListener('focusout', (event) => {
    if (!menu.contains(event.relatedTarget) && !menu.matches(':hover')) menu.open = false;
  });
  menu.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && menu.open) {
      menu.querySelector('summary').focus();
      menu.open = false;
    }
  });
});

const copyrightYear = new Date().getFullYear();
document.querySelectorAll('[data-copyright-year]').forEach((year) => {
  year.textContent = ` ${copyrightYear}`;
});
