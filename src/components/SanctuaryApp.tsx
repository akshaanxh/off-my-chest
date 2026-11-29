"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AuthModal, UserProfile } from "./AuthModal";
import { CrisisModal } from "./CrisisModal";
import { LandingView } from "./LandingView";
import { BlockedScreen, StrikeModal } from "./StrikeModal";

interface FeedPost {
  id: string;
  title: string;
  body: string;
  mood: string;
  tags: string[];
  allowReplies: boolean;
  empathyCount: number;
  replyCount: number;
  createdAt: string;
  isMine: boolean;
  hasReacted: boolean;
  myThreadId: string | null;
}

interface ThreadSummary {
  id: string;
  postId: string;
  postTitle: string;
  role: "author" | "helper";
  displayName: string;
  otherProfile: {
    pen_name: string;
    bio: string;
    avatar_color: string;
  } | null;
  status: "anonymous" | "connect_requested" | "connected" | "closed" | "blocked";
  lastMessage: string;
  lastMessageAt: string;
}

interface ThreadDetail {
  id: string;
  postId: string;
  postTitle: string;
  postBody: string;
  role: "author" | "helper";
  displayName: string;
  otherProfile: {
    pen_name: string;
    bio: string;
    avatar_color: string;
  } | null;
  status: "anonymous" | "connect_requested" | "connected" | "closed" | "blocked";
}

