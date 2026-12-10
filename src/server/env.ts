import { z } from "zod";

const schema = z.object({
  // Database (optional: the shopper app and the on-device console need none)
  DB_PROVIDER: z.enum(["neon"]).default("neon"),
  DATABASE_URL: z.string().url().optional(),
  DATABASE_URL_UNPOOLED: z.string().url().optional(),
  /** Role that can touch only the auth schema (users, sessions). The runtime role cannot read it. */
  AUTH_DATABASE_URL: z.string().url().optional(),
  BETTER_AUTH_SECRET: z.string().min(32, "must be at least 32 characters").optional(),
  NEXT_PUBLIC_APP_URL: z.string().url().optional(),
  // Basket signing
  BASKET_SIGNING_PRIVATE_JWK: z.string().optional(),
  BASKET_KID: z.string().default("k2026a"),
  // Public site facts
  NEXT_PUBLIC_SITE_URL: z.string().url().optional(),
  NEXT_PUBLIC_CONTACT_EMAIL: z.string().default("hello@example.invalid"),
  NEXT_PUBLIC_LEGAL_ENTITY: z.string().default("the Sooner project maintainers"),
  // Optional email
  EMAIL_PROVIDER: z.enum(["resend", "ses"]).optional(),
  EMAIL_API_KEY: z.string().optional(),
  EMAIL_FROM: z.string().optional(),
  TURNSTILE_SECRET_KEY: z.string().optional(),
});

export type Env = z.infer<typeof schema>;

/** Variables that only make sense together. A half-configured database fails fast and says what is missing. */
const GROUPS: Record<string, string[]> = {
  database: ["DATABASE_URL", "AUTH_DATABASE_URL", "BETTER_AUTH_SECRET", "NEXT_PUBLIC_APP_URL"],
  email: ["EMAIL_PROVIDER", "EMAIL_API_KEY", "EMAIL_FROM"],
};

/** Reads the environment. Error messages name variables and never include values. */
export function env(source: Record<string, string | undefined> = process.env): Env {
  const parsed = schema.safeParse(source);
  if (!parsed.success) {
    const lines = parsed.error.issues.map((i) => `  ${i.path.join(".")}: ${i.message}`);
    throw new Error(`Invalid environment:\n${lines.join("\n")}`);
  }
  const data = parsed.data as Record<string, unknown>;
  for (const [group, names] of Object.entries(GROUPS)) {
    const set = names.filter((n) => data[n]);
    if (set.length > 0 && set.length < names.length) {
      const missing = names.filter((n) => !data[n]);
      throw new Error(`Incomplete ${group} configuration. Missing: ${missing.join(", ")}`);
    }
  }
  return parsed.data;
}
