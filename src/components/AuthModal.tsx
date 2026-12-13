"use client";

import { useState } from "react";

export interface UserProfile {
  id: string;
  pen_name: string;
  bio: string;
  avatar_color: string;
}

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess: (user: UserProfile) => void;
  onBlocked: (reason: string) => void;
}

export function AuthModal({
  open,
  onClose,
  onSuccess,
  onBlocked,
}: AuthModalProps) {
  const [mode, setMode] = useState<"signup" | "login">("signup");
  const [penName, setPenName] = useState("");
  const [password, setPassword] = useState("");
  const [bio, setBio] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const endpoint =
        mode === "signup" ? "/api/auth/signup" : "/api/auth/login";
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ penName, password, bio }),
      });
      const data = await res.json();
      if (res.status === 403 && data.ipBlocked) {
        onBlocked(data.error);
        return;
      }
      if (!res.ok) {
        setError(data.error || "Something went wrong.");
        return;
      }
      onSuccess(data.user);
      onClose();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-md">
      <div
        className="animate-pop-in w-full max-w-md rounded-[22px] border p-6 shadow-2xl"
        style={{
          background: "var(--panel)",
          color: "var(--ptext)",
          borderColor: "var(--line)",
        }}
      >
        <div className="flex items-center justify-between">
          <h2 className="font-hand text-3xl font-bold leading-none">
            {mode === "signup" ? "choose a pen name" : "welcome back"}
          </h2>
          <button
            onClick={onClose}
            className="rounded-lg px-2.5 py-1 text-xs opacity-70 hover:opacity-100"
          >
            ✕
          </button>
        </div>

        <p className="mt-2 text-xs leading-relaxed" style={{ color: "var(--muted)" }}>
          No real name, email, or phone number needed. Your pen name stays
          hidden on every cloud until you choose to connect with someone.
        </p>

        <div className="mt-4 flex rounded-xl bg-black/15 p-1 text-xs font-medium">
          <button
            type="button"
            onClick={() => {
              setMode("signup");
              setError("");
            }}
            className={`font-hand flex-1 rounded-lg py-1.5 text-lg font-bold transition ${
              mode === "signup"
                ? "bg-[#F4F1E8] text-[#141a2c]"
                : "opacity-65 hover:opacity-100"
            }`}
          >
            new pen name
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("login");
              setError("");
            }}
            className={`font-hand flex-1 rounded-lg py-1.5 text-lg font-bold transition ${
              mode === "login"
                ? "bg-[#F4F1E8] text-[#141a2c]"
                : "opacity-65 hover:opacity-100"
            }`}
          >
            sign in
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-medium opacity-80">
              Pen Name
            </label>
            <input
              type="text"
              required
              value={penName}
              onChange={(e) => setPenName(e.target.value)}
              placeholder="e.g. quiet_star_22"
              className="w-full rounded-xl border bg-black/10 px-3.5 py-2.5 text-sm focus:outline-none"
              style={{ borderColor: "var(--line)" }}
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium opacity-80">
              Password
            </label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 6 characters"
              className="w-full rounded-xl border bg-black/10 px-3.5 py-2.5 text-sm focus:outline-none"
              style={{ borderColor: "var(--line)" }}
            />
          </div>

          {mode === "signup" && (
            <div>
              <label className="mb-1 block text-xs font-medium opacity-80">
                Short Bio{" "}
                <span style={{ color: "var(--muted)" }}>
                  (optional — only seen by people you connect with)
                </span>
              </label>
              <input
                type="text"
                maxLength={160}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="e.g. College student, learning to breathe again"
                className="w-full rounded-xl border bg-black/10 px-3.5 py-2.5 text-sm focus:outline-none"
                style={{ borderColor: "var(--line)" }}
              />
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-400">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="font-hand w-full rounded-xl bg-[#F4F1E8] px-4 py-2.5 text-xl font-bold text-[#141a2c] shadow-[0_0_22px_-4px_rgba(244,241,232,0.55)] transition hover:brightness-105 disabled:opacity-50"
          >
            {loading
              ? "please wait..."
              : mode === "signup"
                ? "enter the sky"
                : "sign in"}
          </button>
        </form>
      </div>
    </div>
  );
}
