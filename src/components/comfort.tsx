"use client";

import { Minus, Plus, RotateCcw } from "lucide-react";
import { GlassButton } from "@/components/ui/button";
import { StatusChip } from "@/components/ui/chip";
import { Segmented, SettingRow, StepSlider, Toggle } from "@/components/ui/controls";
import { InsetList } from "@/components/ui/list";
import { usePrefs } from "@/hooks/use-prefs";
import { type Prefs, TEXT_SIZES } from "@/lib/prefs";

const SIZE_LABEL = ["Standard", "Large", "Larger", "Largest"];

/** Settings-style comfort controls. Every change applies and saves at once. */
export function ComfortSettings({ showDensity = false }: { showDensity?: boolean }) {
  const [prefs, update, reset] = usePrefs();
  const set =
    <K extends keyof Prefs>(k: K) =>
    (v: Prefs[K]) =>
      update({ [k]: v } as Partial<Prefs>);
  const idx = Math.max(0, TEXT_SIZES.indexOf(prefs.textScale));
  return (
    <>
      <InsetList title="Preview">
        <li className="px-4 py-3" data-testid="comfort-preview">
          <p className="font-semibold">Fresh milk, 2 pints</p>
          <p className="text-ink-2">Use by Friday 13 Dec</p>
          <p className="mt-2">
            <StatusChip urgency="soon">In 3 days</StatusChip>
          </p>
        </li>
      </InsetList>
      <InsetList title="Text">
        <SettingRow title="Text size" note={SIZE_LABEL[idx]}>
          <div className="flex w-full items-center gap-2">
            <GlassButton
              variant="plain"
              icon={Minus}
              aria-label="Smaller text"
              disabled={idx <= 0}
              onClick={() => update({ textScale: TEXT_SIZES[idx - 1] ?? 1 })}
              className="min-w-12 px-0"
            />
            <StepSlider
              steps={TEXT_SIZES.length}
              index={idx}
              label="Text size"
              format={(i) => SIZE_LABEL[i] ?? ""}
              onChange={(i) => update({ textScale: TEXT_SIZES[i] ?? 1 })}
            />
            <GlassButton
              variant="plain"
              icon={Plus}
              aria-label="Larger text"
              disabled={idx >= TEXT_SIZES.length - 1}
              onClick={() => update({ textScale: TEXT_SIZES[idx + 1] ?? 2 })}
              className="min-w-12 px-0"
            />
          </div>
        </SettingRow>
        <SettingRow title="Text weight">
          <div className="w-full">
            <Segmented
              label="Text weight"
              value={prefs.bold ? "bold" : "regular"}
              options={[
                { value: "regular", label: "Regular" },
                { value: "bold", label: "Bold" },
              ]}
              onChange={(v) => update({ bold: v === "bold" })}
            />
          </div>
        </SettingRow>
        <SettingRow title="Line spacing">
          <div className="w-full">
            <Segmented
              label="Line spacing"
              value={prefs.spacing}
              options={[
                { value: "normal", label: "Normal" },
                { value: "relaxed", label: "Roomy" },
                { value: "loose", label: "Loose" },
              ]}
              onChange={set("spacing")}
            />
          </div>
        </SettingRow>
      </InsetList>
      <InsetList title="Appearance">
        <SettingRow title="High contrast" note="Solid surfaces and stronger lines">
          <Toggle
            label="High contrast"
            checked={prefs.highContrast}
            onChange={set("highContrast")}
          />
        </SettingRow>
        <SettingRow title="Reduce transparency" note="Replaces glass with solid surfaces">
          <Toggle
            label="Reduce transparency"
            checked={prefs.reduceTransparency}
            onChange={set("reduceTransparency")}
          />
        </SettingRow>
        <SettingRow title="Reduce motion" note="No sliding or springing">
          <Toggle
            label="Reduce motion"
            checked={prefs.reduceMotion}
            onChange={set("reduceMotion")}
          />
        </SettingRow>
        {showDensity && (
          <SettingRow title="Table density">
            <div className="w-full">
              <Segmented
                label="Table density"
                value={prefs.density}
                options={[
                  { value: "comfortable", label: "Comfortable" },
                  { value: "compact", label: "Compact" },
                ]}
                onChange={set("density")}
              />
            </div>
          </SettingRow>
        )}
      </InsetList>
      <InsetList>
        <li>
          <button
            type="button"
            onClick={reset}
            className="press flex min-h-16 w-full items-center gap-3 px-4 font-semibold text-gold"
          >
            <RotateCcw aria-hidden className="size-[1.25em]" strokeWidth={1.75} />
            Reset to defaults
          </button>
        </li>
      </InsetList>
    </>
  );
}
