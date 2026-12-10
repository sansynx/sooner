"use client";

import { createAuthClient } from "better-auth/react";

/** Browser side of sign-in. It talks to /api/auth on this origin only. */
export const authClient = createAuthClient();
