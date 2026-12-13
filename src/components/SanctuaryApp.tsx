"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AuthModal, UserProfile } from "./AuthModal";
import { CrisisModal } from "./CrisisModal";
import { EarthGlobe, GlobePost, HoverPeekState } from "./EarthGlobe";
import { BlockedScreen, StrikeModal } from "./StrikeModal";
import { ambientAudio, IN_THE_POOL_URL } from "@/lib/ambientAudio";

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
  { id: "heavy", label: "heavy" },
  { id: "anxious", label: "anxious" },
  { id: "insecure", label: "insecure" },
  { id: "overwhelmed", label: "overwhelmed" },
  { id: "lonely", label: "lonely" },
];

const TAG_OPTIONS = [
  "Anxiety",
  "Depression",
  "Loneliness",
  "Insecurity",
  "Overthinking",
  "Heartbreak",
  "Family",
  "Burnout",
  "College",
  "Work",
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
    gradient: "from-rose-400/25 to-amber-300/15 border-rose-300/35",
  },
  "[sticker:breathe]": {
    emoji: "🌿",
    title: "Take a slow breath",
    subtitle: "Inhale gently... exhale. One moment at a time.",
    gradient: "from-teal-400/25 to-sky-300/15 border-teal-300/35",
  },
  "[sticker:not-alone]": {
    emoji: "🕯️",
    title: "You are not alone",
    subtitle: "I'm right here sitting with you in the quiet.",
    gradient: "from-amber-300/25 to-rose-300/15 border-amber-300/35",
  },
  "[sticker:sunshine]": {
    emoji: "🌅",
    title: "Tomorrow is a fresh page",
    subtitle: "Even the longest night eventually softens into morning.",
    gradient: "from-orange-300/25 to-purple-300/15 border-orange-300/35",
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

function formatLocation(post: { city?: string; country?: string }): string {
  return [post.city?.trim(), post.country?.trim()].filter(Boolean).join(", ");
}

export function SanctuaryApp() {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [blockedReason, setBlockedReason] = useState<string | null>(null);

  // Theme (Dark = Moonlight Glass default, Light = Daytime Sky)
  const [isLight, setIsLight] = useState(false);
  const [soundMuted, setSoundMuted] = useState(false);
  const soundMutedRef = useRef(false);

  // Modals & Popovers
  const [showAuth, setShowAuth] = useState(false);
  const [showCrisis, setShowCrisis] = useState(false);
  const [crisisFromNudge, setCrisisFromNudge] = useState(false);
  const [strikeMessage, setStrikeMessage] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Jar ("My Clouds" & Messages) Modal
  const [showJar, setShowJar] = useState(false);
  const [jarTab, setJarTab] = useState<"messages" | "mine" | "felt">(
    "messages"
  );

  // PWA & OS Notifications
  const [installPrompt, setInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isIosInstallable, setIsIosInstallable] = useState(false);
  const [showIosGuide, setShowIosGuide] = useState(false);
  const [isStandalone, setIsStandalone] = useState(false);
  const [notificationsEnabled, setNotificationsEnabled] = useState(true);
  const [warmAlert, setWarmAlert] = useState<{
    title: string;
    threadId: string;
  } | null>(null);
  const [hasUnread, setHasUnread] = useState(false);
  const knownThreadSnapshotsRef = useRef<Map<string, string> | null>(null);

  // Globe & Posts state
  const [posts, setPosts] = useState<GlobePost[]>([]);
  const [selectedPost, setSelectedPost] = useState<GlobePost | null>(null);
  const [flyTrigger, setFlyTrigger] = useState(0);
  const [diceSpin, setDiceSpin] = useState(false);
  const [positiveSpin, setPositiveSpin] = useState(false);
  const [skyTab, setSkyTab] = useState<"thoughts" | "positives">("thoughts");
  const [showCoach, setShowCoach] = useState(true);
  const [coachAnchor, setCoachAnchor] = useState<{ x: number; y: number } | null>(
    null
  );
  const [hoverPeek, setHoverPeek] = useState<HoverPeekState | null>(null);
  const [burstPostId, setBurstPostId] = useState<string | null>(null);

  // Bottom Dock Composer state
  const [draftText, setDraftText] = useState("");
  const [draftMood, setDraftMood] = useState("heavy");
  const [draftTags, setDraftTags] = useState<string[]>([]);
  const [allowReplies, setAllowReplies] = useState(true);
  const [showComposerOptions, setShowComposerOptions] = useState(false);
  const [postSubmitting, setPostSubmitting] = useState(false);

  // Reach Out modal
  const [reachOutPost, setReachOutPost] = useState<GlobePost | null>(null);
  const [reachOutText, setReachOutText] = useState("");
  const [reachOutSending, setReachOutSending] = useState(false);

  // Messages & Chat state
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
    document.documentElement.classList.toggle("light", isLight);
  }, [isLight]);

  // Start soft "in the pool" YouTube loop on first interaction unless muted
  useEffect(() => {
    let savedMuted = false;
    try {
      savedMuted = localStorage.getItem("omc_sound_muted") === "true";
      setSoundMuted(savedMuted);
      soundMutedRef.current = savedMuted;
    } catch {
      // ignore
    }
    let preloadTimer: ReturnType<typeof setTimeout> | null = null;
    if (!savedMuted) {
      preloadTimer = setTimeout(() => {
        if (!soundMutedRef.current) ambientAudio.preload();
      }, 1800);
    }

    let requested = false;
    const unlock = () => {
      if (soundMutedRef.current) return;
      if (!requested) {
        requested = true;
        ambientAudio.start();
      } else {
        ambientAudio.ensureStarted();
      }
      if (ambientAudio.isActivelyPlaying()) {
        window.removeEventListener("pointerdown", unlock);
        window.removeEventListener("keydown", unlock);
      }
    };
    window.addEventListener("pointerdown", unlock);
    window.addEventListener("keydown", unlock);
    return () => {
      if (preloadTimer) clearTimeout(preloadTimer);
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, []);

  function toggleSound() {
    const nextMuted = !soundMuted;
    setSoundMuted(nextMuted);
    soundMutedRef.current = nextMuted;
    try {
      localStorage.setItem("omc_sound_muted", String(nextMuted));
    } catch {
      // ignore
    }
    if (nextMuted) {
      ambientAudio.stop();
      showToast("Background music muted.");
    } else {
      ambientAudio.start();
      showToast('"in the pool" (soft part) playing.');
    }
  }

  useEffect(() => {
    try {
      const saved = localStorage.getItem("omc_notifications_enabled");
      if (saved !== null) setNotificationsEnabled(saved === "true");
      if (localStorage.getItem("omc_seen_coach") === "1") {
        setShowCoach(false);
      }
    } catch {
      // ignore
    }

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }

    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      Boolean((navigator as { standalone?: boolean }).standalone);
    setIsStandalone(standalone);

    const ua = navigator.userAgent.toLowerCase();
    if (/iphone|ipad|ipod/.test(ua) && !standalone) {
      setIsIosInstallable(true);
    }

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    return () =>
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
  }, []);

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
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
      next ? "Support alerts turned on." : "Support alerts paused."
    );
  }

  async function handleInstallApp() {
    if (installPrompt) {
      await installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      if (choice.outcome === "accepted") {
        setInstallPrompt(null);
        showToast("Off My Chest installed!");
      }
    } else if (isIosInstallable) {
      setShowIosGuide(true);
    }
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

  const loadPosts = useCallback(async () => {
    const res = await fetch("/api/posts");
    const data = await res.json();
    if (res.status === 403 && data.ipBlocked) {
      setBlockedReason(data.error);
      return;
    }
    const list: GlobePost[] = data.posts ?? [];
    setPosts(list);
    setSelectedPost((prev) =>
      prev ? list.find((p) => p.id === prev.id) ?? null : null
    );
  }, []);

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
            setWarmAlert({ title: msg, threadId: t.id });
            showOsNotification("Off My Chest", msg);
          }
          break;
        } else if (
          prevSig &&
          curSig &&
          prevSig !== curSig &&
          (!showJar || jarTab !== "messages" || activeThreadId !== t.id)
        ) {
          setHasUnread(true);
          if (notificationsEnabled) {
            const msg =
              t.role === "author"
                ? "You received a warm message from a listener 🤍"
                : `New message from ${t.displayName}`;
            setWarmAlert({ title: msg, threadId: t.id });
            showOsNotification("Off My Chest", msg);
          }
          break;
        }
      }
    }
    knownThreadSnapshotsRef.current = nextMap;
  }, [user, notificationsEnabled, showJar, jarTab, activeThreadId]);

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
    loadPosts();
    const timer = setInterval(loadPosts, 6000);
    return () => clearInterval(timer);
  }, [loadPosts, user]);

  useEffect(() => {
    if (!user) {
      setThreads([]);
      setActiveThreadId(null);
      setActiveThread(null);
      knownThreadSnapshotsRef.current = null;
      return;
    }
    loadThreads();
    const timer = setInterval(loadThreads, 3000);
    return () => clearInterval(timer);
  }, [user, loadThreads]);

  useEffect(() => {
    if (!activeThreadId || !showJar || jarTab !== "messages") return;
    loadActiveThread(activeThreadId);
    const timer = setInterval(() => loadActiveThread(activeThreadId), 2000);
    return () => clearInterval(timer);
  }, [activeThreadId, showJar, jarTab, loadActiveThread]);

  if (blockedReason) {
    return <BlockedScreen reason={blockedReason} />;
  }

  function dismissCoach() {
    setShowCoach(false);
    try {
      localStorage.setItem("omc_seen_coach", "1");
    } catch {
      // ignore
    }
  }

  function handleSelectCloud(post: GlobePost) {
    dismissCoach();
    setSkyTab("thoughts");
    setSelectedPost(post);
  }

  function handleRandomCloud() {
    if (posts.length === 0) {
      showToast("The sky is quiet right now—release the first cloud!");
      return;
    }
    dismissCoach();
    setSkyTab("thoughts");
    setDiceSpin(true);
    setTimeout(() => setDiceSpin(false), 600);
    const ventPool = posts.filter((p) => p.kind !== "positive");
    const basePool = ventPool.length > 0 ? ventPool : posts;
    const pool =
      basePool.length > 1 && selectedPost
        ? basePool.filter((p) => p.id !== selectedPost.id)
        : basePool;
    const pick = pool[Math.floor(Math.random() * pool.length)];
    setSelectedPost(pick);
    setFlyTrigger((c) => c + 1);
  }

  function handleRandomPositive() {
    const positives = posts.filter((p) => p.kind === "positive");
    if (positives.length === 0) {
      setSelectedPost(null);
      setShowComposerOptions(false);
      setSkyTab("positives");
      showToast("No positive notes yet—leave the first warm note below ✨");
      return;
    }
    dismissCoach();
    setSkyTab("thoughts");
    setShowComposerOptions(false);
    setPositiveSpin(true);
    setTimeout(() => setPositiveSpin(false), 600);
    const pool =
      positives.length > 1 && selectedPost
        ? positives.filter((p) => p.id !== selectedPost.id)
        : positives;
    const pick = pool[Math.floor(Math.random() * pool.length)];
    setSelectedPost(pick);
    setFlyTrigger((c) => c + 1);
  }

  async function handleReleaseThought(e: React.FormEvent) {
    e.preventDefault();
    if (!user) {
      setShowAuth(true);
      return;
    }
    const isPositive = skyTab === "positives";
    if (draftText.trim().length < 10) {
      showToast(
        isPositive
          ? "Write at least 10 characters to leave a positive note."
          : "Write at least 10 characters to release a cloud."
      );
      return;
    }
    setPostSubmitting(true);
    try {
      const res = await fetch("/api/posts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: "",
          body: draftText,
          kind: isPositive ? "positive" : "vent",
          mood: isPositive ? "hopeful" : draftMood,
          tags: isPositive ? [] : draftTags,
          allowReplies: isPositive ? false : allowReplies,
        }),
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
        showToast(data.error || "Could not release cloud.");
        return;
      }
      setDraftText("");
      setDraftTags([]);
      setAllowReplies(true);
      setShowComposerOptions(false);
      setPosts((prev) => [data.post, ...prev]);
      if (isPositive) {
        showToast("Shared a positive light into the sky ✨");
      } else {
        setSelectedPost(data.post);
        setFlyTrigger((c) => c + 1);
        showToast("Released into the sky. You are not alone.");
      }
      if (data.crisisNudge) {
        setCrisisFromNudge(true);
        setShowCrisis(true);
      }
    } finally {
      setPostSubmitting(false);
    }
  }

  async function handleEmpathy(postId: string) {
    if (!user) {
      setShowAuth(true);
      return;
    }
    const target = posts.find((p) => p.id === postId);
    if (target && !target.hasReacted) {
      setBurstPostId(postId);
      setTimeout(
        () => setBurstPostId((cur) => (cur === postId ? null : cur)),
        750
      );
    }

    const updateList = (list: GlobePost[]) =>
      list.map((p) =>
        p.id === postId
          ? {
              ...p,
              hasReacted: !p.hasReacted,
              empathyCount: p.hasReacted
                ? Math.max(0, p.empathyCount - 1)
                : p.empathyCount + 1,
            }
          : p
      );

    setPosts(updateList);
    setSelectedPost((prev) =>
      prev && prev.id === postId
        ? {
            ...prev,
            hasReacted: !prev.hasReacted,
            empathyCount: prev.hasReacted
              ? Math.max(0, prev.empathyCount - 1)
              : prev.empathyCount + 1,
          }
        : prev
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
      setSelectedPost((prev) =>
        prev && prev.id === postId
          ? {
              ...prev,
              hasReacted: data.hasReacted,
              empathyCount: data.empathyCount,
            }
          : prev
      );
    }
  }

  async function handleDeletePost(postId: string) {
    setPosts((prev) => prev.filter((p) => p.id !== postId));
    if (selectedPost?.id === postId) setSelectedPost(null);
    const res = await fetch(`/api/posts/${postId}`, { method: "DELETE" });
    if (res.ok) showToast("Cloud dissolved.");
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
    if (res.ok) showToast("Thank you for keeping the sky safe. Reported.");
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
      await loadPosts();
      setActiveThreadId(data.threadId);
      setJarTab("messages");
      setShowJar(true);
      showToast("Anonymous support sent.");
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
      if (textToSend === chatInput) setChatInput("");
      setShowPicker(false);
      setMessages((prev) => [...prev, data.message]);
      loadThreads();
    } finally {
      setChatSending(false);
    }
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
        showToast("Connection request sent. Profiles stay hidden unless accepted.");
      } else if (action === "accept") {
        showToast("Connected! Profiles are now visible to each other.");
      } else if (action === "block") {
        setConfirmBlockThreadId(null);
        showToast("Listener blocked. You can unblock them anytime.");
      } else if (action === "unblock") {
        setActiveThreadId(id);
        showToast("Listener unblocked.");
      }
    }
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
    setShowJar(false);
    showToast("Signed out safely.");
  }

  const anonymousThreads = threads.filter(
    (t) => t.status !== "connected" && t.status !== "blocked"
  );
  const connectedThreads = threads.filter((t) => t.status === "connected");
  const blockedThreads = threads.filter((t) => t.status === "blocked");
  const myPosts = posts.filter((p) => p.isMine);
  const feltPosts = posts.filter((p) => p.hasReacted);
  const positivePosts = posts.filter((p) => p.kind === "positive");
  const waitingCount = posts.filter(
    (p) => p.kind !== "positive" && p.allowReplies && p.replyCount === 0
  ).length;

  function renderMessageBody(text: string) {
    const sticker = COMFORT_STICKERS[text.trim()];
    if (sticker) {
      return (
        <div
          className={`sticker-gentle-float rounded-2xl border bg-gradient-to-br p-3 text-center ${sticker.gradient}`}
        >
          <div className="text-2xl">{sticker.emoji}</div>
          <div className="font-hand mt-1 text-xl font-bold">{sticker.title}</div>
          <div className="text-[11px] opacity-80">{sticker.subtitle}</div>
        </div>
      );
    }
    return <p className="whitespace-pre-wrap">{text}</p>;
  }

  return (
    <div
      className={`relative h-screen w-screen overflow-hidden ${
        isLight ? "text-[#16263a]" : "text-[#F1F4F8]"
      }`}
    >
      {/* 4-Layer 3D Earth & Floating Clouds */}
      <EarthGlobe
        posts={posts}
        selectedPostId={selectedPost?.id ?? null}
        flyTrigger={flyTrigger}
        isLight={isLight}
        onSelectPost={handleSelectCloud}
        onHoverPeek={setHoverPeek}
        onCoachAnchor={setCoachAnchor}
      />

      {/* Top HUD */}
      <header
        className="pointer-events-none fixed inset-x-0 top-0 z-[3] flex items-start justify-between px-5 pt-4 pb-8 sm:px-6"
        style={{
          background: isLight
            ? "linear-gradient(rgba(255,255,255,0.45), rgba(255,255,255,0))"
            : "linear-gradient(rgba(0,0,0,0.58), rgba(0,0,0,0))",
          textShadow: isLight ? "none" : "0 1px 8px rgba(0,0,0,0.8)",
        }}
      >
        {/* Top-Left Brand + Pills */}
        <div className="pointer-events-auto">
          <div className="font-hand text-[32px] font-bold leading-none">
            off my chest
          </div>
          <div className="mt-1 text-[13px] opacity-75">
            tap any cloud to read &amp; comfort a stranger
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button
              onClick={() => {
                if (!user) {
                  setShowAuth(true);
                } else {
                  setHasUnread(false);
                  setWarmAlert(null);
                  setShowJar(true);
                }
              }}
              className="glass-surface font-hand relative inline-flex items-center gap-2 rounded-[12px] px-3 py-1.5 text-[19px] font-bold leading-none transition hover:scale-[1.03]"
            >
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <rect x="4" y="3" width="16" height="18" rx="2" />
                <path d="M12 10.2c-.8-1.2-2.6-1-3 .4-.4 1.3.9 2.7 3 4.2 2.1-1.5 3.4-2.9 3-4.2-.4-1.4-2.2-1.6-3-.4z" />
              </svg>
              <span>my clouds</span>
              {anonymousThreads.length + connectedThreads.length > 0 && (
                <span className="font-ui rounded-full bg-white/15 px-1.5 py-0.5 text-[10px] font-semibold">
                  {anonymousThreads.length + connectedThreads.length}
                </span>
              )}
              {hasUnread && (
                <span className="h-2 w-2 rounded-full bg-rose-400 shadow-[0_0_8px_#fb7185]" />
              )}
            </button>

            {!authLoading &&
              (user ? (
                <div className="glass-surface inline-flex items-center gap-2 rounded-[12px] px-3 py-1.5 text-xs">
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: user.avatar_color }}
                  />
                  <span className="font-medium">{user.pen_name}</span>
                  <button
                    onClick={handleLogout}
                    className="opacity-60 hover:opacity-100"
                  >
                    sign out
                  </button>
                </div>
              ) : (
                <button
                  onClick={() => setShowAuth(true)}
                  className="glass-surface font-hand rounded-[12px] px-3 py-1.5 text-[18px] font-bold leading-none transition hover:scale-[1.03]"
                >
                  sign in
                </button>
              ))}
          </div>
        </div>

        {/* Top-Right Stats + Controls */}
        <div className="pointer-events-auto flex flex-col items-end text-right">
          <div className="font-hand text-[20px] font-semibold leading-none">
            {posts.length} {posts.length === 1 ? "cloud" : "clouds"} in the sky
          </div>
          <div className="mt-1 text-[12px] font-medium opacity-70">
            {waitingCount} waiting for a listener
          </div>
          <button
            onClick={() => {
              setCrisisFromNudge(false);
              setShowCrisis(true);
            }}
            className="mt-0.5 text-[12px] opacity-75 underline decoration-current/35 underline-offset-4 hover:opacity-100"
          >
            🤍 need urgent help?
          </button>

          <div className="mt-2.5 flex items-center gap-2">
            {!isStandalone && (installPrompt || isIosInstallable) && (
              <button
                onClick={handleInstallApp}
                className="glass-surface rounded-[12px] px-2.5 py-2 text-[11px] font-medium transition hover:scale-105"
              >
                + App
              </button>
            )}

            {user && (
              <button
                onClick={toggleNotifications}
                title={
                  notificationsEnabled
                    ? "Support notifications ON"
                    : "Support notifications OFF"
                }
                className="glass-surface flex h-9 w-9 items-center justify-center rounded-[12px] text-sm transition hover:scale-105"
              >
                {notificationsEnabled ? "🔔" : "🔕"}
              </button>
            )}

            <button
              onClick={toggleSound}
              title={
                soundMuted
                  ? 'Unmute "in the pool" (soft part)'
                  : 'Mute "in the pool"'
              }
              className="glass-surface flex h-9 w-9 items-center justify-center rounded-[12px] text-sm transition hover:scale-105"
            >
              {soundMuted ? "🔇" : "🔊"}
            </button>

            <button
              onClick={() => setIsLight((v) => !v)}
              title={isLight ? "Switch to night sky" : "Switch to daytime sky"}
              className="glass-surface flex h-9 w-9 items-center justify-center rounded-[12px] transition hover:scale-105"
            >
              {isLight ? (
                <svg
                  width="17"
                  height="17"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <circle cx="12" cy="12" r="4" />
                  <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
                </svg>
              ) : (
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
                </svg>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Desktop Hover Peek Bubble (.peek) */}
      {hoverPeek && !selectedPost && (
        <div
          className="pointer-events-none fixed z-[4] min-w-[170px] max-w-[270px] -translate-x-1/2 rounded-[16px] bg-white/95 px-3.5 py-2.5 text-[#1F2A33] shadow-[0_14px_34px_-12px_rgba(0,0,0,0.6)] transition-opacity duration-150"
          style={{
            left: Math.max(
              145,
              Math.min(
                (typeof window !== "undefined" ? window.innerWidth : 1200) - 145,
                hoverPeek.x
              )
            ),
            top:
              hoverPeek.y < 140 ? hoverPeek.y + 24 : Math.max(76, hoverPeek.y - 108),
          }}
        >
          <div className="text-[11px] text-[#6E7F8A]">
            {hoverPeek.post.kind === "positive"
              ? "✨ positive note"
              : hoverPeek.post.isMine
              ? "☁️ your cloud"
              : `☁️ someone feeling ${hoverPeek.post.mood}`}{" "}
            · {timeAgo(hoverPeek.post.createdAt)}
          </div>
          {formatLocation(hoverPeek.post) && (
            <div className="mt-0.5 text-[11px] font-medium text-[#526470]">
              📍 {formatLocation(hoverPeek.post)}
            </div>
          )}
          <div className="font-hand mt-0.5 line-clamp-2 text-[21px] font-semibold leading-[1.15] text-[#1F2A33]">
            {hoverPeek.post.body}
          </div>
          <div className="mt-1 text-[11px] text-[#6E7F8A]">
            click to read &amp; comfort
          </div>
        </div>
      )}

      {/* First-Visit Coach Bubble anchored over glowing cloud */}
      {showCoach && posts.length > 0 && !selectedPost && coachAnchor && (
        <div
          className="pointer-events-none fixed z-[4] -translate-x-1/2 -translate-y-[calc(100%+22px)]"
          style={{ left: coachAnchor.x, top: coachAnchor.y }}
        >
          <button
            onClick={() => handleSelectCloud(posts[0])}
            className="animate-coach-bob pointer-events-auto relative whitespace-nowrap rounded-[14px] bg-[#F4F1E8] px-4 py-2 font-hand text-[20px] font-bold leading-none text-[#141a2c] shadow-[0_10px_30px_-10px_rgba(0,0,0,0.7),0_0_24px_-6px_rgba(244,241,232,0.6)]"
          >
            tap a cloud to read it ☁️
            <span className="absolute -bottom-1.5 left-1/2 h-3 w-3 -translate-x-1/2 rotate-45 rounded-[2px] bg-[#F4F1E8]" />
          </button>
        </div>
      )}

      {/* Floating Cloud Reading Card (.read) */}
      {selectedPost && skyTab === "thoughts" && (
        <div className="fixed inset-x-0 bottom-[144px] z-[5] flex justify-center px-3 sm:bottom-[156px]">
          <div
            className={`animate-pop-in relative w-full max-w-[440px] rounded-[26px] border px-6 pt-5 pb-4 shadow-2xl backdrop-blur-md ${
              selectedPost.kind === "positive"
                ? "ring-1 ring-amber-300/35"
                : ""
            }`}
            style={{
              background: "var(--panel)",
              color: "var(--ptext)",
              borderColor: "var(--line)",
            }}
          >
            <button
              onClick={() => setSelectedPost(null)}
              className="absolute top-3.5 right-4 rounded-lg px-2 py-0.5 text-lg opacity-55 hover:opacity-100"
            >
              ×
            </button>

            <div className="pr-6 text-[13px]" style={{ color: "var(--muted)" }}>
              {selectedPost.kind === "positive"
                ? "✨ positive note"
                : `☁️ someone feeling ${selectedPost.mood}`}{" "}
              · {timeAgo(selectedPost.createdAt)}
            </div>
            {formatLocation(selectedPost) && (
              <div
                className="mt-1 flex items-center gap-1 text-[12px] font-medium opacity-85"
                style={{ color: "var(--muted)" }}
              >
                <span>📍</span>
                <span>from {formatLocation(selectedPost)}</span>
              </div>
            )}

            {selectedPost.title && (
              <div className="font-hand mt-2 text-2xl font-bold leading-tight">
                {selectedPost.title}
              </div>
            )}

            <div className="font-hand mt-2 max-h-[210px] overflow-y-auto whitespace-pre-wrap text-[27px] font-semibold leading-[1.16]">
              {selectedPost.body}
            </div>

            {selectedPost.tags.length > 0 && (
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {selectedPost.tags.map((t) => (
                  <span
                    key={t}
                    className="rounded-full bg-black/10 px-2.5 py-0.5 text-[11px]"
                    style={{ color: "var(--muted)" }}
                  >
                    #{t}
                  </span>
                ))}
              </div>
            )}

            <div
              className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-dashed pt-3 text-xs"
              style={{ borderColor: "var(--line)" }}
            >
              <div className="flex items-center gap-2.5" style={{ color: "var(--muted)" }}>
                {selectedPost.isMine ? (
                  <button
                    onClick={() => handleDeletePost(selectedPost.id)}
                    className="hover:text-rose-400"
                  >
                    delete
                  </button>
                ) : (
                  <button
                    onClick={() => handleReport("post", selectedPost.id)}
                    className="hover:text-amber-400"
                  >
                    report
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => handleEmpathy(selectedPost.id)}
                  className={`relative inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 font-hand text-[17px] font-bold transition ${
                    selectedPost.hasReacted
                      ? "heart-active bg-[#e8486f]/15 text-[#d8325c]"
                      : "bg-black/10 opacity-85 hover:opacity-100"
                  }`}
                >
                  {burstPostId === selectedPost.id && (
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
                    </>
                  )}
                  <span className="heart-icon">♥</span>
                  <span>felt this</span>
                  {selectedPost.empathyCount > 0 && (
                    <span className="font-ui text-[11px]">
                      {selectedPost.empathyCount}
                    </span>
                  )}
                </button>

                {selectedPost.isMine ? (
                  <span className="text-[11px]" style={{ color: "var(--muted)" }}>
                    {selectedPost.kind === "positive"
                      ? "uplifting note ✨"
                      : `${selectedPost.replyCount} listening`}
                  </span>
                ) : selectedPost.kind === "positive" ? (
                  <span className="text-[11px]" style={{ color: "var(--muted)" }}>
                    for anyone who needs this ✨
                  </span>
                ) : !selectedPost.allowReplies ? (
                  <span className="text-[11px]" style={{ color: "var(--muted)" }}>
                    diary only
                  </span>
                ) : selectedPost.myThreadId ? (
                  <button
                    onClick={() => {
                      setActiveThreadId(selectedPost.myThreadId);
                      setJarTab("messages");
                      setShowJar(true);
                    }}
                    className="font-hand rounded-full bg-[#141a2c] px-3.5 py-1 text-[17px] font-bold text-[#F4F1E8]"
                  >
                    continue chat →
                  </button>
                ) : (
                  <button
                    onClick={() => {
                      if (!user) setShowAuth(true);
                      else setReachOutPost(selectedPost);
                    }}
                    className="font-hand rounded-full bg-[#141a2c] px-3.5 py-1 text-[17px] font-bold text-[#F4F1E8] transition hover:brightness-110"
                  >
                    comfort them
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Positive Notes Tab Feed */}
      {skyTab === "positives" && (
        <div className="fixed inset-x-0 bottom-[144px] z-[5] flex justify-center px-3 sm:bottom-[156px]">
          <div
            className="animate-pop-in flex max-h-[52vh] w-full max-w-[620px] flex-col rounded-[24px] border p-4 shadow-2xl backdrop-blur-md sm:p-5"
            style={{
              background: "var(--panel)",
              color: "var(--ptext)",
              borderColor: "var(--line)",
            }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-dashed pb-3" style={{ borderColor: "var(--line)" }}>
              <div>
                <h2 className="font-hand text-[26px] font-bold leading-none">
                  ✨ positive notes
                </h2>
                <p className="mt-1 text-xs" style={{ color: "var(--muted)" }}>
                  warm words written by kind people for anyone who needs light today
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleRandomPositive}
                  className={`font-hand inline-flex items-center gap-1 rounded-full px-3 py-1 text-[17px] font-bold transition ${
                    isLight
                      ? "bg-amber-600/15 text-amber-800 ring-1 ring-amber-600/35 hover:bg-amber-600/25"
                      : "bg-amber-300/20 text-amber-200 ring-1 ring-amber-300/40 hover:bg-amber-300/30"
                  }`}
                >
                  <span>✨</span>
                  <span>random positive</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSkyTab("thoughts")}
                  aria-label="Back to thoughts sky"
                  className="rounded-lg px-2 py-0.5 text-lg opacity-60 hover:opacity-100"
                >
                  ×
                </button>
              </div>
            </div>

            <div className="mt-3 flex-1 space-y-2.5 overflow-y-auto pr-1">
              {positivePosts.length === 0 ? (
                <div className="py-10 text-center text-sm" style={{ color: "var(--muted)" }}>
                  No positive notes yet — write something warm in the bar below for someone to find ✨
                </div>
              ) : (
                positivePosts.map((p) => {
                  const loc = formatLocation(p);
                  return (
                    <div
                      key={p.id}
                      className="rounded-2xl border bg-amber-300/5 p-3.5"
                      style={{ borderColor: "var(--line)" }}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs" style={{ color: "var(--muted)" }}>
                        <span>
                          ✨ positive note
                          {loc ? ` · 📍 from ${loc}` : ""} · {timeAgo(p.createdAt)}
                        </span>
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => {
                              setSkyTab("thoughts");
                              setSelectedPost(p);
                              setFlyTrigger((c) => c + 1);
                            }}
                            className="hover:opacity-100"
                          >
                            find on globe
                          </button>
                          {p.isMine && (
                            <button
                              type="button"
                              onClick={() => handleDeletePost(p.id)}
                              className="text-rose-400 hover:underline"
                            >
                              delete
                            </button>
                          )}
                        </div>
                      </div>
                      <p className="font-hand mt-1.5 whitespace-pre-wrap text-[24px] font-semibold leading-[1.18]">
                        {p.body}
                      </p>
                      <div className="mt-2 flex items-center justify-end">
                        <button
                          type="button"
                          onClick={() => handleEmpathy(p.id)}
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-hand text-[16px] font-bold transition ${
                            p.hasReacted
                              ? "heart-active bg-[#e8486f]/15 text-[#d8325c]"
                              : "bg-black/10 opacity-80 hover:opacity-100"
                          }`}
                        >
                          <span>♥</span>
                          <span>felt this</span>
                          {p.empathyCount > 0 && (
                            <span className="font-ui text-[11px]">{p.empathyCount}</span>
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* Optional Composer Mood/Tag Drawer above Bottom Dock */}
      {showComposerOptions && skyTab === "thoughts" && (
        <div className="fixed inset-x-0 bottom-[144px] z-[5] flex justify-center px-3 sm:bottom-[156px]">
          <div
            className="animate-pop-in w-full max-w-[540px] rounded-[20px] border p-4 shadow-2xl backdrop-blur-md"
            style={{
              background: "var(--panel)",
              color: "var(--ptext)",
              borderColor: "var(--line)",
            }}
          >
            <div className="flex items-center justify-between text-xs font-medium">
              <span>How does this thought feel?</span>
              <button
                onClick={() => setShowComposerOptions(false)}
                className="opacity-60 hover:opacity-100"
              >
                done
              </button>
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {MOODS.map((m) => (
                <button
                  type="button"
                  key={m.id}
                  onClick={() => setDraftMood(m.id)}
                  className={`rounded-full px-3 py-1 text-xs transition ${
                    draftMood === m.id
                      ? "bg-[#F4F1E8] font-semibold text-[#141a2c]"
                      : "bg-black/10 opacity-75 hover:opacity-100"
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
            <div className="mt-3 text-xs font-medium opacity-80">
              Choose category (optional, up to 3)
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {TAG_OPTIONS.map((t) => {
                const active = draftTags.includes(t);
                return (
                  <button
                    type="button"
                    key={t}
                    onClick={() => {
                      if (active) setDraftTags(draftTags.filter((x) => x !== t));
                      else if (draftTags.length < 3)
                        setDraftTags([...draftTags, t]);
                    }}
                    className={`rounded-full px-2.5 py-0.5 text-[11px] transition ${
                      active
                        ? "bg-teal-500/20 text-teal-400 ring-1 ring-teal-400/50"
                        : "bg-black/10 opacity-65 hover:opacity-100"
                    }`}
                  >
                    #{t}
                  </button>
                );
              })}
            </div>
            <label className="mt-3 flex cursor-pointer items-center justify-between border-t border-dashed pt-2.5 text-xs" style={{ borderColor: "var(--line)" }}>
              <span>Allow kind listeners to comfort me privately</span>
              <input
                type="checkbox"
                checked={allowReplies}
                onChange={(e) => setAllowReplies(e.target.checked)}
                className="h-4 w-4 accent-teal-400"
              />
            </label>
          </div>
        </div>
      )}

      {/* Bottom Dock (.dock) */}
      <div className="pointer-events-none fixed inset-x-0 bottom-5 z-[4] flex justify-center px-3 sm:bottom-7">
        <div className="pointer-events-auto flex w-full max-w-[660px] flex-col gap-2">
          {/* Writer / Sky Mode Tabs */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setSkyTab("thoughts");
              }}
              className={`font-hand inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-[17px] font-bold leading-none transition ${
                skyTab === "thoughts"
                  ? isLight
                    ? "bg-[#16263a] text-[#F4F1E8] shadow-md"
                    : "bg-[#F4F1E8] text-[#141a2c] shadow-[0_0_18px_-4px_rgba(244,241,232,0.5)]"
                  : "glass-surface opacity-75 hover:opacity-100"
              }`}
            >
              <span>☁️</span>
              <span>write a thought</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setShowComposerOptions(false);
                setSelectedPost(null);
                setSkyTab((t) => (t === "positives" ? "thoughts" : "positives"));
              }}
              className={`font-hand inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-[17px] font-bold leading-none transition ${
                skyTab === "positives"
                  ? "bg-amber-200 text-[#141a2c] shadow-[0_0_20px_-4px_rgba(252,211,77,0.65)]"
                  : "glass-surface opacity-80 hover:opacity-100"
              }`}
            >
              <span>✨</span>
              <span>positives</span>
              {positivePosts.length > 0 && (
                <span className="font-ui rounded-full bg-black/15 px-1.5 py-0.5 text-[10px] font-semibold">
                  {positivePosts.length}
                </span>
              )}
            </button>
          </div>

          <div className="flex w-full items-start gap-2">
            <form
              onSubmit={handleReleaseThought}
              className={`glass-surface flex flex-1 items-center gap-2 rounded-[18px] py-2 pr-2 pl-3 sm:pl-4 ${
                skyTab === "positives" ? "ring-1 ring-amber-300/40" : ""
              }`}
            >
              {skyTab === "thoughts" ? (
                <button
                  type="button"
                  onClick={() => setShowComposerOptions((v) => !v)}
                  title="Choose category, mood & privacy"
                  className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 sm:px-2.5 py-1 text-[11px] font-medium transition ${
                    draftTags.length > 0 || showComposerOptions
                      ? isLight
                        ? "bg-teal-600/15 text-teal-800 ring-1 ring-teal-600/35"
                        : "bg-teal-500/20 text-teal-300 ring-1 ring-teal-400/40"
                      : isLight
                      ? "bg-black/10 opacity-75 hover:opacity-100"
                      : "bg-white/10 opacity-75 hover:opacity-100"
                  }`}
                >
                  <span>☁️</span>
                  <span className={draftTags.length === 0 ? "hidden sm:inline" : ""}>
                    {draftTags.length > 0
                      ? draftTags.length === 1
                        ? draftTags[0]
                        : `${draftTags[0]} +${draftTags.length - 1}`
                      : "category"}
                  </span>
                </button>
              ) : (
                <span className="shrink-0 pl-1 text-sm" title="Positive note">
                  ✨
                </span>
              )}
              <input
                type="text"
                maxLength={4000}
                value={draftText}
                onChange={(e) => setDraftText(e.target.value)}
                placeholder={
                  skyTab === "positives"
                    ? "write something kind for someone..."
                    : "let a thought float away..."
                }
                className="font-hand min-w-0 flex-1 bg-transparent text-[21px] font-semibold leading-none focus:outline-none sm:text-[24px]"
              />
              <span className="hidden text-[11px] tabular-nums opacity-45 sm:inline">
                {4000 - draftText.length}
              </span>
              <button
                type="submit"
                disabled={postSubmitting}
                className={`font-hand group inline-flex shrink-0 items-center gap-1.5 rounded-[12px] px-3 py-2 text-[19px] font-bold leading-none transition hover:brightness-105 disabled:opacity-50 sm:px-3.5 sm:text-[20px] ${
                  skyTab === "positives"
                    ? "bg-amber-200 text-[#141a2c] shadow-[0_0_20px_-4px_rgba(252,211,77,0.55)]"
                    : isLight
                    ? "bg-[#16263a] text-[#F4F1E8]"
                    : "bg-[#F4F1E8] text-[#141a2c] shadow-[0_0_22px_-4px_rgba(244,241,232,0.55)]"
                }`}
              >
                <svg
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                >
                  <path d="M7 17L17 7M7 7h10v10" />
                </svg>
                <span>
                  {postSubmitting
                    ? "..."
                    : skyTab === "positives"
                    ? "share"
                    : "release"}
                </span>
              </button>
            </form>

            <div className="flex flex-col items-center">
              <button
                type="button"
                onClick={handleRandomCloud}
                title="Fly to a random cloud"
                className={`glass-surface flex h-[48px] w-[48px] items-center justify-center rounded-[16px] transition hover:scale-105 sm:h-[54px] sm:w-[54px] sm:rounded-[18px] ${
                  diceSpin ? "dice-spin" : ""
                }`}
              >
                <svg
                  width="24"
                  height="24"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M15 4V2M15 16v-2M8 9h2M20 9h2M17.8 11.8L19 13M17.8 6.2L19 5M3 21l9-9M12.2 6.2L11 5" />
                </svg>
              </button>
              <span className="font-hand mt-1 text-[13px] font-bold leading-none opacity-85 sm:text-[15px]">
                random cloud
              </span>
            </div>

            <div className="flex flex-col items-center">
              <button
                type="button"
                onClick={handleRandomPositive}
                title="Look at a random positive note"
                className={`glass-surface flex h-[48px] w-[48px] items-center justify-center rounded-[16px] ring-1 ring-amber-300/30 transition hover:scale-105 sm:h-[54px] sm:w-[54px] sm:rounded-[18px] ${
                  positiveSpin ? "dice-spin" : ""
                }`}
              >
                <span className="text-xl">✨</span>
              </button>
              <span
                className={`font-hand mt-1 text-[13px] font-bold leading-none sm:text-[15px] ${
                  isLight ? "text-amber-700" : "text-amber-200/90"
                }`}
              >
                random positive
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Subtle YouTube Soundtrack Attribution */}
      <a
        href={IN_THE_POOL_URL}
        target="_blank"
        rel="noreferrer"
        title='Playing soft part (0:00-1:22) of "in the pool" — The Dreamer Piano via YouTube'
        className="glass-surface fixed bottom-3 left-3.5 z-[3] hidden items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] opacity-55 transition hover:opacity-95 lg:inline-flex"
      >
        <span>{soundMuted ? "♪" : "♫"}</span>
        <span>in the pool · soft part</span>
      </a>

      {/* Warm Support Notification Card */}
      {warmAlert && (
        <div
          className="fixed bottom-28 left-5 z-40 flex max-w-sm items-center gap-3 rounded-2xl border p-4 shadow-2xl backdrop-blur-md"
          style={{
            background: "var(--panel)",
            color: "var(--ptext)",
            borderColor: "var(--line)",
          }}
        >
          <div className="text-xl">🕊️</div>
          <div className="flex-1 text-xs leading-relaxed">
            {warmAlert.title}
          </div>
          <button
            onClick={() => {
              setActiveThreadId(warmAlert.threadId);
              setWarmAlert(null);
              setHasUnread(false);
              setJarTab("messages");
              setShowJar(true);
            }}
            className="rounded-xl bg-[#F4F1E8] px-3 py-1.5 text-xs font-semibold text-[#141a2c]"
          >
            Read
          </button>
          <button
            onClick={() => setWarmAlert(null)}
            className="text-xs opacity-60 hover:opacity-100"
          >
            ✕
          </button>
        </div>
      )}

      {/* Toast */}
      {toast && (
        <div
          className="fixed top-20 left-1/2 z-50 -translate-x-1/2 rounded-full border px-4 py-2 text-xs shadow-xl backdrop-blur-md"
          style={{
            background: "var(--panel)",
            color: "var(--ptext)",
            borderColor: "var(--line)",
          }}
        >
          {toast}
        </div>
      )}

      {/* "My Clouds" & Messages Modal (.jar-panel) */}
      {showJar && (
        <div className="fixed inset-0 z-[8] flex items-center justify-center bg-black/65 p-4 backdrop-blur-md">
          <div
            className="animate-pop-in flex max-h-[84vh] w-full max-w-3xl flex-col rounded-[22px] border p-5 shadow-2xl sm:p-6"
            style={{
              background: "var(--panel)",
              color: "var(--ptext)",
              borderColor: "var(--line)",
            }}
          >
            <div className="flex items-center justify-between">
              <h2 className="font-hand text-[32px] font-bold leading-none">
                my clouds
              </h2>
              <button
                onClick={() => setShowJar(false)}
                className="rounded-lg px-2.5 py-1 text-lg opacity-60 hover:opacity-100"
              >
                ×
              </button>
            </div>

            {/* Tabs */}
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                onClick={() => setJarTab("messages")}
                className={`font-hand rounded-full px-4 py-1 text-[19px] font-bold transition ${
                  jarTab === "messages"
                    ? "bg-[#F4F1E8] text-[#141a2c]"
                    : "bg-black/15 opacity-75 hover:opacity-100"
                }`}
              >
                messages 🤍 {anonymousThreads.length + connectedThreads.length}
              </button>
              <button
                onClick={() => setJarTab("mine")}
                className={`font-hand rounded-full px-4 py-1 text-[19px] font-bold transition ${
                  jarTab === "mine"
                    ? "bg-[#F4F1E8] text-[#141a2c]"
                    : "bg-black/15 opacity-75 hover:opacity-100"
                }`}
              >
                released ☁️ {myPosts.length}
              </button>
              <button
                onClick={() => setJarTab("felt")}
                className={`font-hand rounded-full px-4 py-1 text-[19px] font-bold transition ${
                  jarTab === "felt"
                    ? "bg-[#F4F1E8] text-[#141a2c]"
                    : "bg-black/15 opacity-75 hover:opacity-100"
                }`}
              >
                felt ♥ {feltPosts.length}
              </button>
            </div>

            {/* Modal Body */}
            <div className="mt-4 flex-1 overflow-y-auto">
              {jarTab === "mine" &&
                (myPosts.length === 0 ? (
                  <div className="py-12 text-center text-sm" style={{ color: "var(--muted)" }}>
                    You haven&apos;t released any clouds yet.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {myPosts.map((p) => (
                      <div
                        key={p.id}
                        className="rounded-2xl border bg-black/10 p-4"
                        style={{ borderColor: "var(--line)" }}
                      >
                        <div className="flex items-center justify-between text-xs" style={{ color: "var(--muted)" }}>
                          <span>
                            feeling {p.mood}
                            {formatLocation(p) ? ` · 📍 ${formatLocation(p)}` : ""} ·{" "}
                            {timeAgo(p.createdAt)} · {p.replyCount} listening
                          </span>
                          <div className="flex gap-3">
                            <button
                              onClick={() => {
                                setShowJar(false);
                                handleSelectCloud(p);
                                setFlyTrigger((c) => c + 1);
                              }}
                              className="hover:opacity-100"
                            >
                              find on globe
                            </button>
                            <button
                              onClick={() => handleDeletePost(p.id)}
                              className="text-rose-400 hover:underline"
                            >
                              delete
                            </button>
                          </div>
                        </div>
                        <p className="font-hand mt-2 text-2xl leading-snug">
                          {p.body}
                        </p>
                      </div>
                    ))}
                  </div>
                ))}

              {jarTab === "felt" &&
                (feltPosts.length === 0 ? (
                  <div className="py-12 text-center text-sm" style={{ color: "var(--muted)" }}>
                    Tap &ldquo;felt this&rdquo; on any cloud to keep it close.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {feltPosts.map((p) => (
                      <div
                        key={p.id}
                        onClick={() => {
                          setShowJar(false);
                          handleSelectCloud(p);
                          setFlyTrigger((c) => c + 1);
                        }}
                        className="cursor-pointer rounded-2xl border bg-black/10 p-4 transition hover:bg-black/20"
                        style={{ borderColor: "var(--line)" }}
                      >
                        <div className="text-xs" style={{ color: "var(--muted)" }}>
                          someone feeling {p.mood}
                          {formatLocation(p) ? ` · 📍 ${formatLocation(p)}` : ""} ·{" "}
                          {timeAgo(p.createdAt)}
                        </div>
                        <p className="font-hand mt-1.5 text-2xl leading-snug">
                          {p.body}
                        </p>
                      </div>
                    ))}
                  </div>
                ))}

              {jarTab === "messages" && (
                <div className="grid min-h-[380px] gap-3 md:grid-cols-[240px_1fr]">
                  {/* Thread Sidebar */}
                  <aside
                    className="rounded-2xl border bg-black/10 p-2.5"
                    style={{ borderColor: "var(--line)" }}
                  >
                    <div className="mb-2 px-2 text-[11px] font-semibold uppercase tracking-wider opacity-60">
                      Anonymous ({anonymousThreads.length})
                    </div>
                    {anonymousThreads.length === 0 ? (
                      <p className="px-2 pb-3 text-xs" style={{ color: "var(--muted)" }}>
                        No anonymous chats yet.
                      </p>
                    ) : (
                      <div className="space-y-1">
                        {anonymousThreads.map((t) => (
                          <button
                            key={t.id}
                            onClick={() => setActiveThreadId(t.id)}
                            className={`w-full rounded-xl p-2 text-left text-xs transition ${
                              activeThreadId === t.id
                                ? "bg-white/15"
                                : "hover:bg-white/5"
                            }`}
                          >
                            <div className="flex justify-between font-medium">
                              <span>{t.displayName}</span>
                              <span className="text-[10px] opacity-60">
                                {t.role === "author" ? "listener" : "helping"}
                              </span>
                            </div>
                            <div className="mt-0.5 truncate text-[11px] opacity-65">
                              {COMFORT_STICKERS[t.lastMessage]
                                ? COMFORT_STICKERS[t.lastMessage].title
                                : t.lastMessage}
                            </div>
                          </button>
                        ))}
                      </div>
                    )}

                    <div className="mt-4 mb-2 border-t border-white/10 px-2 pt-3 text-[11px] font-semibold uppercase tracking-wider text-teal-400">
                      Connected ({connectedThreads.length})
                    </div>
                    {connectedThreads.map((t) => (
                      <button
                        key={t.id}
                        onClick={() => setActiveThreadId(t.id)}
                        className={`w-full rounded-xl p-2 text-left text-xs transition ${
                          activeThreadId === t.id
                            ? "bg-teal-500/20"
                            : "hover:bg-white/5"
                        }`}
                      >
                        <div className="flex items-center gap-1.5 font-medium">
                          <span
                            className="h-2 w-2 rounded-full"
                            style={{
                              backgroundColor:
                                t.otherProfile?.avatar_color ?? "#2dd4bf",
                            }}
                          />
                          {t.displayName}
                        </div>
                      </button>
                    ))}

                    {blockedThreads.length > 0 && (
                      <>
                        <div className="mt-4 mb-2 border-t border-white/10 px-2 pt-3 text-[11px] font-semibold uppercase tracking-wider opacity-50">
                          Blocked ({blockedThreads.length})
                        </div>
                        {blockedThreads.map((t) => (
                          <div
                            key={t.id}
                            className="flex items-center justify-between rounded-xl px-2 py-1.5 text-xs"
                          >
                            <span className="truncate opacity-70">
                              {t.displayName}
                            </span>
                            <button
                              onClick={() =>
                                handleConnectAction("unblock", t.id)
                              }
                              className="text-[11px] text-teal-400 hover:underline"
                            >
                              unblock
                            </button>
                          </div>
                        ))}
                      </>
                    )}
                  </aside>

                  {/* Chat Pane */}
                  <section
                    className="flex flex-col rounded-2xl border bg-black/10"
                    style={{ borderColor: "var(--line)" }}
                  >
                    {!activeThread ? (
                      <div
                        className="flex flex-1 items-center justify-center p-6 text-xs"
                        style={{ color: "var(--muted)" }}
                      >
                        Select a conversation on the left.
                      </div>
                    ) : (
                      <>
                        <div
                          className="flex flex-wrap items-center justify-between gap-2 border-b p-3"
                          style={{ borderColor: "var(--line)" }}
                        >
                          <div>
                            <div className="font-hand text-xl font-bold leading-none">
                              {activeThread.displayName}{" "}
                              <span className="font-ui ml-1 rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-normal">
                                {activeThread.status === "connected"
                                  ? "connected"
                                  : "anonymous"}
                              </span>
                            </div>
                            {activeThread.otherProfile?.bio && (
                              <p className="mt-0.5 text-[11px] opacity-75">
                                {activeThread.otherProfile.bio}
                              </p>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5 text-xs">
                            {activeThread.role === "author" &&
                              activeThread.status === "anonymous" && (
                                <button
                                  onClick={() => handleConnectAction("request")}
                                  className="rounded-lg bg-teal-500 px-2.5 py-1 font-semibold text-black"
                                >
                                  Connect Profile
                                </button>
                              )}
                            {activeThread.role === "author" &&
                              activeThread.status === "connect_requested" && (
                                <span className="text-[11px] text-teal-400">
                                  Requested...
                                </span>
                              )}
                            {activeThread.role === "author" && (
                              <button
                                onClick={() =>
                                  setConfirmBlockThreadId(activeThread.id)
                                }
                                className="rounded-lg border border-white/15 px-2 py-1 opacity-75 hover:text-rose-400"
                              >
                                Block
                              </button>
                            )}
                            <button
                              onClick={() =>
                                handleReport("thread", activeThread.id)
                              }
                              className="rounded-lg border border-white/15 px-2 py-1 opacity-75 hover:text-amber-400"
                            >
                              Report
                            </button>
                          </div>
                        </div>

                        {activeThread.role === "helper" &&
                          activeThread.status === "connect_requested" && (
                            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-teal-500/30 bg-teal-500/10 px-3 py-2 text-xs">
                              <span>
                                Author wants to connect &amp; reveal profiles.
                              </span>
                              <div className="flex gap-1.5">
                                <button
                                  onClick={() => handleConnectAction("accept")}
                                  className="rounded-lg bg-teal-500 px-2.5 py-1 font-semibold text-black"
                                >
                                  Accept
                                </button>
                                <button
                                  onClick={() => handleConnectAction("decline")}
                                  className="rounded-lg bg-white/10 px-2.5 py-1"
                                >
                                  Stay Anonymous
                                </button>
                              </div>
                            </div>
                          )}

                        <div className="max-h-[240px] flex-1 space-y-2.5 overflow-y-auto p-3">
                          {messages.map((m) => (
                            <div
                              key={m.id}
                              className={`flex ${
                                m.isMe ? "justify-end" : "justify-start"
                              }`}
                            >
                              <div
                                className={`max-w-[82%] rounded-2xl px-3.5 py-2 text-xs leading-relaxed ${
                                  COMFORT_STICKERS[m.body.trim()]
                                    ? "bg-transparent p-0"
                                    : m.isMe
                                      ? "bg-[#F4F1E8] text-[#141a2c]"
                                      : "bg-white/10"
                                }`}
                              >
                                {renderMessageBody(m.body)}
                                <div className="mt-1 text-[9px] opacity-55">
                                  {timeAgo(m.createdAt)}
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>

                        {showPicker && (
                          <div
                            className="mx-2 mb-2 rounded-xl border bg-black/25 p-2.5"
                            style={{ borderColor: "var(--line)" }}
                          >
                            <div className="flex flex-wrap gap-1">
                              {WARM_EMOJIS.map((em) => (
                                <button
                                  key={em}
                                  type="button"
                                  onClick={() =>
                                    setChatInput((prev) => `${prev}${em}`)
                                  }
                                  className="rounded-lg px-1.5 py-0.5 text-base hover:bg-white/10"
                                >
                                  {em}
                                </button>
                              ))}
                            </div>
                            <div className="mt-2 grid grid-cols-2 gap-1.5">
                              {Object.entries(COMFORT_STICKERS).map(
                                ([key, s]) => (
                                  <button
                                    key={key}
                                    type="button"
                                    onClick={() => sendChatPayload(key)}
                                    className={`flex items-center gap-1.5 rounded-lg border bg-gradient-to-br px-2 py-1.5 text-left text-[11px] ${s.gradient}`}
                                  >
                                    <span>{s.emoji}</span>
                                    <span className="font-medium">
                                      {s.title}
                                    </span>
                                  </button>
                                )
                              )}
                            </div>
                          </div>
                        )}

                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            sendChatPayload(chatInput);
                          }}
                          className="flex gap-2 border-t p-2.5"
                          style={{ borderColor: "var(--line)" }}
                        >
                          <button
                            type="button"
                            onClick={() => setShowPicker((v) => !v)}
                            className="rounded-xl border px-2.5 text-sm"
                            style={{ borderColor: "var(--line)" }}
                          >
                            🫂
                          </button>
                          <input
                            type="text"
                            value={chatInput}
                            onChange={(e) => setChatInput(e.target.value)}
                            placeholder="Write something kind..."
                            className="flex-1 rounded-xl border bg-black/15 px-3 py-1.5 text-xs focus:outline-none"
                            style={{ borderColor: "var(--line)" }}
                          />
                          <button
                            type="submit"
                            disabled={chatSending || !chatInput.trim()}
                            className="font-hand rounded-xl bg-[#F4F1E8] px-3.5 py-1 text-base font-bold text-[#141a2c] disabled:opacity-50"
                          >
                            send
                          </button>
                        </form>
                      </>
                    )}
                  </section>
                </div>
              )}
            </div>

            <div
              className="mt-3 border-t pt-2.5 text-center text-[11px]"
              style={{ borderColor: "var(--line)", color: "var(--muted)" }}
            >
              🔒 your identity stays invisible until you choose to connect
            </div>
          </div>
        </div>
      )}

      {/* Block Confirmation Modal */}
      {confirmBlockThreadId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md">
          <div
            className="animate-pop-in w-full max-w-md rounded-[22px] border p-6 shadow-2xl"
            style={{
              background: "var(--panel)",
              color: "var(--ptext)",
              borderColor: "var(--line)",
            }}
          >
            <h3 className="font-hand text-3xl font-bold">
              block this listener?
            </h3>
            <p className="mt-2 text-sm leading-relaxed" style={{ color: "var(--muted)" }}>
              They will no longer be able to see or message you in this
              conversation. You can unblock them anytime from Blocked.
            </p>
            <div className="mt-5 flex justify-end gap-2.5">
              <button
                onClick={() => setConfirmBlockThreadId(null)}
                className="rounded-xl px-4 py-2 text-xs opacity-70 hover:opacity-100"
              >
                Cancel
              </button>
              <button
                onClick={() =>
                  handleConnectAction("block", confirmBlockThreadId)
                }
                className="rounded-xl bg-rose-500 px-4 py-2 text-xs font-semibold text-white"
              >
                Yes, Block Listener
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reach Out Modal */}
      {reachOutPost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md">
          <div
            className="animate-pop-in w-full max-w-lg rounded-[22px] border p-6 shadow-2xl"
            style={{
              background: "var(--panel)",
              color: "var(--ptext)",
              borderColor: "var(--line)",
            }}
          >
            <h3 className="font-hand text-3xl font-bold">
              comfort them anonymously
            </h3>
            <p className="mt-1 text-xs" style={{ color: "var(--muted)" }}>
              Your identity stays hidden unless they choose to connect later.
            </p>
            <div
              className="font-hand mt-3 rounded-2xl border bg-black/10 p-3 text-xl italic"
              style={{ borderColor: "var(--line)" }}
            >
              &ldquo;{reachOutPost.body.slice(0, 160)}
              {reachOutPost.body.length > 160 ? "..." : ""}&rdquo;
            </div>
            <form onSubmit={handleReachOutSubmit} className="mt-4 space-y-3">
              <textarea
                required
                rows={4}
                value={reachOutText}
                onChange={(e) => setReachOutText(e.target.value)}
                placeholder="Let them know they're heard and not alone..."
                className="w-full rounded-xl border bg-black/15 px-3.5 py-2.5 text-sm focus:outline-none"
                style={{ borderColor: "var(--line)" }}
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setReachOutPost(null)}
                  className="rounded-xl px-4 py-2 text-xs opacity-70 hover:opacity-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={reachOutSending}
                  className="font-hand rounded-xl bg-[#F4F1E8] px-5 py-1.5 text-xl font-bold text-[#141a2c] disabled:opacity-50"
                >
                  {reachOutSending ? "sending..." : "send comfort"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Auth, Crisis, Strike & iOS Install Modals */}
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
        onSharePainInstead={() => {
          setShowJar(false);
          setSelectedPost(null);
        }}
      />

      {showIosGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md">
          <div
            className="animate-pop-in w-full max-w-sm rounded-[22px] border p-6 shadow-2xl"
            style={{
              background: "var(--panel)",
              color: "var(--ptext)",
              borderColor: "var(--line)",
            }}
          >
            <h3 className="font-hand text-3xl font-bold">
              add off my chest as an app
            </h3>
            <p className="mt-2 text-sm leading-relaxed" style={{ color: "var(--muted)" }}>
              On iPhone or iPad, tap{" "}
              <span className="font-semibold">Share</span> in Safari, then
              choose{" "}
              <span className="font-semibold">Add to Home Screen</span>.
            </p>
            <button
              onClick={() => setShowIosGuide(false)}
              className="font-hand mt-5 w-full rounded-xl bg-[#F4F1E8] px-4 py-2 text-xl font-bold text-[#141a2c]"
            >
              got it
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
