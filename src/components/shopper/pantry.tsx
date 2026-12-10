"use client";

import { Check, Download, Snowflake, Trash2, Volume2 } from "lucide-react";
import { useState } from "react";
import { LargeTitle } from "@/components/ui/bars";
import { GlassButton } from "@/components/ui/button";
import {
  chipLabel,
  countdownLabel,
  StatusChip,
  URGENCY_STYLE,
  urgencyOf,
} from "@/components/ui/chip";
import { InsetList, ListRow } from "@/components/ui/list";
import { Alert, Sheet } from "@/components/ui/sheet";
import { SwipeRow } from "@/components/ui/swipe-row";
import { useToast } from "@/components/ui/toast";
import { CATEGORIES } from "@/lib/categories";
import { addDays, diffDays, formatLong, formatShort } from "@/lib/dates";
import {
  DATE_TYPE_HELP,
  digest,
  effectiveDate,
  GROUP_LABEL,
  GROUP_ORDER,
  groupPantry,
  isOpen,
  type PantryItem,
} from "@/lib/pantry";
import { dateTypeLabel } from "@/lib/sellable";
import { exportAll, setItemState } from "@/lib/shopper-db";
import { CalendarActions } from "./calendar";

function useItemActions(onChanged: () => void) {
  const notify = useToast();
  return async (
    item: PantryItem,
    state: PantryItem["state"],
    message: string,
    frozenUntil?: string,
  ) => {
    const before = { state: item.state, frozenUntil: item.frozenUntil };
    await setItemState(item.id, state, frozenUntil);
    onChanged();
    notify(message, async () => {
      await setItemState(item.id, before.state, before.frozenUntil);
      onChanged();
    });
  };
}

export function Pantry({
  items,
  today,
  onChanged,
  onScan,
  onPaste,
}: {
  items: PantryItem[];
  today: string;
  onChanged: () => void;
  onScan: () => void;
  onPaste: () => void;
}) {
  const [open, setOpen] = useState<{ item: PantryItem; freeze: boolean } | null>(null);
  const [bin, setBin] = useState<PantryItem | null>(null);
  const act = useItemActions(onChanged);
  const groups = groupPantry(items, today);
  const sentence = digest(items, today);
  const canSpeak = typeof window !== "undefined" && "speechSynthesis" in window;
  const urgent = items.filter(isOpen).filter((i) => diffDays(today, effectiveDate(i)) <= 3);
  const next = groups.past[0] ?? groups.first[0] ?? groups.soon[0];
  const nextDays = next ? diffDays(today, effectiveDate(next)) : null;
  return (
    <section aria-labelledby="page-title">
      <LargeTitle title="Pantry" subtitle={formatLong(today)} />
      <div className="lg:grid lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] lg:items-start lg:gap-10">
        <div
          className="mt-4 rounded-[1.75rem] bg-s1 p-6 text-center lg:sticky lg:top-28"
          aria-live="polite"
        >
          <p className="font-semibold">
            {urgent.length === 0
              ? "Nothing needs using up right now."
              : `${urgent.length} ${urgent.length === 1 ? "thing" : "things"} to use soon`}
          </p>
          {next && nextDays !== null && (
            <p className="mt-1">
              <span className="num block text-[2.5rem] leading-none text-gold">
                {countdownLabel(nextDays)}
              </span>
              <span className="text-ink-2">{next.name}</span>
            </p>
          )}
          <p className="mt-3 text-ink-2">{sentence}</p>
          {canSpeak && (
            <GlassButton
              variant="text"
              icon={Volume2}
              className="-ml-3"
              onClick={() => speechSynthesis.speak(new SpeechSynthesisUtterance(sentence))}
            >
              Read aloud
            </GlassButton>
          )}
          <CalendarActions items={items} />
        </div>
        <div className="min-w-0">
          {GROUP_ORDER.map((g) =>
            groups[g].length ? (
              <InsetList key={g} title={GROUP_LABEL[g]}>
                {groups[g].map((it) => {
                  const days = diffDays(today, effectiveDate(it));
                  const u = urgencyOf(days);
                  const canFreeze = Boolean(CATEGORIES[it.category].freezeDays);
                  return (
                    <li key={it.id}>
                      <SwipeRow
                        onLeft={
                          <>
                            <GlassButton
                              variant="plain"
                              size="bare"
                              className="flex-1 text-[0.875rem]"
                              onClick={() => act(it, "used", `${it.name} marked as used.`)}
                            >
                              Used it
                            </GlassButton>
                            {canFreeze && (
                              <GlassButton
                                variant="plain"
                                size="bare"
                                className="flex-1 text-[0.875rem]"
                                onClick={() => setOpen({ item: it, freeze: true })}
                              >
                                Froze it
                              </GlassButton>
                            )}
                          </>
                        }
                        onRight={
                          <GlassButton
                            variant="plain"
                            size="bare"
                            className="flex-1 text-[0.875rem]"
                            onClick={() => setBin(it)}
                          >
                            Binned
                          </GlassButton>
                        }
                      >
                        <ul>
                          <ListRow
                            icon={URGENCY_STYLE[u].icon}
                            tone={URGENCY_STYLE[u].chip}
                            title={
                              <>
                                {it.name}
                                {it.qty > 1 && <span className="text-ink-2"> ×{it.qty}</span>}
                              </>
                            }
                            subtitle={formatShort(effectiveDate(it))}
                            trailing={
                              <span className="num text-[1.0625rem]">{countdownLabel(days)}</span>
                            }
                            onClick={() => setOpen({ item: it, freeze: false })}
                            strike={u === "past"}
                          />
                        </ul>
                      </SwipeRow>
                    </li>
                  );
                })}
              </InsetList>
            ) : null,
          )}
          <InsetList title="Add a receipt">
            <ListRow title="Scan another receipt" onClick={onScan} />
            <ListRow title="Paste a link" onClick={onPaste} />
          </InsetList>
          <KeepSafe />
        </div>
      </div>
      <ItemSheet
        key={open?.item.id}
        state={open}
        today={today}
        onClose={() => setOpen(null)}
        onAct={act}
        onBin={(it) => {
          setOpen(null);
          setBin(it);
        }}
      />
      <Alert
        open={bin !== null}
        title="Mark as binned?"
        message={
          bin ? `${bin.name} will leave your pantry. You can undo this for a few seconds.` : ""
        }
        onClose={() => setBin(null)}
        actions={[
          {
            label: "Mark as binned",
            tone: "primary",
            onClick: () => {
              if (bin) void act(bin, "binned", `${bin.name} marked as binned.`);
              setBin(null);
            },
          },
        ]}
      />
    </section>
  );
}

