// ترسل ما في طابور التنبيهات إلى الأجهزة (Web Push للمتصفح، وFirebase لتطبيق أندرويد). لا تقبل أي مدخل: من يناديها لا يفعل إلا إفراغ الطابور.
const URL_ = Deno.env.get('SUPABASE_URL')!, KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const SITE = 'https://teacher-plan.github.io/Family-tracker-/';
type Bytes = Uint8Array<ArrayBuffer>;
const enc = { encode: (s: string) => new TextEncoder().encode(s) as Bytes };
const b64 = (b: ArrayBuffer | Bytes) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const un64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const join = (...a: Bytes[]) => { const r = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a) { r.set(x, i); i += x.length; } return r; };

async function rpc(fn: string, args: unknown = {}) {
  const r = await fetch(`${URL_}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: KEY, authorization: `Bearer ${KEY}`, 'content-type': 'application/json' }, body: JSON.stringify(args) });
  if (!r.ok) throw new Error(`${fn} ${r.status}`);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}

async function hkdf(salt: Bytes, ikm: Bytes, info: Bytes, len: number) {
  const k = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, k, len * 8));
}

// تشفير الرسالة لجهاز واحد (RFC 8291)
async function seal(text: string, p256dh: string, auth: string) {
  const P = { name: 'ECDH', namedCurve: 'P-256' }, ua = un64(p256dh);
  const me = await crypto.subtle.generateKey(P, true, ['deriveBits']) as CryptoKeyPair;
  const mine = new Uint8Array(await crypto.subtle.exportKey('raw', me.publicKey));
  const secret = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: await crypto.subtle.importKey('raw', ua, P, false, []) }, me.privateKey, 256));
  const ikm = await hkdf(un64(auth), secret, join(enc.encode('WebPush: info\0'), ua, mine), 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await crypto.subtle.importKey('raw', await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16), 'AES-GCM', false, ['encrypt']);
  const iv = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12);
  const data = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, cek, join(enc.encode(text), new Uint8Array([2]))));
  return join(salt, new Uint8Array([0, 0, 16, 0, mine.length]), mine, data);
}

async function vapid(origin: string, pub: string, priv: JsonWebKey) {
  const k = await crypto.subtle.importKey('jwk', priv, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const part = (o: unknown) => b64(enc.encode(JSON.stringify(o)));
  const head = part({ typ: 'JWT', alg: 'ES256' }) + '.' + part({ aud: origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: SITE });
  return `vapid t=${head}.${b64(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, k, enc.encode(head)))}, k=${pub}`;
}

// ===== تطبيق أندرويد: عبر Firebase =====
// FCM_SERVICE_ACCOUNT: محتوى ملف JSON لحساب الخدمة، يُحفظ في أسرار الدوال في Supabase وحدها
let pass: { token: string; until: number } | null = null;
async function google(sa: { client_email: string; private_key: string; token_uri: string }) {
  if (pass && pass.until > Date.now()) return pass.token;
  const der = Uint8Array.from(atob(sa.private_key.replace(/-----[^-]+-----|\s/g, '')), (c) => c.charCodeAt(0));
  const k = await crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const now = Math.floor(Date.now() / 1000), part = (o: unknown) => b64(enc.encode(JSON.stringify(o)));
  const head = part({ alg: 'RS256', typ: 'JWT' }) + '.' + part({ iss: sa.client_email, scope: 'https://www.googleapis.com/auth/firebase.messaging', aud: sa.token_uri, iat: now, exp: now + 3600 });
  const assertion = head + '.' + b64(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', k, enc.encode(head)));
  const r = await fetch(sa.token_uri, { method: 'POST', signal: AbortSignal.timeout(10000), body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }) });
  if (!r.ok) throw new Error('google ' + r.status);
  const t = await r.json();
  pass = { token: t.access_token, until: Date.now() + (t.expires_in - 300) * 1000 };
  return pass.token;
}
type Job = { endpoint: string; p256dh: string; auth: string; title: string; body: string; tag: string };
async function sendAndroid(j: Job) {
  const raw = Deno.env.get('FCM_SERVICE_ACCOUNT');
  if (!raw) throw new Error('FCM_SERVICE_ACCOUNT missing');
  const sa = JSON.parse(raw);
  return fetch(`https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`, {
    method: 'POST', signal: AbortSignal.timeout(10000), headers: { authorization: 'Bearer ' + await google(sa), 'content-type': 'application/json' },
    body: JSON.stringify({ message: { token: j.endpoint.slice(4), notification: { title: j.title, body: j.body }, android: { ttl: '14400s', priority: 'HIGH', notification: { tag: j.tag, channel_id: 'batal' } } } }),
  });
}
const sendWeb = async (j: Job, pub: string, priv: JsonWebKey) => fetch(j.endpoint, {
  method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(10000),
  headers: { authorization: await vapid(new URL(j.endpoint).origin, pub, priv), 'content-encoding': 'aes128gcm', 'content-type': 'application/octet-stream', ttl: '14400', urgency: 'normal' },
  body: await seal(JSON.stringify({ title: j.title, body: j.body, tag: j.tag }), j.p256dh, j.auth),
});

Deno.serve(async () => {
  try {
    const q = await rpc('push_take');
    if (!q.pub) {
      const k = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign']) as CryptoKeyPair;
      const { kty, crv, x, y, d } = await crypto.subtle.exportKey('jwk', k.privateKey);
      await rpc('push_setup', { p_pub: b64(await crypto.subtle.exportKey('raw', k.publicKey)), p_priv: { kty, crv, x, y, d } });
      return new Response('ready');
    }
    const gone: string[] = [], bad: string[] = [];
    await Promise.all(q.jobs.map(async (j: Job) => {
      const app = j.endpoint.startsWith('fcm:');
      try {
        const r = app ? await sendAndroid(j) : await sendWeb(j, q.pub, q.priv);
        await r.body?.cancel();
        if (r.status === 404 || r.status === 410) gone.push(j.endpoint);
        else if (!r.ok) bad.push((app ? 'android' : new URL(j.endpoint).host) + ' ' + r.status);
      } catch (e) { bad.push(app ? String(e) : (e as Error).name); }
    }));
    if (gone.length) await rpc('push_gone', { p_endpoints: gone });
    if (bad.length) console.error('push failed', bad.join(', '));
    return new Response('ok');
  } catch (e) {
    console.error(String(e));
    return new Response('error', { status: 500 });
  }
});
