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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md">
      <div
        className="animate-pop-in w-full max-w-lg rounded-[22px] border p-6 shadow-2xl"
        style={{
          background: "var(--panel)",
          color: "var(--ptext)",
          borderColor: "var(--line)",
        }}
      >
        <span className="inline-block rounded-full bg-amber-400/15 px-3 py-1 text-xs font-medium text-amber-400">
          First Warning · A Gentle Pause
        </span>
        <h2 className="font-hand mt-2.5 text-3xl font-bold">
          please pause for a moment
        </h2>
        <p className="mt-2.5 text-sm leading-relaxed opacity-90">{message}</p>

        <div className="mt-5 flex flex-col gap-2.5 sm:flex-row">
          {onSharePainInstead && (
            <button
              onClick={() => {
                onClose();
                onSharePainInstead();
              }}
              className="font-hand flex-1 rounded-xl bg-[#F4F1E8] px-4 py-2 text-lg font-bold text-[#141a2c] transition hover:brightness-105"
            >
              share what you&apos;re going through instead
            </button>
          )}
          <button
            onClick={onClose}
            className="flex-1 rounded-xl border px-4 py-2 text-xs font-medium opacity-80 hover:opacity-100"
            style={{ borderColor: "var(--line)" }}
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
    <div className="flex min-h-screen items-center justify-center bg-black p-6 text-[#F1F4F8]">
      <div className="w-full max-w-md rounded-[22px] border border-rose-500/30 bg-[#0e121a] p-8 text-center shadow-2xl">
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
        <h1 className="font-hand text-3xl font-bold">access blocked</h1>
        <p className="mt-3 text-sm leading-relaxed text-[#8C9AA8]">
          {reason ||
            "Your IP address has been permanently blocked from Off My Chest after repeated hurtful or abusive behavior. This space exists solely to protect people who are vulnerable."}
        </p>
      </div>
    </div>
  );
}