function KeepSafe() {
  return (
    <InsetList
      title="Keep my pantry safe"
      footer="Your pantry lives only in this browser. On an iPhone, Safari can clear it if you do not use the app for a while. Tap Share, then Add to Home Screen, to help keep it."
    >
      <ListRow
        icon={Download}
        title="Save a copy"
        onClick={async () => {
          const url = URL.createObjectURL(
            new Blob([await exportAll()], { type: "application/json" }),
          );
          const a = Object.assign(document.createElement("a"), {
            href: url,
            download: "sooner-pantry.json",
          });
          a.click();
          URL.revokeObjectURL(url);
        }}
      />
    </InsetList>
  );
}

function ItemSheet({
  state,
  today,
  onClose,
  onAct,
  onBin,
}: {
  state: { item: PantryItem; freeze: boolean } | null;
  today: string;
  onClose: () => void;
  onAct: (
    item: PantryItem,
    s: PantryItem["state"],
    message: string,
    frozenUntil?: string,
  ) => Promise<void>;
  onBin: (item: PantryItem) => void;
}) {
  const item = state?.item;
  const [freezing, setFreezing] = useState(state?.freeze ?? false);
  const [days, setDays] = useState(item ? (CATEGORIES[item.category].freezeDays ?? 90) : 90);
  const left = item ? diffDays(today, effectiveDate(item)) : 0;
  const finish = async (s: PantryItem["state"], message: string, frozenUntil?: string) => {
    if (!item) return;
    onClose();
    await onAct(item, s, message, frozenUntil);
  };
  return (
    <Sheet open={Boolean(item)} onClose={onClose} title={item?.name ?? "Item"}>
      {item && (
        <>
          <p className="mb-3 flex flex-wrap items-center gap-3">
            <StatusChip urgency={urgencyOf(left)}>{chipLabel(left)}</StatusChip>
            <span>
              {dateTypeLabel(item.dateType, item.region)} {formatLong(effectiveDate(item))}
            </span>
          </p>
          <p className="mb-5 text-ink-2">
            {item.state === "frozen"
              ? "You froze this. The date is how long you plan to keep it frozen."
              : DATE_TYPE_HELP[item.dateType]}
          </p>
          {freezing ? (
            <div className="flex flex-col gap-3">
              <label htmlFor="days" className="font-semibold">
                Use it within how many days?
              </label>
              <input
                id="days"
                type="number"
                min={1}
                max={365}
                inputMode="numeric"
                value={days}
                onChange={(e) => setDays(Math.max(1, Number(e.target.value) || 1))}
                className="min-h-14 w-full rounded-field bg-s2 px-4 focus:outline-2 focus:outline-gold"
              />
              <GlassButton
                variant="primary"
                size="tall"
                icon={Snowflake}
                onClick={() =>
                  finish(
                    "frozen",
                    `${item.name} frozen. Use it by ${formatLong(addDays(today, days))}.`,
                    addDays(today, days),
                  )
                }
              >
                Save
              </GlassButton>
              <GlassButton size="tall" onClick={() => setFreezing(false)}>
                Back
              </GlassButton>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              <GlassButton
                variant="primary"
                size="tall"
                icon={Check}
                onClick={() => finish("used", `${item.name} marked as used.`)}
              >
                Used it
              </GlassButton>
              {CATEGORIES[item.category].freezeDays && (
                <GlassButton icon={Snowflake} size="tall" onClick={() => setFreezing(true)}>
                  Froze it
                </GlassButton>
              )}
              <GlassButton icon={Trash2} size="tall" onClick={() => onBin(item)}>
                Binned
              </GlassButton>
            </div>
          )}
        </>
      )}
    </Sheet>
  );
}
