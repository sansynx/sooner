"use client";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="mx-auto max-w-[40rem] px-4 py-10">
      <h1 className="text-[2.25rem]">Something went wrong</h1>
      <p className="mt-2">
        Nothing you saved has been lost. Try again, and if it keeps happening, reload the page.
      </p>
      <button
        type="button"
        onClick={reset}
        className="mt-5 min-h-12 rounded-field border border-gold bg-gold px-4 font-semibold text-on-gold"
      >
        Try again
      </button>
    </main>
  );
}
