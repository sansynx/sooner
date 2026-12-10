"use client";

import { Copy, UserPlus } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Card, Field, inputClass, TextInput } from "@/components/store/ui";
import { GlassButton } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { authClient } from "@/lib/auth-client";
import {
  addMemberAction,
  listTeamAction,
  type Member,
  removeMemberAction,
  setMemberRoleAction,
} from "@/server/team";

const ROLE_HELP: Record<Member["role"], string> = {
  owner: "Everything, including people and settings",
  manager: "Approves markdowns, overrides dates, sets prices",
  staff: "Receives stock, runs the till, records waste",
};

/** People in this store. Managers and owners see it; only an owner changes it. */
export function TeamCard({ role }: { role: Member["role"] }) {
  const notify = useToast();
  const [members, setMembers] = useState<Member[] | null>(null);
  const [made, setMade] = useState<{ email: string; password: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const owner = role === "owner";

  const load = useCallback(async () => {
    const r = await listTeamAction();
    if (r.ok) setMembers(r.members);
  }, []);
  useEffect(() => {
    if (role !== "staff") void load();
  }, [role, load]);

  if (role === "staff") return null;
  return (
    <Card title="Team">
      <ul className="[&>li:not(:first-child)]:border-t [&>li:not(:first-child)]:border-line">
        {(members ?? []).map((m) => (
          <li key={m.userId} className="flex flex-wrap items-center gap-3 py-3">
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">{m.name}</span>
              <span className="block text-[0.8125rem] break-all text-ink-2">{m.email}</span>
            </span>
            {owner && m.role !== "owner" ? (
              <>
                <select
                  aria-label={`Role for ${m.name}`}
                  className={`${inputClass} w-auto!`}
                  value={m.role}
                  onChange={async (e) => {
                    const r = await setMemberRoleAction(m.userId, e.target.value);
                    notify(r.ok ? "Role updated." : r.message);
                    void load();
                  }}
                >
                  <option value="manager">Manager</option>
                  <option value="staff">Staff</option>
                </select>
                <GlassButton
                  size="sm"
                  onClick={async () => {
                    if (!window.confirm(`Remove ${m.name}? They lose access straight away.`))
                      return;
                    const r = await removeMemberAction(m.userId);
                    notify(r.ok ? "Removed." : r.message);
                    void load();
                  }}
                >
                  Remove
                </GlassButton>
              </>
            ) : (
              <span className="text-ink-2 capitalize">{m.role}</span>
            )}
          </li>
        ))}
      </ul>
      <p className="mt-3 text-[0.8125rem] text-ink-3">
        {Object.entries(ROLE_HELP)
          .map(([r, t]) => `${r.charAt(0).toUpperCase()}${r.slice(1)}: ${t}`)
          .join(". ")}
        .
      </p>
      {owner && (
        <form
          className="mt-5 grid gap-3 sm:grid-cols-2"
          onSubmit={async (e) => {
            e.preventDefault();
            const form = e.currentTarget;
            const f = new FormData(form);
            setBusy(true);
            const r = await addMemberAction({
              name: f.get("name"),
              email: f.get("email"),
              role: f.get("role"),
            });
            setBusy(false);
            if (!r.ok) return notify(r.message);
            setMade({ email: String(f.get("email")), password: r.password });
            form.reset();
            void load();
          }}
        >
          <Field label="Name">
            <TextInput name="name" required maxLength={80} autoComplete="off" />
          </Field>
          <Field label="Work email">
            <TextInput name="email" type="email" required maxLength={120} autoComplete="off" />
          </Field>
          <Field label="Role">
            <select name="role" className={inputClass} defaultValue="staff">
              <option value="staff">Staff</option>
              <option value="manager">Manager</option>
            </select>
          </Field>
          <div className="flex items-end">
            <GlassButton type="submit" variant="primary" icon={UserPlus} disabled={busy}>
              Add person
            </GlassButton>
          </div>
        </form>
      )}
      {made && (
        <div role="status" className="mt-4 rounded-field bg-s2 p-4">
          <p className="font-semibold">Share this one-time password with {made.email}</p>
          <p className="mt-1 text-[0.8125rem] text-ink-2">
            It is shown once and stored only as a hash. Ask them to change it after signing in.
          </p>
          <p className="mt-2 flex flex-wrap items-center gap-3">
            <code className="font-mono text-[1rem] break-all">{made.password}</code>
            <GlassButton
              size="sm"
              icon={Copy}
              onClick={async () => {
                await navigator.clipboard.writeText(made.password);
                notify("Copied.");
              }}
            >
              Copy
            </GlassButton>
            <GlassButton size="sm" onClick={() => setMade(null)}>
              Done
            </GlassButton>
          </p>
        </div>
      )}
    </Card>
  );
}

/** Any signed-in person can change their own password; other sessions are signed out. */
export function PasswordCard() {
  const notify = useToast();
  const [busy, setBusy] = useState(false);
  return (
    <Card title="Change my password">
      <form
        className="grid gap-3"
        onSubmit={async (e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const f = new FormData(form);
          setBusy(true);
          const { error } = await authClient.changePassword({
            currentPassword: String(f.get("current")),
            newPassword: String(f.get("next")),
            revokeOtherSessions: true,
          });
          setBusy(false);
          if (error) return notify("That did not work. Check your current password.");
          form.reset();
          notify("Password changed. Other devices were signed out.");
        }}
      >
        <Field label="Current password">
          <TextInput name="current" type="password" autoComplete="current-password" required />
        </Field>
        <Field label="New password" hint="At least 12 characters.">
          <TextInput
            name="next"
            type="password"
            autoComplete="new-password"
            minLength={12}
            required
          />
        </Field>
        <div>
          <GlassButton type="submit" disabled={busy}>
            Change password
          </GlassButton>
        </div>
      </form>
    </Card>
  );
}
