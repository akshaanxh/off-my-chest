"use client";

interface CrisisModalProps {
  open: boolean;
  onClose: () => void;
  fromNudge?: boolean;
}

export function CrisisModal({ open, onClose, fromNudge }: CrisisModalProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-md">
      <div
        className="animate-pop-in w-full max-w-lg rounded-[22px] border p-6 shadow-2xl"
        style={{
          background: "var(--panel)",
          color: "var(--ptext)",
          borderColor: "var(--line)",
        }}
      >
        <div className="mb-3 flex items-start justify-between gap-4">
          <div>
            <span className="inline-block rounded-full bg-teal-500/15 px-3 py-1 text-xs font-medium text-teal-400">
              Free & Confidential 24/7 Support
            </span>
            <h2 className="font-hand mt-2 text-3xl font-bold leading-tight">
              {fromNudge
                ? "you don't have to carry this alone tonight."
                : "need someone to talk to right now?"}
            </h2>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg px-2.5 py-1 text-xs opacity-70 hover:opacity-100"
          >
            ✕
          </button>
        </div>

        <p className="text-sm leading-relaxed" style={{ color: "var(--muted)" }}>
          Your words are safe here, and your life matters. If you are in
          immediate danger or feeling like you might hurt yourself, please reach
          out to a trained, free, confidential counselor right now:
        </p>

        <div className="mt-4 space-y-2.5 text-sm">
          <div
            className="rounded-2xl border bg-black/10 p-3.5"
            style={{ borderColor: "var(--line)" }}
          >
            <div className="font-medium text-teal-400">Global Directory</div>
            <div style={{ color: "var(--muted)" }}>
              Find a free helpline in your country:{" "}
              <a
                href="https://findahelpline.com/"
                target="_blank"
                rel="noopener noreferrer"
                className="underline hover:opacity-80"
              >
                findahelpline.com
              </a>
            </div>
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2">
            <div
              className="rounded-2xl border bg-black/10 p-3"
              style={{ borderColor: "var(--line)" }}
            >
              <div className="font-medium">India</div>
              <div className="text-xs" style={{ color: "var(--muted)" }}>
                Tele-MANAS: <span className="font-semibold">14416</span>
                <br />
                iCall: <span className="font-semibold">9152987821</span>
              </div>
            </div>
            <div
              className="rounded-2xl border bg-black/10 p-3"
              style={{ borderColor: "var(--line)" }}
            >
              <div className="font-medium">US & Canada</div>
              <div className="text-xs" style={{ color: "var(--muted)" }}>
                Call or text <span className="font-semibold">988</span>
                <br />
                Crisis Text: Text HOME to 741741
              </div>
            </div>
            <div
              className="rounded-2xl border bg-black/10 p-3"
              style={{ borderColor: "var(--line)" }}
            >
              <div className="font-medium">United Kingdom</div>
              <div className="text-xs" style={{ color: "var(--muted)" }}>
                Samaritans: <span className="font-semibold">116 123</span>
                <br />
                NHS Mental Health: <span className="font-semibold">111</span>
              </div>
            </div>
            <div
              className="rounded-2xl border bg-black/10 p-3"
              style={{ borderColor: "var(--line)" }}
            >
              <div className="font-medium">Australia</div>
              <div className="text-xs" style={{ color: "var(--muted)" }}>
                Lifeline: <span className="font-semibold">13 11 14</span>
              </div>
            </div>
          </div>
        </div>

        <button
          onClick={onClose}
          className="font-hand mt-5 w-full rounded-xl bg-[#F4F1E8] px-4 py-2.5 text-xl font-bold text-[#141a2c] transition hover:brightness-105"
        >
          back to the sky
        </button>
      </div>
    </div>
  );
}
