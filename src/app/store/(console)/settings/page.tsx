"use client";

import { Download } from "lucide-react";
import { useState } from "react";
import { useStore } from "@/components/store/provider";
import { PasswordCard, TeamCard } from "@/components/store/team";
import { Card, Field, inputClass, TextInput } from "@/components/store/ui";
import { GlassButton } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { usePrefs } from "@/hooks/use-prefs";
import { CATEGORIES, CATEGORY_IDS } from "@/lib/categories";
import { defaultRule } from "@/lib/markdown";
import { CURRENCIES, CURRENCY_IDS, type Currency } from "@/lib/money";
import type { CategoryId, Region } from "@/lib/types";
import { setRuleAction, updateStoreAction } from "@/server/actions";

export default function Settings() {
  const { state, commit, user } = useStore();
  const notify = useToast();
  const [prefs, update] = usePrefs();
  const s = state.store;
  const [name, setName] = useState(s.name);
  const setStore = async (patch: Partial<typeof s>) => {
    const r = await updateStoreAction(patch);
    commit(r.state);
    if (!r.ok) notify(r.message ?? "That did not go through.");
    else notify("Saved.");
  };
  const setRule = async (c: CategoryId, patch: Partial<ReturnType<typeof defaultRule>>) => {
    const r = await setRuleAction(c, { ...(state.rules[c] ?? defaultRule(c)), ...patch });
    commit(r.state);
    if (!r.ok) notify(r.message ?? "That did not go through.");
    else notify("Saved.");
  };
  const exportData = () => {
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(state, null, 2)], { type: "application/json" }),
    );
    Object.assign(document.createElement("a"), {
      href: url,
      download: "sooner-store.json",
    }).click();
    URL.revokeObjectURL(url);
    notify("Exported this store's data.");
  };
  return (
    <>
      <div className="grid gap-x-10 gap-y-8 lg:grid-cols-2 [&>*]:min-w-0">
        <Card title="Store">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Store name">
              <TextInput
                value={name}
                onChange={(e) => setName(e.target.value)}
                onBlur={() => name.trim() && name !== s.name && setStore({ name: name.trim() })}
              />
            </Field>
            <Field label="Currency">
              <select
                className={inputClass}
                value={s.currency}
                onChange={(e) => setStore({ currency: e.target.value as Currency })}
              >
                {CURRENCY_IDS.map((c) => (
                  <option key={c} value={c}>
                    {CURRENCIES[c].label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Date format">
              <select
                className={inputClass}
                value={s.region}
                onChange={(e) => setStore({ region: e.target.value as Region })}
              >
                <option value="in">India (day first)</option>
                <option value="uk">UK and others (day first)</option>
                <option value="us">US (month first)</option>
              </select>
            </Field>
            <Field
              label="Last sale time on the expiry date"
              hint="After this, stock on its expiry date stops selling."
            >
              <TextInput
                type="time"
                defaultValue={s.saleCutoff}
                onBlur={(e) =>
                  e.target.value &&
                  e.target.value !== s.saleCutoff &&
                  setStore({ saleCutoff: e.target.value })
                }
              />
            </Field>
            <Field label="Display density">
              <select
                className={inputClass}
                value={prefs.density}
                onChange={(e) => update({ density: e.target.value as "comfortable" | "compact" })}
              >
                <option value="comfortable">Comfortable</option>
                <option value="compact">Compact</option>
              </select>
            </Field>
          </div>
          <p className="mt-3 text-[0.875rem] text-ink-2">
            Sooner supports your store policy. It is not food-safety advice.
          </p>
        </Card>
        <div className="flex flex-col gap-8">
          <Card title="Receipt signing keys">
            <p className="text-ink-2">
              Signed with ES256. The public key is at{" "}
              <code className="font-mono text-ink">/.well-known/sooner-keys.json</code>.
            </p>
          </Card>
          <Card title="Your account">
            <p className="mb-4 text-ink-2">
              Signed in as {user.name} ({user.role}). Store data lives in the store database, not in
              this browser.
            </p>
            <GlassButton icon={Download} size="sm" onClick={exportData}>
              Export data
            </GlassButton>
          </Card>
          <PasswordCard />
        </div>
      </div>
      <div className="mt-10 [&>*]:min-w-0">
        <TeamCard role={user.role} />
      </div>
      <Card title="Markdown ladders and price floors" className="mt-10">
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="text-[0.8125rem] text-ink-2 [&>th]:py-2 [&>th]:pr-6 [&>th]:font-medium">
                <th scope="col">Category</th>
                <th scope="col">Ladder (days left: % off)</th>
                <th scope="col">Price floor %</th>
                <th scope="col">Max discount %</th>
              </tr>
            </thead>
            <tbody>
              {CATEGORY_IDS.map((c) => {
                const rule = state.rules[c] ?? defaultRule(c);
                return (
                  <tr key={c} className="border-t border-line [&>td]:py-2 [&>td]:pr-6">
                    <th scope="row" className="py-2 font-normal">
                      {CATEGORIES[c].label}
                    </th>
                    <td>
                      {rule.ladder.length
                        ? rule.ladder.map((l) => `${l.daysLeft}d: ${l.pct}%`).join(", ")
                        : "None"}
                    </td>
                    <td>
                      <TextInput
                        aria-label={`${CATEGORIES[c].label} price floor`}
                        type="number"
                        min={0}
                        max={100}
                        key={`f${rule.floorPct}`}
                        defaultValue={rule.floorPct}
                        onBlur={(e) =>
                          Number(e.target.value) !== rule.floorPct &&
                          setRule(c, { floorPct: Number(e.target.value) })
                        }
                        className="min-h-10 w-24!"
                      />
                    </td>
                    <td>
                      <TextInput
                        aria-label={`${CATEGORIES[c].label} max discount`}
                        type="number"
                        min={0}
                        max={100}
                        key={`m${rule.maxPct}`}
                        defaultValue={rule.maxPct}
                        onBlur={(e) =>
                          Number(e.target.value) !== rule.maxPct &&
                          setRule(c, { maxPct: Number(e.target.value) })
                        }
                        className="min-h-10 w-24!"
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}
