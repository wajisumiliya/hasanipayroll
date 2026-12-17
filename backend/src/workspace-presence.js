// Hasani workspace owner approved authenticated account labels, display names and coarse device categories
// for hasani-workspace-api.onrender.com, Super Admin only, 24-hour detail retention.
// Authenticated presence is best-effort and must never block payroll requests.
const APP_ID = "00000000-0000-4000-8000-000000000008";
const ENDPOINT = "https://hasani-workspace-api.onrender.com/api/authenticated-presence";

function presenceDevice(ua) {
  if (typeof ua !== "string") return undefined;
  if (/Android/i.test(ua)) return "Android";
  if (/iPhone|iPod/i.test(ua)) return "iPhone";
  if (/iPad/i.test(ua)) return "iPad";
  if (/Windows/i.test(ua)) return "Windows";
  if (/Macintosh|Mac OS X/i.test(ua)) return "macOS";
  if (/Linux/i.test(ua)) return "Linux";
  if (/Dart\//i.test(ua)) return "Native app (OS unknown)";
  return undefined;
}

export function createWorkspacePresenceReporter({
  getKey = () => process.env.WORKSPACE_PRESENCE_KEY,
  fetchImpl = globalThis.fetch,
  now = Date.now,
  cooldownMs = 25000,
  retryMs = 5000,
  maxEntries = 10000,
} = {}) {
  const entries = new Map();

  return async function report(user, auth, metadata = {}) {
    try {
      const key = getKey();
      const userId = String(user?.username ?? user?.id ?? auth?.sub ?? "").trim().toLowerCase();
      if (typeof key !== "string" || key.length < 32 || !userId || userId.length > 256) return false;

      const time = now();
      const previous = entries.get(userId);
      if (previous?.pending) return previous.pending;
      if (previous && time - previous.finishedAt < (previous.ok ? cooldownMs : retryMs)) {
        return previous.ok;
      }

      // Limit retained account state so presence cannot grow indefinitely.
      if (entries.size >= maxEntries && !previous) {
        for (const [id, entry] of entries) {
          if (!entry.pending && time - entry.finishedAt >= 90000) entries.delete(id);
        }
        if (entries.size >= maxEntries) return false;
      }

      const entry = { pending: null, finishedAt: 0, ok: false };
      const pending = Promise.resolve().then(async () => {
        try {
          const result = await fetchImpl(ENDPOINT, {
            method: "POST",
            headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
            body: JSON.stringify({
              app_id: APP_ID, user_id: userId,
              account_label: typeof user?.username === "string" ? user.username.trim() : undefined,
              display_name: metadata.displayName || user?.displayName || user?.display_name || undefined,
              device_type: presenceDevice(metadata.userAgent),
            }),
            redirect: "error",
            signal: AbortSignal.timeout(7000),
          });
          entry.ok = result.ok === true;
        } catch {
          entry.ok = false;
        } finally {
          entry.finishedAt = now();
          entry.pending = null;
        }
        return entry.ok;
      });
      entry.pending = pending;
      entries.set(userId, entry);
      return pending;
    } catch {
      return false;
    }
  };
}
