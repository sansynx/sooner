# Basket flow

```mermaid
sequenceDiagram
  autonumber
  participant Staff as Store console (browser)
  participant API as Server action (Amplify)
  participant Key as Signing key (Amplify secret)
  participant Phone as Shopper app (browser)
  participant Reg as /.well-known/sooner-keys.json
  participant DB as IndexedDB (phone)

  Staff->>API: Pay (sale id, lines; signed-in staff only)
  API->>Key: sign with ES256
  API-->>Staff: link(s) https://site/b#payload (basket holds names, qty, dates only)
  Staff-->>Phone: QR code or link (fragment stays on the device)
  Phone->>Reg: GET public keys (no basket data)
  Reg-->>Phone: key list
  Phone->>Phone: verify signature, inflate, validate with Zod
  Phone->>DB: save items on the phone
  Phone-->>Phone: group by urgency, offer .ics reminders
```

The fragment after `#` is never sent to a server by the browser. The only requests the shopper app makes are same-origin `GET`s for the app itself and the public key list. `/api/sign` is a separate, rate-limited endpoint that signs example receipts for the demo; real sales are signed inside the Pay server action.
