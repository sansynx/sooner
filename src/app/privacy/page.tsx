import type { Metadata } from "next";
import { LegalPage } from "@/components/legal";
import { CONTACT_EMAIL, LEGAL_ENTITY } from "@/server/site";

export const metadata: Metadata = {
  title: "Privacy",
  description:
    "What Sooner does and does not collect. Shoppers have no accounts and nothing about them is stored by Sooner.",
};

export default function Privacy() {
  return (
    <LegalPage
      title="Privacy"
      summary="If you are a shopper, we do not know who you are and we cannot see your receipt. It stays on your phone. Store staff accounts hold a name, work email, role and a hashed password. Our host keeps ordinary web logs."
    >
      <h2>Shoppers</h2>
      <ul>
        <li>No accounts, no cookies, no analytics and no trackers.</li>
        <li>
          The basket in a receipt QR travels in the part of the link after the # sign. Browsers
          never send that part to a server, so we cannot see it.
        </li>
        <li>
          Your pantry and settings are stored on your own device, in the browser. Clearing your
          browser data removes them. You can save a copy from the pantry screen.
        </li>
        <li>Reminders come from your own calendar app. Sooner sends no push messages.</li>
        <li>
          If the optional email feature is switched on, the address you type is used once to send
          one message and is not stored or logged by Sooner. The email provider processes it to
          deliver the message.
        </li>
      </ul>
      <h2>Store staff</h2>
      <ul>
        <li>
          Store accounts hold a name, work email, role (owner, manager or staff) and a hashed
          password. Store records (stock, sales, markdowns, waste) and an audit trail of who did
          what are kept for as long as the store account exists.
        </li>
        <li>
          Sign-in uses one strictly necessary session cookie (HttpOnly, Secure, same-site). Sessions
          end after 12 hours or when you sign out, and an owner who removes a person ends their
          sessions straight away.
        </li>
        <li>
          A store owner can ask us to delete the store and its people. Anyone can ask us to delete
          the account details we hold about them.
        </li>
        <li>
          The demo store holds example data only. Do not enter real personal or commercial data into
          it.
        </li>
      </ul>
      <h2>Security</h2>
      <ul>
        <li>
          Data in transit uses TLS. Data at rest is encrypted by our database and hosting providers
          (Neon and AWS) with their managed keys.
        </li>
        <li>
          Passwords are never stored in plain text: they are hashed with a salted, memory-hard
          algorithm. Receipt signing keys are held in server secrets, never in the browser.
        </li>
        <li>
          Each store sees only its own data. This is enforced inside the database with row-level
          security, not only in the app. The app connects with a role that cannot read sign-in
          tables or bypass those rules, and every query uses bound parameters.
        </li>
        <li>
          Changes to stock, markdowns, people and prices are written to an audit trail. Secrets are
          kept out of source code and logs.
        </li>
      </ul>
      <h2>Certifications</h2>
      <p>
        Sooner is not yet certified or audited under SOC 2, ISO 27001 or FedRAMP, and it is not
        authorised for US federal systems. We build to the same kinds of controls (access control,
        least privilege, encryption, audit logging, change control) so an audit is possible later,
        and we will say here if that changes. If you need a certification before you can use Sooner,
        please ask us first.
      </p>
      <h2>Hosting logs</h2>
      <p>
        Sooner runs on AWS Amplify. AWS and its content network may record IP addresses and request
        details in server logs for a limited period under AWS's own policies. We do not use them to
        identify shoppers.
      </p>
      <h2>Your rights</h2>
      <p>
        Under UK GDPR and the CCPA you can ask what we hold about you, ask us to delete it, correct
        it, or object to how it is used. Write to{" "}
        <a className="underline" href={`mailto:${CONTACT_EMAIL}`}>
          {CONTACT_EMAIL}
        </a>
        . {LEGAL_ENTITY} is responsible for this service.
      </p>
      <h2>Children</h2>
      <p>Sooner is not directed at children under 13 and we do not knowingly collect their data.</p>
      <h2>Changes</h2>
      <p>If we change this page we will update the effective date above.</p>
    </LegalPage>
  );
}
