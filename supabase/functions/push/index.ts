// ترسل ما في طابور التنبيهات إلى الأجهزة (Web Push). لا تقبل أي مدخل: من يناديها لا يفعل إلا إفراغ الطابور.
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
    // deno-lint-ignore no-explicit-any
    await Promise.all(q.jobs.map(async (j: any) => {
      try {
        const r = await fetch(j.endpoint, {
          method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(10000),
          headers: { authorization: await vapid(new URL(j.endpoint).origin, q.pub, q.priv), 'content-encoding': 'aes128gcm', 'content-type': 'application/octet-stream', ttl: '14400', urgency: 'normal' },
          body: await seal(JSON.stringify({ title: j.title, body: j.body, tag: j.tag }), j.p256dh, j.auth),
        });
        await r.body?.cancel();
        if (r.status === 404 || r.status === 410) gone.push(j.endpoint);
        else if (!r.ok) bad.push(new URL(j.endpoint).host + ' ' + r.status);
      } catch (e) { bad.push((e as Error).name); }
    }));
    if (gone.length) await rpc('push_gone', { p_endpoints: gone });
    if (bad.length) console.error('push failed', bad.join(', '));
    return new Response('ok');
  } catch (e) {
    console.error(String(e));
    return new Response('error', { status: 500 });
  }
});
