// Authenticated presence is best-effort and must never block payroll requests.
const APP_ID = "00000000-0000-4000-8000-000000000008";
const ENDPOINT = "https://hasani-workspace-api.onrender.com/api/authenticated-presence";

export function createWorkspacePresenceReporter({
  getKey = () => process.env.WORKSPACE_PRESENCE_KEY,
  fetchImpl = globalThis.fetch,
  now = Date.now,
  cooldownMs = 25000,
  retryMs = 5000,
  maxEntries = 10000,
} = {}) {
  const entries = new Map();

  return async function report(user, auth) {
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
            body: JSON.stringify({ app_id: APP_ID, user_id: userId }),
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
