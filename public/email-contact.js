// Keep the recipient out of the initial HTML and assemble the mail link on demand.
for (const link of document.querySelectorAll('a[data-email-recipient]')) {
  const activate = () => {
    const recipient = atob(link.dataset.emailRecipient);
    const subject = link.dataset.emailSubject;
    link.href = subject ? `mailto:${recipient}?subject=${subject}` : `mailto:${recipient}`;
  };

  link.addEventListener('focus', activate, { once: true });
  link.addEventListener('pointerdown', activate, { once: true });
  link.addEventListener('click', activate, { once: true });
  link.href = '#';
  link.hidden = false;
  link.style.removeProperty('display');
}
