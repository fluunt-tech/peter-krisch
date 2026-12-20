const section = document.querySelector('.profile-request');
const endpoint = import.meta.env.VITE_INTERIM_PROFILE_ENDPOINT;
const siteKey = import.meta.env.VITE_INTERIM_PROFILE_TURNSTILE_SITE_KEY;

if (section && endpoint && siteKey) {
  const language = document.documentElement.lang === 'de' ? 'de' : 'en';
  const messages = language === 'de' ? {
    sending: 'Spam-Prüfung und Versand laufen …',
    sent: 'Die E-Mail mit dem Interim-Profil wurde zum Versand angenommen.',
    limited: 'Bitte versuchen Sie es später erneut.',
    failed: 'Der Versand hat gerade nicht funktioniert. Bitte versuchen Sie es erneut.',
  } : {
    sending: 'Checking for spam and sending the profile …',
    sent: 'The email with the interim profile has been queued for delivery.',
    limited: 'Please try again later.',
    failed: 'The profile could not be sent. Please try again.',
  };
  const form = section.querySelector('form');
  const button = form.querySelector('button');
  const status = form.querySelector('[role="status"]');
  const challenge = form.querySelector('[data-profile-challenge]');
  let scriptLoad;

  function loadTurnstile() {
    scriptLoad ??= new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      script.async = true;
      const timer = setTimeout(() => script.onerror(), 15000);
      script.onload = () => {
        clearTimeout(timer);
        resolve(window.turnstile);
      };
      script.onerror = () => {
        clearTimeout(timer);
        script.remove();
        scriptLoad = undefined;
        reject(new Error('Verification unavailable'));
      };
      document.head.append(script);
    });
    return scriptLoad;
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (button.disabled) return;
    button.disabled = true;
    status.textContent = messages.sending;
    const { name, email } = Object.fromEntries(new FormData(form));
    let widget;
    try {
      const turnstile = await loadTurnstile();
      const token = await new Promise((resolve, reject) => {
        const timer = setTimeout(reject, 120000);
        function fail() {
          clearTimeout(timer);
          reject(new Error('Verification failed'));
        }
        try {
          widget = turnstile.render(challenge, {
            sitekey: siteKey,
            action: 'interim-profile',
            language,
            appearance: 'interaction-only',
            size: 'flexible',
            callback: (verifiedToken) => {
              clearTimeout(timer);
              resolve(verifiedToken);
            },
            'error-callback': fail,
            'expired-callback': fail,
            'timeout-callback': fail,
          });
        } catch {
          fail();
        }
      });
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, language, token }),
        signal: AbortSignal.timeout(30000),
      });
      if (response.status === 202) {
        form.reset();
        status.textContent = messages.sent;
      } else {
        status.textContent = response.status === 429 ? messages.limited : messages.failed;
      }
    } catch {
      status.textContent = messages.failed;
    } finally {
      if (widget !== undefined) window.turnstile.remove(widget);
      button.disabled = false;
    }
  });
  section.hidden = false;
}
