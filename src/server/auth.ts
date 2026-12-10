import { betterAuth } from "better-auth";
import { nextCookies } from "better-auth/next-js";
import { Kysely, WithSchemaPlugin } from "kysely";
import { env } from "./env";
import { neonHttpDialect } from "./neon-kysely";

/**
 * Store staff sign in with email and password. There is no public sign-up: accounts are created by an
 * owner or by the seed script. Shoppers never sign in. Users, sessions and accounts live in the `auth`
 * schema and are reachable only through the AUTH_DATABASE_URL role.
 */
function create() {
  const e = env();
  if (!e.AUTH_DATABASE_URL || !e.BETTER_AUTH_SECRET || !e.NEXT_PUBLIC_APP_URL)
    throw new Error(
      "Sign-in is not configured: set AUTH_DATABASE_URL, BETTER_AUTH_SECRET and NEXT_PUBLIC_APP_URL.",
    );
  const db = new Kysely<Record<string, never>>({
    dialect: neonHttpDialect(e.AUTH_DATABASE_URL),
    plugins: [new WithSchemaPlugin("auth")],
  });
  return betterAuth({
    database: { db, type: "postgres" },
    secret: e.BETTER_AUTH_SECRET,
    baseURL: e.NEXT_PUBLIC_APP_URL,
    emailAndPassword: {
      enabled: true,
      disableSignUp: true,
      minPasswordLength: 12,
      autoSignIn: true,
    },
    session: { expiresIn: 60 * 60 * 12, updateAge: 60 * 60 },
    rateLimit: {
      enabled: true,
      window: 60,
      max: 60,
      // Sign-in attempts per IP per minute. Only the test app raises it, so many people can sign in at once.
      customRules: {
        "/sign-in/email": { window: 60, max: Number(process.env.AUTH_SIGNIN_RATE_MAX) || 20 },
      },
    },
    advanced: { useSecureCookies: e.NEXT_PUBLIC_APP_URL.startsWith("https://") },
    plugins: [nextCookies()],
  });
}

let instance: ReturnType<typeof create> | undefined;
export const getAuth = () => {
  instance ??= create();
  return instance;
};
