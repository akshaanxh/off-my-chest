"use client";

interface CrisisModalProps {
  open: boolean;
  onClose: () => void;
  fromNudge?: boolean;
}

export function CrisisModal({ open, onClose, fromNudge }: CrisisModalProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-3xl border border-[#9ad1c2]/30 bg-[#181520] p-6 shadow-2xl">
        <div className="mb-3 flex items-start justify-between gap-4">
          <div>
            <span className="inline-block rounded-full bg-[#9ad1c2]/15 px-3 py-1 text-xs font-medium text-[#9ad1c2]">
              Free & Confidential 24/7 Support
            </span>
            <h2 className="font-editorial mt-2.5 text-2xl font-medium text-[#fbf5ef]">
              {fromNudge
                ? "You don't have to carry this alone tonight."
                : "Need someone to talk to right now?"}
            </h2>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg px-2.5 py-1 text-xs text-[#b8a9a0] hover:bg-white/5 hover:text-white"
          >
            Close
          </button>
        </div>

        <p className="text-sm leading-relaxed text-[#d7c9c0]">
          Your words are safe here, and your life matters. If you are in
          immediate danger or feeling like you might hurt yourself, please reach
          out to a trained, free, confidential counselor right now:
        </p>

        <div className="mt-4 space-y-2.5 text-sm">
          <div className="rounded-2xl border border-white/10 bg-[#120e16]/80 p-3.5">
            <div className="font-medium text-[#9ad1c2]">Global Directory</div>
            <div className="text-[#d7c9c0]">
              Find a free helpline in your country:{" "}
              <a
                href="https://findahelpline.com/"
                target="_blank"
                rel="noopener noreferrer"
                className="underline decoration-[#9ad1c2]/60 hover:text-white"
              >
                findahelpline.com
              </a>
            </div>
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2">
            <div className="rounded-2xl border border-white/10 bg-[#120e16]/80 p-3">
              <div className="font-medium text-[#fbf5ef]">India</div>
              <div className="text-xs text-[#cbbdb3]">
                Tele-MANAS: <span className="font-semibold">14416</span>
                <br />
                iCall: <span className="font-semibold">9152987821</span>
              </div>
            </div>
            <div className="rounded-2xl border border-white/10 bg-[#120e16]/80 p-3">
              <div className="font-medium text-[#fbf5ef]">US & Canada</div>
              <div className="text-xs text-[#cbbdb3]">
                Call or text <span className="font-semibold">988</span>
                <br />
                Crisis Text: Text HOME to 741741
              </div>
            </div>
            <div className="rounded-2xl border border-white/10 bg-[#120e16]/80 p-3">
              <div className="font-medium text-[#fbf5ef]">United Kingdom</div>
              <div className="text-xs text-[#cbbdb3]">
                Samaritans: <span className="font-semibold">116 123</span>
                <br />
                NHS Mental Health: <span className="font-semibold">111</span>
              </div>
            </div>
            <div className="rounded-2xl border border-white/10 bg-[#120e16]/80 p-3">
              <div className="font-medium text-[#fbf5ef]">Australia</div>
              <div className="text-xs text-[#cbbdb3]">
                Lifeline: <span className="font-semibold">13 11 14</span>
              </div>
            </div>
          </div>
        </div>

        <button
          onClick={onClose}
          className="mt-5 w-full rounded-2xl bg-[#9ad1c2] px-4 py-2.5 text-sm font-semibold text-[#111917] transition hover:brightness-105"
        >
          Back to Off My Chest
        </button>
      </div>
    </div>
  );
}
