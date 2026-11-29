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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-3xl border border-[#e8998d]/20 bg-[#1a1421] p-6 shadow-2xl">
        <div className="flex items-center justify-between">
          <h2 className="font-editorial text-2xl font-medium text-[#fbf5ef]">
            {mode === "signup"
              ? "Choose a quiet pen name"
              : "Welcome back"}
          </h2>
          <button
            onClick={onClose}
            className="rounded-lg px-2.5 py-1 text-xs text-[#b8a9a0] hover:bg-white/5 hover:text-white"
          >
            Close
          </button>
        </div>

        <p className="mt-1.5 text-xs leading-relaxed text-[#b8a9a0]">
          No real name, email, or phone number needed. Your pen name stays
          completely hidden on every post until you choose to connect with
          someone.
        </p>

        <div className="mt-4 flex rounded-2xl bg-[#120e16] p-1 text-xs font-medium">
          <button
            type="button"
            onClick={() => {
              setMode("signup");
              setError("");
            }}
            className={`flex-1 rounded-xl py-2 transition ${
              mode === "signup"
                ? "bg-[#d97d70] text-[#180f12]"
                : "text-[#b8a9a0] hover:text-white"
            }`}
          >
            New Pen Name
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("login");
              setError("");
            }}
            className={`flex-1 rounded-xl py-2 transition ${
              mode === "login"
                ? "bg-[#d97d70] text-[#180f12]"
                : "text-[#b8a9a0] hover:text-white"
            }`}
          >
            Sign In
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-medium text-[#dfd3ca]">
              Pen Name
            </label>
            <input
              type="text"
              required
              value={penName}
              onChange={(e) => setPenName(e.target.value)}
              placeholder="e.g. quiet_star_22"
              className="w-full rounded-xl border border-white/10 bg-[#120e16] px-3.5 py-2.5 text-sm text-[#fbf5ef] placeholder-[#786862] focus:border-[#e8998d]/60 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[#dfd3ca]">
              Password
            </label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 6 characters"
              className="w-full rounded-xl border border-white/10 bg-[#120e16] px-3.5 py-2.5 text-sm text-[#fbf5ef] placeholder-[#786862] focus:border-[#e8998d]/60 focus:outline-none"
            />
          </div>

          {mode === "signup" && (
            <div>
              <label className="mb-1 block text-xs font-medium text-[#dfd3ca]">
                Short Bio{" "}
                <span className="text-[#8e7d75]">
                  (optional — only seen by people you connect with)
                </span>
              </label>
              <input
                type="text"
                maxLength={160}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="e.g. College student, learning to breathe again"
                className="w-full rounded-xl border border-white/10 bg-[#120e16] px-3.5 py-2.5 text-sm text-[#fbf5ef] placeholder-[#786862] focus:border-[#e8998d]/60 focus:outline-none"
              />
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-gradient-to-r from-[#d97d70] to-[#e0936d] px-4 py-2.5 text-sm font-semibold text-[#180f12] transition hover:brightness-105 disabled:opacity-50"
          >
            {loading
              ? "Please wait..."
              : mode === "signup"
                ? "Step Inside Safely"
                : "Sign In"}
          </button>
        </form>
      </div>
    </div>
  );
}
