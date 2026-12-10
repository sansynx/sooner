"use client";

/** Last-resort boundary for errors in the root layout. Uses no app styles or fonts. */
export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  return (
    <html lang="en">
      <body style={{ background: "black", color: "white", fontFamily: "system-ui, sans-serif" }}>
        <main style={{ maxWidth: 640, margin: "0 auto", padding: "2.5rem 1rem" }}>
          <h1>Something went wrong</h1>
          <p>Nothing you saved has been lost. Reload the page, or try again.</p>
          <button type="button" onClick={reset} style={{ minHeight: 48, padding: "0 1rem" }}>
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
