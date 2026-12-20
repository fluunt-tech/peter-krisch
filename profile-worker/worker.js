const attachmentName = 'Profil_Peter_Krisch.pdf';
const action = 'interim-profile';
const hour = 60 * 60 * 1000;
const limits = {
  network: { maximum: 8, period: hour },
  recipient: { maximum: 1, period: 24 * hour },
  total: { maximum: 80, period: 24 * hour },
};

async function readLimited(body, maximum) {
  const reader = body.getReader();
  const chunks = [];
  let length = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.length;
      if (length > maximum) {
        await reader.cancel();
        throw new RangeError('Body too large');
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
  return bytes;
}

async function allow(env, type, value) {
  const key = await crypto.subtle.importKey(
    'raw', new TextEncoder().encode(env.RATE_LIMIT_KEY), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'],
  );
  const signature = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(type + ':' + value));
  const digest = Array.from(new Uint8Array(signature), (byte) => byte.toString(16).padStart(2, '0')).join('');
  const response = await env.RATE_LIMITS.getByName(digest).fetch('https://quota.internal/' + type);
  if (response.status !== 204 && response.status !== 429) throw new Error('Rate limiter unavailable');
  return response.status === 204;
}

export class RateLimit {
  constructor(ctx) {
    this.storage = ctx.storage;
  }

  async fetch(request) {
    const type = new URL(request.url).pathname.slice(1);
    const { period, maximum } = limits[type];
    const now = Date.now();
    const permitted = await this.storage.transaction(async (transaction) => {
      const entries = (await transaction.get('entries') ?? []).filter((time) => now - time < period);
      if (entries.length >= maximum) return false;
      entries.push(now);
      await transaction.put('entries', entries);
      await transaction.setAlarm(now + period);
      return true;
    });
    return new Response(null, { status: permitted ? 204 : 429 });
  }

  async alarm() {
    await this.storage.deleteAll();
  }
}

async function verify(token, ip, env) {
  const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST',
    body: new URLSearchParams({ secret: env.TURNSTILE_SECRET_KEY, response: token, remoteip: ip }),
    signal: AbortSignal.timeout(6000),
  });
  if (!response.ok) throw new Error('Verification unavailable');
  const result = await response.json();
  return result.success && result.action === action && result.hostname === new URL(env.SITE_ORIGIN).hostname;
}

async function lookupAttachment(env) {
  const { PROFILE_GITHUB_REPO: repository, PROFILE_GITHUB_TOKEN: token } = env;
  if (!repository || !/^[\w.-]+\/[\w.-]+$/.test(repository)) throw new Error('Invalid profile repository');
  const response = await fetch(`https://api.github.com/repos/${repository}/contents/${attachmentName}`, {
    headers: {
      Authorization: 'Bearer ' + token,
      Accept: 'application/vnd.github.raw+json',
      'User-Agent': 'FLUUNT-Interim-Profile',
    },
    cache: 'no-store',
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok || !response.body) throw new Error('Profile unavailable');
  const bytes = await readLimited(response.body, 5 * 1024 * 1024);
  if (new TextDecoder().decode(bytes.subarray(0, 5)) !== '%PDF-') throw new Error('Invalid profile');
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += 16384) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 16384));
  }
  return btoa(binary);
}

async function sendProfile(fields, env) {
  const { name, email, language } = fields;
  const content = await lookupAttachment(env);
  const english = language === 'en';
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + env.RESEND_API_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: env.PROFILE_FROM,
      to: [email],
      subject: english ? 'Peter Krisch’s current interim profile' : 'Aktuelles Interim-Profil von Peter Krisch',
      text: english
        ? `Hello ${name},\n\nAttached is the interim profile you requested on the FLUUNT Interim website.\n\nBest regards,\nPeter Krisch\nFLUUNT Interim`
        : `Guten Tag ${name},\n\nim Anhang finden Sie das Interim-Profil, das Sie auf der Website von FLUUNT Interim angefragt haben.\n\nViele Grüße\nPeter Krisch\nFLUUNT Interim`,
      attachments: [{ filename: attachmentName, content }],
    }),
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error('Mail service unavailable');
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin');
    if (origin !== env.SITE_ORIGIN) return new Response(null, { status: 403 });
    const headers = {
      'Access-Control-Allow-Origin': origin,
      'Cache-Control': 'no-store',
      Vary: 'Origin',
    };
    const respond = (status) => new Response(null, { status, headers });

    if (new URL(request.url).pathname !== '/profile') return respond(404);
    if (request.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: { ...headers, 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Allow-Headers': 'Content-Type' },
      });
    }
    if (request.method !== 'POST') return respond(405);
    if (request.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
      return respond(415);
    }
    const ip = request.headers.get('CF-Connecting-IP');
    if (!ip || !request.body) return respond(400);

    let fields;
    try {
      fields = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(await readLimited(request.body, 8192)));
    } catch (error) {
      return respond(error instanceof RangeError ? 413 : 400);
    }
    const { name, email, language, token } = fields ?? {};
    if (typeof name !== 'string' || !name.trim() || name.length > 100 || !/^[\p{L}\p{M} .,'’ʻʼ-]+$/u.test(name)
      || typeof email !== 'string' || email.length > 254 || !/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/i.test(email)
      || !['de', 'en'].includes(language)
      || typeof token !== 'string' || !token || token.length > 2048) return respond(400);

    try {
      if (!await verify(token, ip, env)) return respond(403);
      if (!await allow(env, 'network', ip) || !await allow(env, 'recipient', email.toLowerCase())
        || !await allow(env, 'total', 'site')) {
        return respond(429);
      }
      await sendProfile({ name: name.trim(), email, language }, env);
      return respond(202);
    } catch {
      return respond(503);
    }
  },
};
