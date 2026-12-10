import { env } from "@/server/env";

/** Runs once when the server starts, so a broken configuration stops the deploy instead of failing later. */
export function register() {
  env();
}
