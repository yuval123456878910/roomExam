import crypto from 'node:crypto';

const COOKIE = 'rsb_session';
const HOURS = 12;

// Sessions are signed cookies, so a restart or a second instance does not sign staff out,
// and changing APP_PASSWORD invalidates every session.
export function createAuth(password, { secure }) {
  const ready = Boolean(password);
  const key = ready ? crypto.scryptSync(password, 'room-set-builder/session/v1', 32) : crypto.randomBytes(32);
  const digest = (text) => crypto.createHmac('sha256', key).update(text).digest();
  const expected = digest(`password:${password}`);
  const sign = (body) => digest(`session:${body}`).toString('base64url');
  const cookie = { httpOnly: true, sameSite: 'strict', secure, path: '/' };

  function signedIn(req) {
    if (!ready) return false;
    const found = (req.headers.cookie || '').split(';').map((c) => c.trim()).find((c) => c.startsWith(`${COOKIE}=`));
    if (!found) return false;
    const [expires, nonce, mac] = found.slice(COOKIE.length + 1).split('.');
    if (!expires || !nonce || !mac || !/^\d+$/.test(expires) || Number(expires) < Date.now()) return false;
    const good = Buffer.from(sign(`${expires}.${nonce}`));
    const given = Buffer.from(mac);
    return good.length === given.length && crypto.timingSafeEqual(good, given);
  }

  return {
    ready,
    signedIn,
    check: (given) => ready && typeof given === 'string' && given.length <= 200 && crypto.timingSafeEqual(digest(`password:${given}`), expected),
    signIn(res) {
      const body = `${Date.now() + HOURS * 3600_000}.${crypto.randomBytes(12).toString('base64url')}`;
      res.cookie(COOKIE, `${body}.${sign(body)}`, { ...cookie, maxAge: HOURS * 3600_000 });
    },
    signOut: (res) => res.clearCookie(COOKIE, cookie),
    guard(req, res, next) {
      if (!ready) return res.status(503).json({ error: 'password_not_set' });
      if (!signedIn(req)) return res.status(401).json({ error: 'signed_out' });
      next();
    },
  };
}
