// Browser-bound one-use grant; never store credentials or access tokens here.
(() => {
  const origin = 'https://hasanihub.onrender.com';
  const iam = 'https://hasani-workspace-api.onrender.com/iam/sso/payroll';
  const key = 'hasani.payroll.sso.pending';
  const hex = v => typeof v === 'string' && /^[a-f0-9]{64}$/.test(v);
  const encode = bytes => Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
  const random = () => encode(crypto.getRandomValues(new Uint8Array(32)));
  window.takePayrollSsoGrant = async () => {
    if (location.origin !== origin || location.pathname !== '/') return null;
    const mode = new URLSearchParams(location.search).get('iam_sso');
    if (!['start', 'callback'].includes(mode)) return null;
    const hash = location.hash;
    history.replaceState(null, '', '/');
    try {
      if (mode === 'start') {
        const state = random(), verifier = random();
        const challenge = encode(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
        sessionStorage.setItem(key, JSON.stringify({ state, verifier, expires: Date.now() + 180000 }));
        location.replace(iam + '?' + new URLSearchParams({ state, challenge }));
        return null;
      }
      const stored = sessionStorage.getItem(key);
      sessionStorage.removeItem(key);
      const pending = JSON.parse(stored || 'null');
      const values = new URLSearchParams(hash.slice(1));
      const code = values.get('code'), state = values.get('state');
      if (!pending || !hex(code) || !hex(state) || !hex(pending.verifier) || pending.state !== state || pending.expires <= Date.now()) return null;
      return JSON.stringify({ code, verifier: pending.verifier });
    } catch (_) { return null; }
  };
})();
