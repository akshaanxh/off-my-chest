"use client";

import { useState } from "react";

const COMFORT_QUOTES = [
  {
    note: "for anyone awake at 2am",
    text: "You don't have to be strong every single hour. Sometimes just making it to tomorrow is more than enough.",
    author: "A quiet reminder",
  },
  {
    note: "when the night feels endless",
    text: "Even the darkest night will end, and the sun will rise.",
    author: "Victor Hugo",
  },
  {
    note: "on carrying heavy things",
    text: "Out of suffering have emerged the strongest souls; the most massive characters are seared with scars.",
    author: "Khalil Gibran",
  },
  {
    note: "remember this gently",
    text: "You are allowed to be both a work in progress and worthy of love at the exact same time.",
    author: "For tonight",
  },
  {
    note: "a little light",
    text: "There is a crack in everything, that's how the light gets in.",
    author: "Leonard Cohen",
  },
];

interface LandingViewProps {
  onStartWriting: () => void;
  onStartListening: () => void;
  onOpenCrisis: () => void;
}

export function LandingView({
  onStartWriting,
  onStartListening,
  onOpenCrisis,
}: LandingViewProps) {
  const [quoteIdx, setQuoteIdx] = useState(0);
  const quote = COMFORT_QUOTES[quoteIdx];

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:py-16">
      {/* Asymmetric Editorial Opening */}
      <section className="grid items-center gap-12 lg:grid-cols-[1.15fr_0.85fr]">
        <div>
          <p className="font-handwritten text-2xl text-[#e5988b]">
            take a breath, you&apos;re safe here
          </p>

          <h1 className="font-editorial mt-2 text-4xl font-normal leading-[1.08] tracking-tight text-[#faf3eb] sm:text-6xl">
            Leave the{" "}
            <span className="italic text-[#f2c68a]">heavy things</span> here.
          </h1>

          <p className="mt-6 max-w-lg text-base leading-relaxed text-[#cbbab0] sm:text-[17px]">
            There are nights when you can&apos;t tell your friends, and you
            can&apos;t tell your family. You just need one quiet place to say
            what actually hurts—without anyone knowing your face or your name.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-5">
            <button
              onClick={onStartWriting}
              className="uiverse-warm-btn rounded-full bg-[#f2e4d8] px-7 py-3.5 text-sm font-semibold text-[#1a1116] shadow-lg shadow-black/30 hover:bg-white"
            >
              Write what you can&apos;t say out loud
            </button>

            <button
              onClick={onStartListening}
              className="group inline-flex items-center gap-2 text-sm text-[#e5988b] underline decoration-[#e5988b]/35 underline-offset-8 transition hover:text-[#f7c5bc]"
            >
              <span>or sit and read someone&apos;s night</span>
              <span className="transition-transform group-hover:translate-x-1">
                →
              </span>
            </button>
          </div>
        </div>

        {/* Tilted Handwritten Journal Note */}
        <div className="relative">
          <div className="absolute -inset-4 rounded-full bg-[#e5988b]/10 blur-3xl" />
          <div className="relative -rotate-1 rounded-sm border border-[#f2c68a]/20 bg-[#1a131f] p-7 shadow-2xl sm:p-9">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <span className="font-handwritten text-xl text-[#f2c68a]">
                {quote.note}
              </span>
              <span className="text-[11px] tracking-widest text-[#8e7a72] uppercase">
                Note
              </span>
            </div>

            <blockquote className="font-editorial mt-6 text-2xl italic leading-relaxed text-[#faf3eb]">
              &ldquo;{quote.text}&rdquo;
            </blockquote>

            <div className="mt-6 flex items-center justify-between pt-2 text-xs text-[#a9968d]">
              <span>— {quote.author}</span>
              <button
                onClick={() =>
                  setQuoteIdx((prev) => (prev + 1) % COMFORT_QUOTES.length)
                }
                className="font-handwritten text-lg text-[#e5988b] transition hover:text-[#fbd2cb]"
              >
                turn the page ↻
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Quiet Book-Chapter Flow (No AI 3-Column Card Grid) */}
      <section className="mt-20 border-t border-white/10 pt-12">
        <div className="grid gap-10 md:grid-cols-[240px_1fr]">
          <div>
            <p className="font-handwritten text-2xl text-[#9ad1c2]">
              how this room works
            </p>
            <p className="mt-2 text-sm leading-relaxed text-[#a9968d]">
              Built slowly, with care, so nobody has to feel exposed.
            </p>
          </div>

          <div className="divide-y divide-white/10">
            <div className="pb-6">
              <h3 className="font-editorial text-2xl font-medium text-[#faf3eb]">
                1. You write unseen
              </h3>
              <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-[#cbbab0]">
                Pick a pen name—no real name, no email, no photo. When you
                share what&apos;s on your chest, even your pen name stays hidden.
              </p>
            </div>

            <div className="py-6">
              <h3 className="font-editorial text-2xl font-medium text-[#faf3eb]">
                2. Someone gentle listens
              </h3>
              <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-[#cbbab0]">
                Another person who cares can open a quiet, private chat to sit
                with you. Cruelty is stopped before it ever reaches your screen.
              </p>
            </div>

            <div className="pt-6">
              <h3 className="font-editorial text-2xl font-medium text-[#faf3eb]">
                3. You decide if you ever want to connect
              </h3>
              <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-[#cbbab0]">
                Stay completely anonymous forever—or, if someone makes you feel
                truly heard, only <span className="italic text-[#f2c68a]">you</span>{" "}
                can choose to reveal profiles and stay friends.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Gentle Footer */}
      <footer className="mt-16 border-t border-white/10 pt-6 text-center text-xs text-[#9c8a82]">
        If tonight feels too heavy to carry alone,{" "}
        <button
          onClick={onOpenCrisis}
          className="text-[#9ad1c2] underline decoration-[#9ad1c2]/40 underline-offset-4 hover:text-white"
        >
          free 24/7 human helplines are always open
        </button>
        .
      </footer>
    </div>
  );
}
