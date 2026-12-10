# Design: Obsidian

Dark only. Dense, quiet and premium: solid cards carry the content, a thin glass layer floats above them, and a single champagne accent marks the one thing to do next.

## Two layers

- **Content layer**: solid surfaces. Cards are `s1` with a 22px radius, a 1px hairline and a top-lit inner edge. No drop shadows. Hover is `s2` with a 1px lift, never a glow.
- **Floating layer**: glass, defined only in `src/styles/glass.css`. It is used on the icon rail, header capsule, command palette, sheets, popovers, tooltips and toasts, and never on rows or cards. No more than three glass surfaces are in view at once.
- **Ambient light**: one fixed, non-animated layer of two soft radial lights (champagne top-left, rose bottom-right) so the glass has something to refract. It is removed under Reduce transparency.

## Tokens

Single source: `src/styles/tokens.css`. A unit test (`tests/unit/no-raw-hex.test.ts`) fails on raw hex colours elsewhere in `src`, apart from icons, metadata, QR codes and print rules.

| Role               | Value                           |
| ------------------ | ------------------------------- |
| Page               | `#0A0A0B`                       |
| Surfaces           | `#131315`, `#1B1B1E`, `#26262A` |
| Text               | `#F4F1EA`, `#B4AEA3`, `#8E887E` |
| Accent (champagne) | `#DDC594`, text on it `#17130A` |
| Urgent             | rose `#F08A96`                  |
| Fine / neutral     | silver `#C9CCD2`                |

There is no green, blue, purple, orange, pure white or pure black. The accent is budgeted at about 5% of the screen. Status is never colour alone: every chip carries an icon and a word.

`pnpm contrast` parses the tokens and checks every text pair, including text on glass over the lightest and darkest backdrops, in both the default and high-contrast variants. It fails the build below 4.5:1 (7:1 for body text).

## Type

Geist and Geist Mono, self-hosted, Latin subset. The system font is used first on Apple devices. Numerals are tabular. Console base is 15px and the shopper app is 18px. Nothing is smaller than 0.8125rem, including chart axes.

## Comfort

Text size 100 to 200%, bold, line spacing, high contrast, reduce motion and reduce transparency. Settings are stored on the device and applied before first paint by a tiny inline script that a unit test keeps in sync with the app code.

## Motion

`cubic-bezier(0.32, 0.72, 0, 1)`, transform and opacity only, press scale 0.97. Off under Reduce motion.

## Print

Stickers and receipts print plain black on white. Glass and the ambient layer are hidden.

## Known limits

Acceptance screenshots were taken in Chromium only; WebKit was not available in the build environment.
