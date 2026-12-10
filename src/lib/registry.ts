import "./zod-config";
import { z } from "zod";
import type { KeyRecord } from "./basket";

const registrySchema = z.object({
  keys: z.array(
    z.object({
      store: z.string(),
      kid: z.string(),
      name: z.string(),
      jwk: z.record(z.string(), z.unknown()),
      revoked: z.boolean().default(false),
    }),
  ),
});

export type RegistryKey = KeyRecord & { name: string };

const CACHE_KEY = "sooner:keys";

function parseRegistry(json: unknown): RegistryKey[] {
  const parsed = registrySchema.safeParse(json);
  return parsed.success ? (parsed.data.keys as RegistryKey[]) : [];
}

/** Latest published keys, falling back to the last copy on this device when offline. */
export async function loadRegistry(): Promise<RegistryKey[]> {
  try {
    const res = await fetch("/.well-known/sooner-keys.json", { cache: "no-cache" });
    if (!res.ok) throw new Error(String(res.status));
    const json: unknown = await res.json();
    const keys = parseRegistry(json);
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify(json));
    } catch {
      // Cache is a nice-to-have.
    }
    return keys;
  } catch {
    try {
      return parseRegistry(JSON.parse(localStorage.getItem(CACHE_KEY) ?? "null"));
    } catch {
      return [];
    }
  }
}
