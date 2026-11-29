"use client";

interface StrikeModalProps {
  message: string | null;
  onClose: () => void;
  onSharePainInstead?: () => void;
}

export function StrikeModal({
  message,
  onClose,
  onSharePainInstead,
}: StrikeModalProps) {
  if (!message) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-3xl border border-[#f4c486]/30 bg-[#1b1522] p-6 shadow-2xl">
        <span className="inline-block rounded-full bg-[#f4c486]/15 px-3 py-1 text-xs font-medium text-[#f4c486]">
          First Warning · A Gentle Pause
        </span>
        <h2 className="font-editorial mt-3 text-2xl font-medium text-[#fbf5ef]">
          Please pause for a moment
        </h2>
        <p className="mt-3 text-sm leading-relaxed text-[#e5d9d0]">{message}</p>

        <div className="mt-5 flex flex-col gap-2.5 sm:flex-row">
          {onSharePainInstead && (
            <button
              onClick={() => {
                onClose();
                onSharePainInstead();
              }}
              className="flex-1 rounded-2xl bg-gradient-to-r from-[#d97d70] to-[#e0936d] px-4 py-2.5 text-sm font-semibold text-[#180f12] transition hover:brightness-105"
            >
              Share what you&apos;re going through instead
            </button>
          )}
          <button
            onClick={onClose}
            className="flex-1 rounded-2xl border border-white/10 bg-white/5 px-4 py-2.5 text-sm font-medium text-[#e5d9d0] transition hover:bg-white/10"
          >
            I understand
          </button>
        </div>
      </div>
    </div>
  );
}

export function BlockedScreen({ reason }: { reason?: string }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#120e16] p-6">
      <div className="w-full max-w-md rounded-3xl border border-rose-400/30 bg-[#1b1522] p-8 text-center shadow-2xl">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-rose-500/15 text-rose-300">
          <svg
            className="h-6 w-6"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={1.8}
              d="M12 9v2m0 4h.01M5.07 19h13.86c1.54 0 2.5-1.67 1.73-3L13.73 4c-.77-1.33-2.69-1.33-3.46 0L3.34 16c-.77 1.33.19 3 1.73 3z"
            />
          </svg>
        </div>
        <h1 className="font-editorial text-2xl font-medium text-[#fbf5ef]">
          Access Blocked
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-[#cbbdb3]">
          {reason ||
            "Your IP address has been permanently blocked from Off My Chest after repeated hurtful or abusive behavior. This space exists solely to protect people who are vulnerable."}
        </p>
      </div>
    </div>
  );
}
