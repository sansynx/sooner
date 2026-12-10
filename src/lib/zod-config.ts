import { z } from "zod";

// Zod otherwise probes `new Function` to speed up parsing, which the production CSP (no unsafe-eval)
// reports as a violation. Interpreting schemas is plenty fast for baskets of a few dozen items.
z.config({ jitless: true });
