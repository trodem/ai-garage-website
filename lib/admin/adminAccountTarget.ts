/** Production project this owner script is allowed to touch. Not printed in the confirmation prompt. */
export const PRODUCTION_PROJECT_REF = "inkbjwavlxiiptvhnelc";

const LOCAL_HOSTS = new Set(["127.0.0.1", "localhost"]);

/**
 * Local http(s) on any port, or exactly `https://<production ref>.supabase.co` with no explicit port.
 * Anything else is refused before a password is requested.
 */
export function assertAdminAccountTarget(url: string): "local" | "production" {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error("refusing this admin target");
  }

  if (LOCAL_HOSTS.has(parsed.hostname)) {
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      throw new Error("refusing this admin target");
    }
    return "local";
  }

  const production = parsed.protocol === "https:"
    && parsed.hostname === `${PRODUCTION_PROJECT_REF}.supabase.co`
    && parsed.port === ""
    && (parsed.pathname === "/" || parsed.pathname === "")
    && parsed.search === ""
    && parsed.hash === ""
    && parsed.username === ""
    && parsed.password === "";

  if (!production) {
    throw new Error("refusing this admin target");
  }
  return "production";
}
