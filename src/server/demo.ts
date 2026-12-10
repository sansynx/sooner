"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getAuth } from "./auth";
import { type DemoRole, demoCredentials } from "./demo-config";

/** One-click sign-in for the seeded demo store. Credentials stay on the server; the browser only gets the session cookie. */
export async function demoSignIn(formData: FormData) {
  const role = formData.get("role") === "staff" ? ("staff" as DemoRole) : ("owner" as DemoRole);
  const creds = demoCredentials(role);
  if (!creds) redirect("/store/sign-in");
  try {
    await getAuth().api.signInEmail({ body: creds, headers: await headers() });
  } catch {
    redirect("/store/sign-in?reason=demo");
  }
  redirect("/store");
}
