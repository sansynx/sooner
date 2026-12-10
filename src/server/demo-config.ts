/** Which one-click demo roles are configured (names of env vars only; values never leave the server). */
const PAIRS = {
  owner: ["DEMO_LOGIN_EMAIL", "DEMO_LOGIN_PASSWORD"],
  staff: ["DEMO_STAFF_EMAIL", "DEMO_STAFF_PASSWORD"],
} as const;

export type DemoRole = keyof typeof PAIRS;

/** The one-click demo is off unless DEMO_ENABLED=1, so a real deployment never exposes it by accident. */
export function demoCredentials(role: DemoRole): { email: string; password: string } | null {
  if (process.env.DEMO_ENABLED !== "1") return null;
  const [e, p] = PAIRS[role];
  const email = process.env[e];
  const password = process.env[p];
  return email && password ? { email, password } : null;
}

export const demoAvailable = (): Record<DemoRole, boolean> => ({
  owner: demoCredentials("owner") !== null,
  staff: demoCredentials("staff") !== null,
});
