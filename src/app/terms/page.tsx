import type { Metadata } from "next";
import { LegalPage } from "@/components/legal";
import { CONTACT_EMAIL, GOVERNING_LAW, LEGAL_ENTITY } from "@/server/site";

export const metadata: Metadata = {
  title: "Terms",
  description:
    "The terms for using Sooner. Sooner is store-policy support, not food-safety advice.",
};

export default function Terms() {
  return (
    <LegalPage
      title="Terms"
      summary="Sooner helps stores and shoppers keep track of dates. It is not food-safety advice: always check the label and the rules that apply to you. The demo is provided as it is."
    >
      <h2>The service</h2>
      <p>
        Sooner lets stores track expiry by delivery batch and mark stock down, and lets shoppers
        keep receipt dates on their own device and in their own calendar.
      </p>
      <h2>Not food-safety advice</h2>
      <p>
        Sooner supports store policy and helps you remember dates. It does not decide whether food
        is safe. Stores and shoppers remain responsible for checking labels, storage instructions
        and the legal requirements where they trade or eat.
      </p>
      <h2>Store accounts and acceptable use</h2>
      <p>
        Store users must keep their sign-in private, enter data truthfully and not use Sooner to
        sell food that law says must not be sold. We may suspend accounts that put people at risk or
        abuse the service. Store owners decide who works in their store and what role each person
        has, and are responsible for what their people do with those roles. Owners must remove
        people who leave. Do not try to reach another store's data or to probe the service for
        weaknesses without our written permission. To report a security problem, write to{" "}
        <a className="underline" href={`mailto:${CONTACT_EMAIL}`}>
          {CONTACT_EMAIL}
        </a>
        .
      </p>
      <h2>Security and certifications</h2>
      <p>
        We protect store data with encryption in transit and at rest, hashed passwords, per-store
        isolation and an audit trail, as described in the privacy page. Sooner is not currently
        certified under SOC 2, ISO 27001 or FedRAMP and must not be used for systems that require
        them.
      </p>
      <h2>Example data</h2>
      <p>
        The example stock and example receipt are made-up data, there only to show how Sooner works.
        Do not rely on them.
      </p>
      <h2>No warranty and liability</h2>
      <p>
        Sooner is provided without warranty of any kind. To the extent the law allows,{" "}
        {LEGAL_ENTITY} is not liable for losses from using it, including food waste, lost sales or
        missed reminders.
      </p>
      <h2>Intellectual property</h2>
      <p>
        The Sooner source code is released under the MIT licence. Store data belongs to the store
        that entered it.
      </p>
      <h2>Termination</h2>
      <p>
        Stores can stop using Sooner and ask for their data to be exported or deleted at any time.
        We may end the service with reasonable notice.
      </p>
      <h2>Governing law</h2>
      <p>These terms are governed by {GOVERNING_LAW}.</p>
    </LegalPage>
  );
}
