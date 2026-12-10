"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Field, TextInput } from "@/components/store/ui";
import { authClient } from "@/lib/auth-client";

export function SignInForm() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  return (
    <form
      className="mt-8 flex w-full flex-col gap-4 text-left"
      onSubmit={async (e) => {
        e.preventDefault();
        setError(null);
        setBusy(true);
        const f = new FormData(e.currentTarget);
        const { error: err } = await authClient.signIn.email({
          email: String(f.get("email")),
          password: String(f.get("password")),
        });
        if (err) {
          setError(
            err.status === 429
              ? "Too many tries. Wait a minute and try again."
              : "That email and password do not match.",
          );
          setBusy(false);
          return;
        }
        router.push("/store");
        router.refresh();
      }}
    >
      <Field label="Email">
        <TextInput name="email" type="email" autoComplete="username" required />
      </Field>
      <Field label="Password">
        <TextInput name="password" type="password" autoComplete="current-password" required />
      </Field>
      {error && (
        <p role="alert" className="text-[0.9375rem] text-rose">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={busy}
        className="gold press inline-flex min-h-14 w-full items-center justify-center rounded-chip px-6 text-[1.0625rem] font-semibold hover:bg-gold-press disabled:opacity-60"
      >
        {busy ? "Signing in…" : "Sign in"}
      </button>
    </form>
  );
}