interface ChatMessage {
  id: string;
  body: string;
  createdAt: string;
  isMe: boolean;
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const MOODS = [
  { id: "heavy", label: "Feeling heavy" },
  { id: "anxious", label: "Anxious" },
  { id: "insecure", label: "Insecure" },
  { id: "overwhelmed", label: "Overwhelmed" },
  { id: "lonely", label: "Lonely" },
];

const TAG_OPTIONS = [
  "Anxiety",
  "Depression",
  "Loneliness",
  "Insecurity",
  "Burnout",
  "Family",
  "Heartbreak",
  "College",
  "Just Need Someone to Listen",
];

const WARM_EMOJIS = [
  "🫂",
  "🤍",
  "💛",
  "🌷",
  "✨",
  "🕊️",
  "🌙",
  "☕",
  "🫶",
  "🌿",
  "💜",
  "🩹",
];

const COMFORT_STICKERS: Record<
  string,
  { emoji: string; title: string; subtitle: string; gradient: string }
> = {
  "[sticker:hug]": {
    emoji: "🫂",
    title: "Sending a warm hug",
    subtitle: "You don't have to hold it all together right now.",
    gradient: "from-[#e5988b]/25 to-[#f2c68a]/15 border-[#e5988b]/35",
  },
  "[sticker:breathe]": {
    emoji: "🌿",
    title: "Take a slow breath",
    subtitle: "Inhale gently... exhale. One moment at a time.",
    gradient: "from-[#9ad1c2]/25 to-[#8fb8de]/15 border-[#9ad1c2]/35",
  },
  "[sticker:not-alone]": {
    emoji: "🕯️",
    title: "You are not alone",
    subtitle: "I'm right here sitting with you in the quiet.",
    gradient: "from-[#f2c68a]/25 to-[#e5988b]/15 border-[#f2c68a]/35",
  },
  "[sticker:sunshine]": {
    emoji: "🌅",
    title: "Tomorrow is a fresh page",
    subtitle: "Even the longest night eventually softens into morning.",
    gradient: "from-[#e0936d]/25 to-[#d4a5c9]/15 border-[#e0936d]/35",
  },
};

function timeAgo(iso: string): string {
  const diffSec = Math.max(
    1,
    Math.floor((Date.now() - new Date(iso).getTime()) / 1000)
  );
  if (diffSec < 60) return "just now";
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

export function SanctuaryApp() {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [blockedReason, setBlockedReason] = useState<string | null>(null);

  const [tab, setTab] = useState<"home" | "feed" | "write" | "messages">(
    "home"
  );
  const [showAuth, setShowAuth] = useState(false);
  const [showCrisis, setShowCrisis] = useState(false);
  const [crisisFromNudge, setCrisisFromNudge] = useState(false);
  const [strikeMessage, setStrikeMessage] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // PWA Install & OS Notification state
  const [installPrompt, setInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isIosInstallable, setIsIosInstallable] = useState(false);
  const [showIosGuide, setShowIosGuide] = useState(false);
  const [isStandalone, setIsStandalone] = useState(false);

  // Notifications state
  const [notificationsEnabled, setNotificationsEnabled] = useState(true);
  const [warmAlert, setWarmAlert] = useState<{
    title: string;
    threadId: string;
  } | null>(null);
  const [hasUnread, setHasUnread] = useState(false);
  const knownThreadSnapshotsRef = useRef<Map<string, string> | null>(null);

  // Feed state
  const [posts, setPosts] = useState<FeedPost[]>([]);
  const [feedLoading, setFeedLoading] = useState(true);
  const [selectedTag, setSelectedTag] = useState("");
  const [needsListener, setNeedsListener] = useState(false);
  const [mineOnly, setMineOnly] = useState(false);
  const [burstPostId, setBurstPostId] = useState<string | null>(null);

  // Reach Out modal state
  const [reachOutPost, setReachOutPost] = useState<FeedPost | null>(null);
  const [reachOutText, setReachOutText] = useState("");
  const [reachOutSending, setReachOutSending] = useState(false);

  // Write form state
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [mood, setMood] = useState("heavy");
  const [tags, setTags] = useState<string[]>([]);
  const [allowReplies, setAllowReplies] = useState(true);
  const [postSubmitting, setPostSubmitting] = useState(false);

  // Messages state
  const [threads, setThreads] = useState<ThreadSummary[]>([]);
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [activeThread, setActiveThread] = useState<ThreadDetail | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState("");
  const [chatSending, setChatSending] = useState(false);
  const [showPicker, setShowPicker] = useState(false);
  const [confirmBlockThreadId, setConfirmBlockThreadId] = useState<
    string | null
  >(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("omc_notifications_enabled");
      if (saved !== null) {
        setNotificationsEnabled(saved === "true");
      }
    } catch {
      // ignore storage errors
    }

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }

    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      Boolean((navigator as { standalone?: boolean }).standalone);
    setIsStandalone(standalone);

    const ua = navigator.userAgent.toLowerCase();
    const isIos = /iphone|ipad|ipod/.test(ua);
    if (isIos && !standalone) {
      setIsIosInstallable(true);
    }

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
    };
  }, []);

  async function handleInstallApp() {
    if (installPrompt) {
      await installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      if (choice.outcome === "accepted") {
        setInstallPrompt(null);
        showToast("Off My Chest installed! You can open it like an app.");
      }
    } else if (isIosInstallable) {
      setShowIosGuide(true);
    }
  }

  function showOsNotification(title: string, bodyText: string) {
    if (typeof window === "undefined" || !("Notification" in window)) return;
    if (Notification.permission !== "granted") return;

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.ready
        .then((reg) => {
          reg.showNotification(title, {
            body: bodyText,
            icon: "/icon.svg",
            badge: "/icon.svg",
          });
        })
        .catch(() => {
          new Notification(title, { body: bodyText, icon: "/icon.svg" });
        });
    } else {
      new Notification(title, { body: bodyText, icon: "/icon.svg" });
    }
  }

  async function toggleNotifications() {
    const next = !notificationsEnabled;
    if (
      next &&
      typeof window !== "undefined" &&
      "Notification" in window &&
      Notification.permission === "default"
    ) {
      await Notification.requestPermission();
    }

    setNotificationsEnabled(next);
    try {
      localStorage.setItem("omc_notifications_enabled", String(next));
    } catch {
      // ignore
    }
    showToast(
      next
        ? "Warm support notifications turned on."
        : "Support notifications paused."
    );
  }

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  }

  const loadMe = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me");
      const data = await res.json();
      if (res.status === 403 && data.ipBlocked) {
        setBlockedReason(
          "Your IP address has been permanently blocked from Off My Chest."
        );
        return;
      }
      setUser(data.user ?? null);
    } finally {
      setAuthLoading(false);
    }
  }, []);

  const loadPosts = useCallback(
    async (silent = false) => {
      if (!silent) setFeedLoading(true);
      try {
        const params = new URLSearchParams();
        if (selectedTag) params.set("tag", selectedTag);
        if (needsListener) params.set("needsListener", "1");
        if (mineOnly) params.set("mine", "1");

        const res = await fetch(`/api/posts?${params.toString()}`);
        const data = await res.json();
        if (res.status === 403 && data.ipBlocked) {
          setBlockedReason(data.error);
          return;
        }
        setPosts(data.posts ?? []);
      } finally {
        if (!silent) setFeedLoading(false);
      }
    },
    [selectedTag, needsListener, mineOnly]
  );

  const loadThreads = useCallback(async () => {
    if (!user) return;
    const res = await fetch("/api/threads");
    if (!res.ok) return;
    const data = await res.json();
    const incoming: ThreadSummary[] = data.threads ?? [];
    setThreads(incoming);

    const prevMap = knownThreadSnapshotsRef.current;
    const nextMap = new Map<string, string>();
    for (const t of incoming) {
      nextMap.set(t.id, `${t.status}:${t.lastMessageAt}`);
    }

    if (prevMap !== null) {
      for (const t of incoming) {
        if (t.status === "blocked") continue;
        const prevSig = prevMap.get(t.id);
        const curSig = nextMap.get(t.id);
        if (!prevSig && t.role === "author") {
          setHasUnread(true);
          if (notificationsEnabled) {
            const msg = "Someone gentle just reached out to listen to you 🤍";
            setWarmAlert({
              title: msg,
              threadId: t.id,
            });
            showOsNotification("Off My Chest", msg);
          }
          break;
        } else if (
          prevSig &&
          curSig &&
          prevSig !== curSig &&
          (tab !== "messages" || activeThreadId !== t.id)
        ) {
          setHasUnread(true);
          if (notificationsEnabled) {
            const msg =
              t.role === "author"
                ? "You received a warm message from a listener 🤍"
                : `New message from ${t.displayName}`;
            setWarmAlert({
              title: msg,
              threadId: t.id,
            });
            showOsNotification("Off My Chest", msg);
          }
          break;
        }
      }
    }
    knownThreadSnapshotsRef.current = nextMap;
  }, [user, notificationsEnabled, tab, activeThreadId]);

  const loadActiveThread = useCallback(async (threadId: string) => {
    const res = await fetch(`/api/threads/${threadId}`);
    if (res.ok) {
      const data = await res.json();
      setActiveThread(data.thread);
      setMessages(data.messages ?? []);
    }
  }, []);

  useEffect(() => {
    loadMe();
  }, [loadMe]);

  useEffect(() => {
    loadPosts(false);
  }, [loadPosts, user]);

  // Silent background polling on Feed so new posts/likes appear without refreshing
  useEffect(() => {
    if (tab !== "feed") return;
    const timer = setInterval(() => {
      loadPosts(true);
    }, 6000);
    return () => clearInterval(timer);
  }, [tab, loadPosts]);

  // Global background polling for Threads & Warm Notifications
  useEffect(() => {
    if (!user) {
      setThreads([]);
      setActiveThreadId(null);
      setActiveThread(null);
      knownThreadSnapshotsRef.current = null;
      return;
    }
    loadThreads();
    const timer = setInterval(() => {
      loadThreads();
    }, 3000);
    return () => clearInterval(timer);
  }, [user, loadThreads]);

  // Fast 2-second live polling inside active chat
  useEffect(() => {
    if (!activeThreadId || tab !== "messages") return;
    loadActiveThread(activeThreadId);
    const timer = setInterval(() => {
      loadActiveThread(activeThreadId);
    }, 2000);
    return () => clearInterval(timer);
  }, [activeThreadId, tab, loadActiveThread]);

  if (blockedReason) {
    return <BlockedScreen reason={blockedReason} />;
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
    setTab("home");
    showToast("Signed out safely.");
  }

  async function handleEmpathy(postId: string) {
    if (!user) {
      setShowAuth(true);
      return;
    }

    // Optimistic UI update + heart burst effect
    const target = posts.find((p) => p.id === postId);
    if (target && !target.hasReacted) {
      setBurstPostId(postId);
      setTimeout(() => setBurstPostId((cur) => (cur === postId ? null : cur)), 750);
    }

    setPosts((prev) =>
      prev.map((p) =>
        p.id === postId
          ? {
              ...p,
              hasReacted: !p.hasReacted,
              empathyCount: p.hasReacted
                ? Math.max(0, p.empathyCount - 1)
                : p.empathyCount + 1,
            }
          : p
      )
    );

    const res = await fetch(`/api/posts/${postId}/empathy`, { method: "POST" });
    if (res.ok) {
      const data = await res.json();
      setPosts((prev) =>
        prev.map((p) =>
          p.id === postId
            ? {
                ...p,
                hasReacted: data.hasReacted,
                empathyCount: data.empathyCount,
              }
            : p
        )
      );
    }
  }

  async function handleDeletePost(postId: string) {
    setPosts((prev) => prev.filter((p) => p.id !== postId));
    const res = await fetch(`/api/posts/${postId}`, { method: "DELETE" });
    if (res.ok) {
      showToast("Your post has been removed.");
    }
  }

  async function handleReport(targetType: "post" | "thread", targetId: string) {
    if (!user) {
      setShowAuth(true);
      return;
    }
    const res = await fetch("/api/reports", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        targetType,
        targetId,
        reason: "User reported unsafe or harmful content",
      }),
    });
    if (res.ok) {
      showToast("Thank you for keeping this space safe. Report submitted.");
    }
  }

  async function handleCreatePost(e: React.FormEvent) {
    e.preventDefault();
    if (!user) {
      setShowAuth(true);
      return;
    }
    setPostSubmitting(true);
    try {
      const res = await fetch("/api/posts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, body, mood, tags, allowReplies }),
      });
      const data = await res.json();
      if (res.status === 403 && data.ipBlocked) {
        setBlockedReason(data.error);
        return;
      }
      if (res.status === 422 && data.code === "HATE_STRIKE_1") {
        setStrikeMessage(data.error);
        return;
      }
      if (!res.ok) {
        showToast(data.error || "Could not publish post.");
        return;
      }
      setTitle("");
      setBody("");
      setTags([]);
      setAllowReplies(true);
      setPosts((prev) => [data.post, ...prev]);
      setTab("feed");
      showToast("Shared anonymously. You are not alone.");
      if (data.crisisNudge) {
        setCrisisFromNudge(true);
        setShowCrisis(true);
      }
    } finally {
      setPostSubmitting(false);
    }
  }

  async function handleReachOutSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!reachOutPost) return;
    setReachOutSending(true);
    try {
      const res = await fetch("/api/threads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          postId: reachOutPost.id,
          message: reachOutText,
        }),
      });
      const data = await res.json();
      if (res.status === 403 && data.ipBlocked) {
        setReachOutPost(null);
        setBlockedReason(data.error);
        return;
      }
      if (res.status === 422 && data.code === "HATE_STRIKE_1") {
        setReachOutPost(null);
        setStrikeMessage(data.error);
        return;
      }
      if (!res.ok) {
        showToast(data.error || "Could not send message.");
        return;
      }
      setReachOutPost(null);
      setReachOutText("");
      await loadThreads();
      await loadPosts(true);
      setActiveThreadId(data.threadId);
      setTab("messages");
      showToast("Anonymous support message sent.");
    } finally {
      setReachOutSending(false);
    }
  }

  async function sendChatPayload(textToSend: string) {
    if (!activeThreadId || !textToSend.trim()) return;
    setChatSending(true);
    try {
      const res = await fetch(`/api/threads/${activeThreadId}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body: textToSend }),
      });
      const data = await res.json();
      if (res.status === 403 && data.ipBlocked) {
        setBlockedReason(data.error);
        return;
      }
      if (res.status === 422 && data.code === "HATE_STRIKE_1") {
        setStrikeMessage(data.error);
        return;
      }
      if (!res.ok) {
        showToast(data.error || "Could not send message.");
        return;
      }
      if (textToSend === chatInput) {
        setChatInput("");
      }
      setShowPicker(false);
      setMessages((prev) => [...prev, data.message]);
      loadThreads();
    } finally {
      setChatSending(false);
    }
  }

  async function handleSendChatMessage(e: React.FormEvent) {
    e.preventDefault();
    await sendChatPayload(chatInput);
  }

  async function handleConnectAction(
    action: "request" | "accept" | "decline" | "close" | "block" | "unblock",
    targetThreadId?: string
  ) {
    const id = targetThreadId ?? activeThreadId;
    if (!id) return;
    const res = await fetch(`/api/threads/${id}/connect`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    });
    if (res.ok) {
      await loadThreads();
      if (id === activeThreadId) {
        if (action === "block") {
          setActiveThreadId(null);
          setActiveThread(null);
        } else {
          await loadActiveThread(id);
        }
      }
      if (action === "request") {
        showToast(
          "Connection request sent. Profiles stay hidden unless they accept."
        );
      } else if (action === "accept") {
        showToast("You are now connected! Profiles are visible to each other.");
      } else if (action === "block") {
        setConfirmBlockThreadId(null);
        showToast("Listener blocked. You can unblock them anytime in Messages.");
      } else if (action === "unblock") {
        setActiveThreadId(id);
        showToast("Listener unblocked.");
      }
    }
  }

  const anonymousThreads = threads.filter(
    (t) => t.status !== "connected" && t.status !== "blocked"
  );
  const connectedThreads = threads.filter((t) => t.status === "connected");
  const blockedThreads = threads.filter((t) => t.status === "blocked");

  function renderMessageBody(text: string) {
    const sticker = COMFORT_STICKERS[text.trim()];
    if (sticker) {
      return (
        <div
          className={`sticker-gentle-float rounded-2xl border bg-gradient-to-br p-3.5 text-center ${sticker.gradient}`}
        >
          <div className="text-3xl">{sticker.emoji}</div>
          <div className="font-editorial mt-1.5 text-lg font-medium text-[#fbf5ef]">
            {sticker.title}
          </div>
          <div className="mt-0.5 text-xs text-[#dfd3ca]">
            {sticker.subtitle}
          </div>
        </div>
      );
    }
    return <p className="whitespace-pre-wrap">{text}</p>;
  }

  return (
    <div className="flex min-h-screen flex-col">
      {/* Warm Header */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#120e16]/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <button
            onClick={() => setTab("home")}
            className="flex items-center gap-2.5 text-left"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-2xl bg-[#e8998d]/15 text-[#f4b6ac]">
              <svg
                className="h-5 w-5"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={1.8}
                  d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z"
                />
              </svg>
            </div>
            <div>
              <span className="font-editorial block text-xl font-medium tracking-tight text-[#fbf5ef]">
                Off My Chest
              </span>
              <span className="font-handwritten block text-sm leading-none text-[#e5988b]">
                you are safe here
              </span>
            </div>
          </button>

          <nav className="flex items-center gap-1 rounded-2xl bg-[#1a1421] p-1 text-xs sm:text-sm">
            <button
              onClick={() => setTab("home")}
              className={`rounded-xl px-3 py-1.5 font-medium transition ${
                tab === "home"
                  ? "bg-[#e8998d]/20 text-[#f9c6be]"
                  : "text-[#b8a9a0] hover:text-white"
              }`}
            >
              Home
            </button>
            <button
              onClick={() => setTab("feed")}
              className={`rounded-xl px-3 py-1.5 font-medium transition ${
                tab === "feed"
                  ? "bg-[#e8998d]/20 text-[#f9c6be]"
                  : "text-[#b8a9a0] hover:text-white"
              }`}
            >
              Read & Listen
            </button>
            <button
              onClick={() => {
                if (!user) {
                  setShowAuth(true);
                } else {
                  setTab("write");
                }
              }}
              className={`rounded-xl px-3 py-1.5 font-medium transition ${
                tab === "write"
                  ? "bg-[#e8998d]/20 text-[#f9c6be]"
                  : "text-[#b8a9a0] hover:text-white"
              }`}
            >
              Write
            </button>
            <button
              onClick={() => {
                if (!user) {
                  setShowAuth(true);
                } else {
                  setHasUnread(false);
                  setWarmAlert(null);
                  setTab("messages");
                }
              }}
              className={`relative flex items-center gap-1.5 rounded-xl px-3 py-1.5 font-medium transition ${
                tab === "messages"
                  ? "bg-[#e8998d]/20 text-[#f9c6be]"
                  : "text-[#b8a9a0] hover:text-white"
              }`}
            >
              Messages
              {anonymousThreads.length + connectedThreads.length > 0 && (
                <span className="rounded-full bg-[#e8998d]/25 px-1.5 py-0.5 text-[10px] text-[#fbd2cb]">
                  {anonymousThreads.length + connectedThreads.length}
                </span>
              )}
              {hasUnread && (
                <span className="h-2 w-2 rounded-full bg-[#f2c68a] shadow-[0_0_8px_#f2c68a]" />
              )}
            </button>
          </nav>

          <div className="flex items-center gap-2">
            {!isStandalone && (installPrompt || isIosInstallable) && (
              <button
                onClick={handleInstallApp}
                className="rounded-xl border border-[#e8998d]/35 bg-[#e8998d]/10 px-2.5 py-1.5 text-xs font-medium text-[#f4b6ac] transition hover:bg-[#e8998d]/20"
              >
                + Install App
              </button>
            )}

            {user && (
              <button
                onClick={toggleNotifications}
                title={
                  notificationsEnabled
                    ? "Warm support notifications are ON (click to pause)"
                    : "Support notifications are OFF (click to turn on)"
                }
                className={`rounded-xl border px-2.5 py-1.5 text-xs transition ${
                  notificationsEnabled
                    ? "border-[#f2c68a]/35 bg-[#f2c68a]/10 text-[#f2c68a]"
                    : "border-white/10 bg-white/5 text-[#8e7d75]"
                }`}
              >
                {notificationsEnabled ? "🔔 Alerts On" : "🔕 Alerts Off"}
              </button>
            )}

            <button
              onClick={() => {
                setCrisisFromNudge(false);
                setShowCrisis(true);
              }}
              className="rounded-xl border border-[#9ad1c2]/35 bg-[#9ad1c2]/10 px-3 py-1.5 text-xs font-medium text-[#9ad1c2] transition hover:bg-[#9ad1c2]/20"
            >
              Need Urgent Help?
            </button>

            {authLoading ? null : user ? (
              <div className="flex items-center gap-2">
                <span
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#1a1421] px-2.5 py-1.5 text-xs text-[#f5ede6]"
                  title="Your pen name is hidden on posts until you choose to connect"
                >
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: user.avatar_color }}
                  />
                  {user.pen_name}
                </span>
                <button
                  onClick={handleLogout}
                  className="rounded-lg px-2 py-1.5 text-xs text-[#b8a9a0] hover:bg-white/5 hover:text-white"
                >
                  Sign out
                </button>
              </div>
            ) : (
              <button
                onClick={() => setShowAuth(true)}
                className="rounded-xl bg-gradient-to-r from-[#d97d70] to-[#e0936d] px-3.5 py-1.5 text-xs font-semibold text-[#180f12] transition hover:brightness-105"
              >
                Join Anonymously
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Warm Support Notification Card */}
      {warmAlert && (
        <div className="fixed bottom-5 left-5 z-40 flex max-w-sm items-center gap-3 rounded-2xl border border-[#f2c68a]/35 bg-[#1e1726] p-4 shadow-2xl">
          <div className="text-xl">🕊️</div>
          <div className="flex-1 text-xs leading-relaxed text-[#fbf5ef]">
            {warmAlert.title}
          </div>
          <button
            onClick={() => {
              setActiveThreadId(warmAlert.threadId);
              setWarmAlert(null);
              setHasUnread(false);
              setTab("messages");
            }}
            className="rounded-xl bg-[#f2c68a] px-3 py-1.5 text-xs font-semibold text-[#1a130b] transition hover:brightness-105"
          >
            Read
          </button>
          <button
            onClick={() => setWarmAlert(null)}
            className="text-xs text-[#8e7d75] hover:text-white"
          >
            ✕
          </button>
        </div>
      )}

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-40 rounded-2xl border border-[#e8998d]/30 bg-[#1e1726] px-4 py-2.5 text-sm text-[#fbf5ef] shadow-xl">
          {toast}
        </div>
      )}

      {/* Main Content */}
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6">
        {tab === "home" && (
          <LandingView
            onStartWriting={() => {
              if (!user) {
                setShowAuth(true);
              } else {
                setTab("write");
              }
            }}
            onStartListening={() => setTab("feed")}
            onOpenCrisis={() => {
              setCrisisFromNudge(false);
              setShowCrisis(true);
            }}
          />
        )}

        {tab === "feed" && (
          <div className="space-y-5">
            {/* Warm Feed Header */}
            <div className="rounded-3xl border border-[#e8998d]/20 bg-gradient-to-br from-[#1d1624] to-[#16111c] p-6">
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <div>
                  <h2 className="font-editorial text-2xl font-medium text-[#fbf5ef] sm:text-3xl">
                    Quiet voices, waiting to be heard.
                  </h2>
                  <p className="mt-1 max-w-2xl text-sm text-[#cbbdb3]">
                    Read gently. If someone&apos;s words touch your heart, send
                    them a kind message—anonymously, with no pressure.
                  </p>
                </div>
                <button
                  onClick={() => (user ? setTab("write") : setShowAuth(true))}
                  className="uiverse-warm-btn shrink-0 rounded-2xl bg-gradient-to-r from-[#d97d70] to-[#e0936d] px-5 py-2.5 text-sm font-semibold text-[#180f12]"
                >
                  Write Anonymously
                </button>
              </div>
            </div>

            {/* Filters */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => {
                  setSelectedTag("");
                  setNeedsListener(false);
                  setMineOnly(false);
                }}
                className={`rounded-full px-3.5 py-1 text-xs font-medium transition ${
                  !selectedTag && !needsListener && !mineOnly
                    ? "bg-[#d97d70] text-[#180f12]"
                    : "border border-white/10 bg-[#1a1421] text-[#cbbdb3] hover:border-white/20"
                }`}
              >
                All Stories
              </button>
              <button
                onClick={() => setNeedsListener((v) => !v)}
                className={`rounded-full px-3.5 py-1 text-xs font-medium transition ${
                  needsListener
                    ? "bg-[#9ad1c2] text-[#111917]"
                    : "border border-white/10 bg-[#1a1421] text-[#cbbdb3] hover:border-white/20"
                }`}
              >
                Needs a Listener (0 replies)
              </button>
              {user && (
                <button
                  onClick={() => setMineOnly((v) => !v)}
                  className={`rounded-full px-3.5 py-1 text-xs font-medium transition ${
                    mineOnly
                      ? "bg-[#f4c486] text-[#1a130b]"
                      : "border border-white/10 bg-[#1a1421] text-[#cbbdb3] hover:border-white/20"
                  }`}
                >
                  My Posts
                </button>
              )}
              <div className="h-4 w-px bg-white/10" />
              {TAG_OPTIONS.slice(0, 6).map((t) => (
                <button
                  key={t}
                  onClick={() => setSelectedTag((prev) => (prev === t ? "" : t))}
                  className={`rounded-full px-3 py-1 text-xs transition ${
                    selectedTag === t
                      ? "bg-[#e8998d]/20 text-[#fbd2cb] ring-1 ring-[#e8998d]/45"
                      : "border border-white/10 bg-[#1a1421]/70 text-[#a99990] hover:text-[#f5ede6]"
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>

            {/* Posts List */}
            {feedLoading ? (
              <div className="py-14 text-center">
                <div className="uiverse-breathing-loader" />
                <p className="mt-4 text-sm text-[#b8a9a0]">
                  Take a slow breath... opening the room gently
                </p>
              </div>
            ) : posts.length === 0 ? (
              <div className="rounded-3xl border border-white/10 bg-[#1a1421] p-10 text-center">
                <p className="text-sm text-[#cbbdb3]">
                  No stories match this filter right now.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {posts.map((post) => (
                  <article
                    key={post.id}
                    className="uiverse-letter-card rounded-3xl border border-white/10 bg-[#1a1421]/90 p-5 sm:p-6"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#a99990]">
                      <div className="flex items-center gap-2">
                        <span className="inline-block h-2 w-2 rounded-full bg-[#e8998d]" />
                        <span>
                          Someone feeling{" "}
                          <span className="text-[#f5ede6]">{post.mood}</span>
                        </span>
                        <span>·</span>
                        <span>{timeAgo(post.createdAt)}</span>
                        {post.isMine && (
                          <span className="rounded-full bg-[#f4c486]/15 px-2 py-0.5 text-[10px] text-[#f4c486]">
                            Your post
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        {post.isMine ? (
                          <button
                            onClick={() => handleDeletePost(post.id)}
                            className="text-[#9c8c83] hover:text-rose-300"
                          >
                            Delete
                          </button>
                        ) : (
                          <button
                            onClick={() => handleReport("post", post.id)}
                            className="text-[#9c8c83] hover:text-[#f4c486]"
                          >
                            Report
                          </button>
                        )}
                      </div>
                    </div>

                    {post.title && (
                      <h3 className="font-editorial mt-3 text-2xl font-medium text-[#fbf5ef]">
                        {post.title}
                      </h3>
                    )}
                    <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-[#dfd3ca]">
                      {post.body}
                    </p>

                    {post.tags.length > 0 && (
                      <div className="mt-3.5 flex flex-wrap gap-1.5">
                        {post.tags.map((tag) => (
                          <span
                            key={tag}
                            className="rounded-full bg-white/5 px-2.5 py-0.5 text-[11px] text-[#cbbdb3]"
                          >
                            #{tag}
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-3.5">
                      <button
                        onClick={() => handleEmpathy(post.id)}
                        className={`relative inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-medium transition ${
                          post.hasReacted
                            ? "uiverse-heart-active bg-[#e8998d]/20 text-[#fbd2cb] ring-1 ring-[#e8998d]/40"
                            : "bg-white/5 text-[#cbbdb3] hover:bg-white/10"
                        }`}
                      >
                        {burstPostId === post.id && (
                          <>
                            <span className="heart-burst-particle left-2 -top-1">
                              ♥
                            </span>
                            <span
                              className="heart-burst-particle left-6 -top-2"
                              style={{ animationDelay: "0.08s" }}
                            >
                              🤍
                            </span>
                            <span
                              className="heart-burst-particle left-10 -top-1"
                              style={{ animationDelay: "0.15s" }}
                            >
                              ♥
                            </span>
                          </>
                        )}
                        <span className="heart-icon">♥</span>
                        <span>I hear you</span>
                        {post.empathyCount > 0 && (
                          <span className="text-[#b8a9a0]">
                            · {post.empathyCount}
                          </span>
                        )}
                      </button>

                      {post.isMine ? (
                        <span className="text-xs text-[#b8a9a0]">
                          {post.replyCount}{" "}
                          {post.replyCount === 1 ? "listener" : "listeners"}{" "}
                          reached out
                        </span>
                      ) : !post.allowReplies ? (
                        <span className="text-xs text-[#8e7d75]">
                          Vent only · replies turned off
                        </span>
                      ) : post.myThreadId ? (
                        <button
                          onClick={() => {
                            setActiveThreadId(post.myThreadId);
                            setTab("messages");
                          }}
                          className="rounded-xl bg-[#9ad1c2]/15 px-3.5 py-1.5 text-xs font-medium text-[#9ad1c2] ring-1 ring-[#9ad1c2]/30 hover:bg-[#9ad1c2]/25"
                        >
                          Continue Support Chat →
                        </button>
                      ) : (
                        <button
                          onClick={() => {
                            if (!user) {
                              setShowAuth(true);
                            } else {
                              setReachOutPost(post);
                            }
                          }}
                          className="rounded-xl bg-gradient-to-r from-[#d97d70] to-[#e0936d] px-4 py-1.5 text-xs font-semibold text-[#180f12] transition hover:brightness-105"
                        >
                          Reach Out & Listen
                        </button>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === "write" && (
          <div className="mx-auto max-w-2xl rounded-3xl border border-white/10 bg-[#1a1421]/95 p-6 sm:p-8">
            <h2 className="font-editorial text-3xl font-medium text-[#fbf5ef]">
              Get It Off Your Chest
            </h2>
            <p className="mt-1.5 text-sm text-[#cbbdb3]">
              Take your time. Nobody knows your name here, and you don&apos;t
              have to edit your feelings to make them neat.
            </p>

            <form onSubmit={handleCreatePost} className="mt-6 space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#dfd3ca]">
                  How does your heart feel right now?
                </label>
                <div className="flex flex-wrap gap-2">
                  {MOODS.map((m) => (
                    <button
                      type="button"
                      key={m.id}
                      onClick={() => setMood(m.id)}
                      className={`rounded-xl px-3.5 py-1.5 text-xs font-medium transition ${
                        mood === m.id
                          ? "bg-[#d97d70] text-[#180f12]"
                          : "border border-white/10 bg-[#120e16] text-[#cbbdb3] hover:border-white/25"
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#dfd3ca]">
                  Title <span className="text-[#8e7d75]">(optional)</span>
                </label>
                <input
                  type="text"
                  maxLength={120}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="A few words about what's weighing on you..."
                  className="w-full rounded-xl border border-white/10 bg-[#120e16] px-3.5 py-2.5 text-sm text-[#fbf5ef] placeholder-[#786862] focus:border-[#e8998d]/60 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#dfd3ca]">
                  What&apos;s going on?
                </label>
                <textarea
                  required
                  rows={6}
                  maxLength={4000}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  placeholder="Let it all out. You are safe and unseen here..."
                  className="w-full rounded-xl border border-white/10 bg-[#120e16] px-3.5 py-3 text-sm leading-relaxed text-[#fbf5ef] placeholder-[#786862] focus:border-[#e8998d]/60 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#dfd3ca]">
                  Topics <span className="text-[#8e7d75]">(up to 3)</span>
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {TAG_OPTIONS.map((t) => {
                    const active = tags.includes(t);
                    return (
                      <button
                        type="button"
                        key={t}
                        onClick={() => {
                          if (active) {
                            setTags(tags.filter((x) => x !== t));
                          } else if (tags.length < 3) {
                            setTags([...tags, t]);
                          }
                        }}
                        className={`rounded-full px-3 py-1 text-xs transition ${
                          active
                            ? "bg-[#e8998d]/20 text-[#fbd2cb] ring-1 ring-[#e8998d]/45"
                            : "border border-white/10 bg-[#120e16] text-[#a99990] hover:text-[#f5ede6]"
                        }`}
                      >
                        {t}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-between rounded-2xl border border-white/10 bg-[#120e16]/70 p-4">
                <div>
                  <div className="text-sm font-medium text-[#fbf5ef]">
                    Allow listeners to message me anonymously
                  </div>
                  <div className="text-xs text-[#a99990]">
                    Turn off if you just want to vent without receiving replies.
                  </div>
                </div>
                <label className="uiverse-switch">
                  <input
                    type="checkbox"
                    checked={allowReplies}
                    onChange={(e) => setAllowReplies(e.target.checked)}
                  />
                  <span className="uiverse-slider" />
                </label>
              </div>

              <button
                type="submit"
                disabled={postSubmitting}
                className="uiverse-warm-btn w-full rounded-2xl bg-gradient-to-r from-[#d97d70] to-[#e0936d] px-4 py-3 text-sm font-semibold text-[#180f12] disabled:opacity-50"
              >
                {postSubmitting ? "Sharing safely..." : "Post Anonymously"}
              </button>
            </form>
          </div>
        )}

        {tab === "messages" && (
          <div className="grid min-h-[540px] gap-4 md:grid-cols-[300px_1fr]">
            {/* Thread List */}
            <aside className="rounded-3xl border border-white/10 bg-[#1a1421] p-3.5">
              <div className="mb-3 px-2 text-xs font-semibold uppercase tracking-wider text-[#e8998d]">
                Anonymous Support ({anonymousThreads.length})
              </div>
              {anonymousThreads.length === 0 ? (
                <p className="px-2 pb-4 text-xs text-[#8e7d75]">
                  No anonymous chats yet. Reach out to someone on the feed or
                  share a post.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {anonymousThreads.map((t) => (
                    <button
                      key={t.id}
                      onClick={() => setActiveThreadId(t.id)}
                      className={`w-full rounded-2xl p-2.5 text-left transition ${
                        activeThreadId === t.id
                          ? "bg-[#e8998d]/15 ring-1 ring-[#e8998d]/40"
                          : "hover:bg-white/5"
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-[#fbf5ef]">
                          {t.displayName}
                        </span>
                        <span className="text-[10px] text-[#b8a9a0]">
                          {t.role === "author"
                            ? "Listening to you"
                            : "You're helping"}
                        </span>
                      </div>
                      <div className="mt-0.5 truncate text-[11px] text-[#f4b6ac]">
                        Re: {t.postTitle}
                      </div>
                      {t.lastMessage && (
                        <div className="mt-1 truncate text-xs text-[#a99990]">
                          {COMFORT_STICKERS[t.lastMessage]
                            ? COMFORT_STICKERS[t.lastMessage].title
                            : t.lastMessage}
                        </div>
                      )}
                    </button>
                  ))}
                </div>
              )}

              <div className="mb-2 mt-5 border-t border-white/10 px-2 pt-4 text-xs font-semibold uppercase tracking-wider text-[#9ad1c2]">
                Connected Friends ({connectedThreads.length})
              </div>
              {connectedThreads.length === 0 ? (
                <p className="px-2 text-xs text-[#8e7d75]">
                  When a post author chooses to connect and you accept, your
                  profiles appear here.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {connectedThreads.map((t) => (
                    <button
                      key={t.id}
                      onClick={() => setActiveThreadId(t.id)}
                      className={`w-full rounded-2xl p-2.5 text-left transition ${
                        activeThreadId === t.id
                          ? "bg-[#9ad1c2]/15 ring-1 ring-[#9ad1c2]/40"
                          : "hover:bg-white/5"
                      }`}
                    >
                      <div className="flex items-center gap-2 text-xs font-medium text-[#fbf5ef]">
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{
                            backgroundColor:
                              t.otherProfile?.avatar_color ?? "#9ad1c2",
                          }}
                        />
                        {t.displayName}
                      </div>
                      {t.lastMessage && (
                        <div className="mt-1 truncate text-xs text-[#a99990]">
                          {COMFORT_STICKERS[t.lastMessage]
                            ? COMFORT_STICKERS[t.lastMessage].title
                            : t.lastMessage}
                        </div>
                      )}
                    </button>
                  ))}
                </div>
              )}

              {blockedThreads.length > 0 && (
                <>
                  <div className="mb-2 mt-5 border-t border-white/10 px-2 pt-4 text-xs font-semibold uppercase tracking-wider text-[#8e7d75]">
                    Blocked ({blockedThreads.length})
                  </div>
                  <div className="space-y-1.5">
                    {blockedThreads.map((t) => (
                      <div
                        key={t.id}
                        className="flex items-center justify-between rounded-2xl border border-white/5 bg-[#120e16]/70 px-3 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="truncate font-medium text-[#cbbdb3]">
                            {t.displayName}
                          </div>
                          <div className="truncate text-[10px] text-[#786862]">
                            Re: {t.postTitle}
                          </div>
                        </div>
                        <button
                          onClick={() => handleConnectAction("unblock", t.id)}
                          className="ml-2 shrink-0 rounded-lg border border-white/10 px-2.5 py-1 text-[11px] text-[#9ad1c2] hover:bg-white/5"
                        >
                          Unblock
                        </button>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </aside>

            {/* Active Conversation */}
            <section className="relative flex flex-col rounded-3xl border border-white/10 bg-[#1a1421]">
              {!activeThread ? (
                <div className="flex flex-1 items-center justify-center p-8 text-center text-sm text-[#a99990]">
                  Select a conversation on the left to read and reply.
                </div>
              ) : (
                <>
                  {/* Chat Header */}
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 p-4">
                    <div>
                      <div className="flex items-center gap-2">
                        {activeThread.otherProfile && (
                          <span
                            className="h-3 w-3 rounded-full"
                            style={{
                              backgroundColor:
                                activeThread.otherProfile.avatar_color,
                            }}
                          />
                        )}
                        <h3 className="font-editorial text-lg font-medium text-[#fbf5ef]">
                          {activeThread.displayName}
                        </h3>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-medium ${
                            activeThread.status === "connected"
                              ? "bg-[#9ad1c2]/15 text-[#9ad1c2]"
                              : "bg-white/5 text-[#cbbdb3]"
                          }`}
                        >
                          {activeThread.status === "connected"
                            ? "Connected Profile"
                            : "100% Anonymous"}
                        </span>
                      </div>
                      {activeThread.otherProfile?.bio && (
                        <p className="mt-0.5 text-xs text-[#dfd3ca]">
                          {activeThread.otherProfile.bio}
                        </p>
                      )}
                      <p className="mt-0.5 text-xs text-[#a99990]">
                        On post: &ldquo;{activeThread.postTitle}&rdquo;
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {activeThread.role === "author" &&
                        activeThread.status === "anonymous" && (
                          <button
                            onClick={() => handleConnectAction("request")}
                            className="rounded-xl bg-[#9ad1c2] px-3 py-1.5 text-xs font-semibold text-[#111917] transition hover:brightness-105"
                          >
                            Connect Profile
                          </button>
                        )}
                      {activeThread.role === "author" &&
                        activeThread.status === "connect_requested" && (
                          <span className="rounded-xl bg-[#9ad1c2]/15 px-3 py-1.5 text-xs text-[#9ad1c2]">
                            Connection Requested...
                          </span>
                        )}
                      {activeThread.role === "author" && (
                        <button
                          onClick={() =>
                            setConfirmBlockThreadId(activeThread.id)
                          }
                          className="rounded-xl border border-white/10 px-2.5 py-1.5 text-xs text-[#cbbdb3] hover:border-rose-400/50 hover:text-rose-300"
                        >
                          Block
                        </button>
                      )}
                      <button
                        onClick={() => handleReport("thread", activeThread.id)}
                        className="rounded-xl border border-white/10 px-2.5 py-1.5 text-xs text-[#a99990] hover:text-[#f4c486]"
                      >
                        Report
                      </button>
                    </div>
                  </div>

                  {/* Helper Consent Banner */}
                  {activeThread.role === "helper" &&
                    activeThread.status === "connect_requested" && (
                      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#9ad1c2]/30 bg-[#9ad1c2]/10 px-4 py-3 text-xs">
                        <span className="text-[#bce8dc]">
                          The author feels safe with you and wants to connect
                          profiles (reveal pen names & bios).
                        </span>
                        <div className="flex gap-2">
                          <button
                            onClick={() => handleConnectAction("accept")}
                            className="rounded-lg bg-[#9ad1c2] px-3 py-1 font-semibold text-[#111917] hover:brightness-105"
                          >
                            Accept & Connect
                          </button>
                          <button
                            onClick={() => handleConnectAction("decline")}
                            className="rounded-lg bg-white/10 px-3 py-1 text-[#dfd3ca] hover:bg-white/15"
                          >
                            Stay Anonymous
                          </button>
                        </div>
                      </div>
                    )}

                  {/* Messages */}
                  <div className="flex-1 space-y-3 overflow-y-auto p-4">
                    {messages.map((m) => (
                      <div
                        key={m.id}
                        className={`flex ${
                          m.isMe ? "justify-end" : "justify-start"
                        }`}
                      >
                        <div
                          className={`max-w-[80%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                            COMFORT_STICKERS[m.body.trim()]
                              ? "bg-transparent p-0"
                              : m.isMe
                                ? "bg-[#d97d70] text-[#180f12]"
                                : "bg-[#251d2e] text-[#f5ede6]"
                          }`}
                        >
                          {renderMessageBody(m.body)}
                          <div
                            className={`mt-1 text-[10px] ${
                              COMFORT_STICKERS[m.body.trim()]
                                ? "text-[#a99990]"
                                : m.isMe
                                  ? "text-[#3d201c]"
                                  : "text-[#a99990]"
                            }`}
                          >
                            {timeAgo(m.createdAt)}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Emoji & Comfort Sticker Picker */}
                  {showPicker && (
                    <div className="mx-3 mb-2 rounded-2xl border border-white/10 bg-[#120e16] p-3 shadow-xl">
                      <div className="mb-2 text-[11px] font-medium text-[#b8a9a0]">
                        Warm Emojis
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {WARM_EMOJIS.map((emoji) => (
                          <button
                            key={emoji}
                            type="button"
                            onClick={() =>
                              setChatInput((prev) => `${prev}${emoji}`)
                            }
                            className="rounded-lg bg-white/5 px-2 py-1 text-lg transition hover:scale-110 hover:bg-white/10"
                          >
                            {emoji}
                          </button>
                        ))}
                      </div>
                      <div className="mb-2 mt-3 text-[11px] font-medium text-[#b8a9a0]">
                        Comfort Stickers (tap to send)
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        {Object.entries(COMFORT_STICKERS).map(([key, s]) => (
                          <button
                            key={key}
                            type="button"
                            disabled={chatSending}
                            onClick={() => sendChatPayload(key)}
                            className={`flex items-center gap-2 rounded-xl border bg-gradient-to-br px-3 py-2 text-left text-xs transition hover:brightness-110 ${s.gradient}`}
                          >
                            <span className="text-lg">{s.emoji}</span>
                            <span className="font-medium text-[#fbf5ef]">
                              {s.title}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Chat Input */}
                  {activeThread.status === "closed" ? (
                    <div className="border-t border-white/10 p-3 text-center text-xs text-[#a99990]">
                      This conversation has been closed.
                    </div>
                  ) : (
                    <form
                      onSubmit={handleSendChatMessage}
                      className="flex gap-2 border-t border-white/10 p-3"
                    >
                      <button
                        type="button"
                        onClick={() => setShowPicker((v) => !v)}
                        title="Send warm emoji or comfort sticker"
                        className="rounded-xl border border-white/10 bg-[#120e16] px-3 py-2 text-sm text-[#f2c68a] transition hover:bg-white/5"
                      >
                        🫂
                      </button>
                      <input
                        type="text"
                        value={chatInput}
                        onChange={(e) => setChatInput(e.target.value)}
                        placeholder="Write a kind, supportive message..."
                        className="flex-1 rounded-xl border border-white/10 bg-[#120e16] px-3.5 py-2 text-sm text-[#fbf5ef] placeholder-[#786862] focus:border-[#e8998d]/60 focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={chatSending || !chatInput.trim()}
                        className="rounded-xl bg-gradient-to-r from-[#d97d70] to-[#e0936d] px-4 py-2 text-sm font-semibold text-[#180f12] transition hover:brightness-105 disabled:opacity-50"
                      >
                        Send
                      </button>
                    </form>
                  )}
                </>
              )}
            </section>
          </div>
        )}
      </main>

      {/* Block Confirmation Modal */}
      {confirmBlockThreadId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl border border-rose-400/25 bg-[#1a1421] p-6 shadow-2xl">
            <h3 className="font-editorial text-2xl font-medium text-[#fbf5ef]">
              Block this listener?
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-[#cbbdb3]">
              They will no longer be able to see or message you in this
              conversation. If you ever change your mind, you can unblock them
              anytime from the Blocked section in Messages.
            </p>
            <div className="mt-5 flex justify-end gap-2.5">
              <button
                onClick={() => setConfirmBlockThreadId(null)}
                className="rounded-xl px-4 py-2 text-sm text-[#b8a9a0] hover:bg-white/5 hover:text-white"
              >
                Cancel
              </button>
              <button
                onClick={() =>
                  handleConnectAction("block", confirmBlockThreadId)
                }
                className="rounded-xl bg-rose-500/85 px-4 py-2 text-sm font-semibold text-white transition hover:bg-rose-500"
              >
                Yes, Block Listener
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reach Out Modal */}
      {reachOutPost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-3xl border border-[#e8998d]/25 bg-[#1a1421] p-6 shadow-2xl">
            <h3 className="font-editorial text-2xl font-medium text-[#fbf5ef]">
              Reach Out Anonymously
            </h3>
            <p className="mt-1 text-xs text-[#b8a9a0]">
              Your identity stays completely hidden. They will only see you as
              an anonymous listener unless they choose to connect later.
            </p>
            <div className="mt-3 rounded-2xl border border-white/10 bg-[#120e16]/80 p-3.5 text-xs italic text-[#d7c9c0]">
              &ldquo;{reachOutPost.body.slice(0, 180)}
              {reachOutPost.body.length > 180 ? "..." : ""}&rdquo;
            </div>
            <form onSubmit={handleReachOutSubmit} className="mt-4 space-y-3">
              <textarea
                required
                rows={4}
                value={reachOutText}
                onChange={(e) => setReachOutText(e.target.value)}
                placeholder="Let them know they're heard and not alone..."
                className="w-full rounded-xl border border-white/10 bg-[#120e16] px-3.5 py-2.5 text-sm text-[#fbf5ef] placeholder-[#786862] focus:border-[#e8998d]/60 focus:outline-none"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setReachOutPost(null)}
                  className="rounded-xl px-4 py-2 text-sm text-[#b8a9a0] hover:bg-white/5 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={reachOutSending}
                  className="rounded-xl bg-gradient-to-r from-[#d97d70] to-[#e0936d] px-4 py-2 text-sm font-semibold text-[#180f12] hover:brightness-105 disabled:opacity-50"
                >
                  {reachOutSending ? "Sending..." : "Send Support"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modals */}
      <AuthModal
        open={showAuth}
        onClose={() => setShowAuth(false)}
        onSuccess={(u) => {
          setUser(u);
          showToast(`Welcome, ${u.pen_name}. Your identity is safe here.`);
        }}
        onBlocked={(reason) => {
          setShowAuth(false);
          setBlockedReason(reason);
        }}
      />

      <CrisisModal
        open={showCrisis}
        onClose={() => setShowCrisis(false)}
        fromNudge={crisisFromNudge}
      />

      <StrikeModal
        message={strikeMessage}
        onClose={() => setStrikeMessage(null)}
        onSharePainInstead={() => setTab("write")}
      />

      {showIosGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-3xl border border-[#e8998d]/25 bg-[#1a1421] p-6 shadow-2xl">
            <h3 className="font-editorial text-2xl font-medium text-[#fbf5ef]">
              Add Off My Chest as an App
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-[#cbbdb3]">
              On iPhone or iPad, tap the{" "}
              <span className="font-semibold text-white">Share</span> button at
              the bottom of Safari, then choose{" "}
              <span className="font-semibold text-[#f4b6ac]">
                Add to Home Screen
              </span>
              .
            </p>
            <button
              onClick={() => setShowIosGuide(false)}
              className="mt-5 w-full rounded-xl bg-[#d97d70] px-4 py-2 text-sm font-semibold text-[#180f12]"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
