// Solo piano arrangement of "in the pool" (Chainsaw Man OST) by The Dreamer Piano
// Only the ultra-soft pianissimo opening (0:00 - 1:22) is looped with gentle fades,
// keeping the background calm before the louder middle climax.
export const IN_THE_POOL_VIDEO_ID = "rJgNgZRCi6s";
export const IN_THE_POOL_URL = `https://www.youtube.com/watch?v=${IN_THE_POOL_VIDEO_ID}`;

const SOFT_START_SEC = 0;
const SOFT_FADE_OUT_SEC = 78.5;
const SOFT_END_SEC = 82;
const TARGET_VOLUME = 32;

interface YTPlayerInstance {
  playVideo: () => void;
  pauseVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
  setVolume: (volume: number) => void;
  unMute: () => void;
  getCurrentTime: () => number;
  getPlayerState: () => number;
}

interface YTPlayerOptions {
  videoId: string;
  width?: number;
  height?: number;
  playerVars?: Record<string, string | number>;
  events?: {
    onReady?: () => void;
    onStateChange?: (event: { data: number }) => void;
    onError?: () => void;
  };
}

interface YTNamespace {
  Player: new (elementId: string, options: YTPlayerOptions) => YTPlayerInstance;
}

declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let ytApiPromise: Promise<YTNamespace> | null = null;

function loadYouTubeIframeApi(): Promise<YTNamespace> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("Window unavailable"));
  }
  if (window.YT?.Player) {
    return Promise.resolve(window.YT);
  }
  if (ytApiPromise) {
    return ytApiPromise;
  }

  ytApiPromise = new Promise<YTNamespace>((resolve, reject) => {
    const prevReady = window.onYouTubeIframeAPIReady;
    const timeout = window.setTimeout(() => {
      reject(new Error("YouTube IFrame API load timeout"));
    }, 10000);

    window.onYouTubeIframeAPIReady = () => {
      window.clearTimeout(timeout);
      if (typeof prevReady === "function") {
        try {
          prevReady();
        } catch {
          // ignore chained callback errors
        }
      }
      if (window.YT?.Player) {
        resolve(window.YT);
      } else {
        reject(new Error("YT.Player unavailable"));
      }
    };

    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://www.youtube.com/iframe_api"]'
    );
    if (!existing) {
      const script = document.createElement("script");
      script.src = "https://www.youtube.com/iframe_api";
      script.async = true;
      script.onerror = () => {
        window.clearTimeout(timeout);
        reject(new Error("Failed to load YouTube IFrame API"));
      };
      document.head.appendChild(script);
    }
  }).catch((err) => {
    ytApiPromise = null;
    throw err;
  });

  return ytApiPromise;
}

class AmbientSoundEngine {
  // YouTube player state
  private player: YTPlayerInstance | null = null;
  private playerInitializing = false;
  private playerReady = false;
  private ytFailed = false;
  private wantPlaying = false;
  private isYtActuallyPlaying = false;
  private currentVolume = 0;
  private watcherId: number | null = null;
  private stopFadeId: number | null = null;
  private fallbackDelayId: number | null = null;

  // Web Audio fallback state (used if offline or YouTube is blocked)
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private fallbackPlaying = false;

  preload() {
    if (typeof window === "undefined") return;
    if (this.player || this.playerInitializing || this.ytFailed) return;
    this.playerInitializing = true;

    let host = document.getElementById("omc-yt-audio-host");
    if (!host) {
      host = document.createElement("div");
      host.id = "omc-yt-audio-host";
      host.setAttribute("aria-hidden", "true");
      Object.assign(host.style, {
        position: "fixed",
        bottom: "0px",
        left: "0px",
        width: "200px",
        height: "113px",
        opacity: "0",
        clipPath: "inset(50%)",
        pointerEvents: "none",
        zIndex: "-20",
        overflow: "hidden",
      });
      const inner = document.createElement("div");
      inner.id = "omc-yt-player";
      host.appendChild(inner);
      document.body.appendChild(host);
    }

    loadYouTubeIframeApi()
      .then((YT) => {
        if (this.player || this.ytFailed) {
          this.playerInitializing = false;
          return;
        }
        this.player = new YT.Player("omc-yt-player", {
          videoId: IN_THE_POOL_VIDEO_ID,
          width: 200,
          height: 113,
          playerVars: {
            autoplay: 0,
            controls: 0,
            disablekb: 1,
            fs: 0,
            modestbranding: 1,
            playsinline: 1,
            rel: 0,
            start: SOFT_START_SEC,
            end: SOFT_END_SEC,
            origin: window.location.origin,
          },
          events: {
            onReady: () => {
              this.playerInitializing = false;
              this.playerReady = true;
              const iframe = document.getElementById("omc-yt-player");
              if (iframe) {
                iframe.style.opacity = "0";
                iframe.style.pointerEvents = "none";
              }
              try {
                this.player?.setVolume(0);
              } catch {
                // ignore
              }
              if (this.wantPlaying) {
                this.beginYtPlayback();
              }
            },
            onStateChange: (event) => {
              // 1 = PLAYING, 2 = PAUSED, 0 = ENDED
              if (event.data === 1) {
                this.isYtActuallyPlaying = true;
                this.clearFallbackDelay();
                this.stopFallbackSynth();
                this.startWatcher();
              } else if (event.data === 0) {
                this.isYtActuallyPlaying = false;
                if (this.wantPlaying && this.player) {
                  this.currentVolume = 0;
                  try {
                    this.player.setVolume(0);
                    this.player.seekTo(SOFT_START_SEC, true);
                    this.player.playVideo();
                  } catch {
                    // ignore
                  }
                }
              } else if (event.data === 2) {
                this.isYtActuallyPlaying = false;
              }
            },
            onError: () => {
              this.playerInitializing = false;
              this.ytFailed = true;
              this.isYtActuallyPlaying = false;
              this.stopWatcher();
              if (this.wantPlaying) {
                this.startFallbackSynth();
              }
            },
          },
        });
      })
      .catch(() => {
        this.playerInitializing = false;
        this.ytFailed = true;
        if (this.wantPlaying) {
          this.startFallbackSynth();
        }
      });
  }

  start() {
    if (typeof window === "undefined") return;
    this.wantPlaying = true;
    this.clearStopFade();

    if (this.ytFailed) {
      this.startFallbackSynth();
      return;
    }

    this.preload();
    this.scheduleFallbackIfStalled();

    if (this.playerReady && this.player) {
      this.beginYtPlayback();
    }
  }

  ensureStarted() {
    if (!this.wantPlaying) return;
    if (this.isYtActuallyPlaying || this.fallbackPlaying) return;
    if (this.ytFailed) {
      this.startFallbackSynth();
      return;
    }
    if (this.playerReady && this.player) {
      this.beginYtPlayback();
    }
  }

  isActivelyPlaying(): boolean {
    return this.isYtActuallyPlaying || this.fallbackPlaying;
  }

  stop() {
    this.wantPlaying = false;
    this.clearFallbackDelay();
    this.stopWatcher();
    this.stopFallbackSynth();

    if (!this.playerReady || !this.player) return;

    this.clearStopFade();
    let vol = this.currentVolume;
    if (vol <= 0) {
      try {
        this.player.pauseVideo();
      } catch {
        // ignore
      }
      this.isYtActuallyPlaying = false;
      return;
    }

    this.stopFadeId = window.setInterval(() => {
      vol = Math.max(0, vol - 5);
      this.currentVolume = vol;
      try {
        this.player?.setVolume(vol);
        if (vol <= 0) {
          this.clearStopFade();
          this.player?.pauseVideo();
          this.isYtActuallyPlaying = false;
        }
      } catch {
        this.clearStopFade();
      }
    }, 50);
  }

  private beginYtPlayback() {
    if (!this.player || !this.playerReady) return;
    try {
      const t = this.player.getCurrentTime();
      if (typeof t !== "number" || t < SOFT_START_SEC || t >= SOFT_FADE_OUT_SEC) {
        this.player.seekTo(SOFT_START_SEC, true);
      }
      this.player.unMute();
      this.player.setVolume(this.currentVolume);
      this.player.playVideo();
      this.startWatcher();
    } catch {
      // Autoplay or transient API error; fallback timer handles recovery
    }
  }

  private startWatcher() {
    if (typeof window === "undefined" || this.watcherId !== null) return;
    this.watcherId = window.setInterval(() => {
      if (!this.wantPlaying || !this.player || !this.playerReady) return;
      try {
        const state = this.player.getPlayerState();
        if (state === 1) {
          this.isYtActuallyPlaying = true;
          this.clearFallbackDelay();
          this.stopFallbackSynth();
        }

        const t = this.player.getCurrentTime();
        if (t >= SOFT_END_SEC) {
          this.currentVolume = 0;
          this.player.setVolume(0);
          this.player.seekTo(SOFT_START_SEC, true);
          this.player.playVideo();
          return;
        }

        if (t >= SOFT_FADE_OUT_SEC) {
          const progress = Math.min(
            1,
            (t - SOFT_FADE_OUT_SEC) / (SOFT_END_SEC - SOFT_FADE_OUT_SEC)
          );
          const nextVol = Math.max(0, Math.round(TARGET_VOLUME * (1 - progress)));
          if (nextVol !== this.currentVolume) {
            this.currentVolume = nextVol;
            this.player.setVolume(nextVol);
          }
          return;
        }

        if (this.currentVolume < TARGET_VOLUME) {
          this.currentVolume = Math.min(TARGET_VOLUME, this.currentVolume + 3);
          this.player.setVolume(this.currentVolume);
        }
      } catch {
        // ignore transient errors
      }
    }, 200);
  }

  private stopWatcher() {
    if (this.watcherId !== null && typeof window !== "undefined") {
      window.clearInterval(this.watcherId);
      this.watcherId = null;
    }
  }

  private clearStopFade() {
    if (this.stopFadeId !== null && typeof window !== "undefined") {
      window.clearInterval(this.stopFadeId);
      this.stopFadeId = null;
    }
  }

  private scheduleFallbackIfStalled() {
    if (typeof window === "undefined" || this.fallbackDelayId !== null) return;
    this.fallbackDelayId = window.setTimeout(() => {
      this.fallbackDelayId = null;
      if (this.wantPlaying && !this.isYtActuallyPlaying) {
        this.startFallbackSynth();
      }
    }, 6500);
  }

  private clearFallbackDelay() {
    if (this.fallbackDelayId !== null && typeof window !== "undefined") {
      window.clearTimeout(this.fallbackDelayId);
      this.fallbackDelayId = null;
    }
  }

  private startFallbackSynth() {
    if (this.fallbackPlaying || typeof window === "undefined") return;

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0;
      this.masterGain.connect(this.ctx.destination);

      // Soft warm chord pad
      const freqs = [130.81, 196.0, 293.66, 329.63];
      for (const f of freqs) {
        const osc = this.ctx.createOscillator();
        const oscGain = this.ctx.createGain();
        osc.type = "sine";
        osc.frequency.value = f;

        const lfo = this.ctx.createOscillator();
        const lfoGain = this.ctx.createGain();
        lfo.frequency.value = 0.08 + Math.random() * 0.05;
        lfoGain.gain.value = 0.35;
        lfo.connect(lfoGain);
        lfoGain.connect(osc.frequency);
        lfo.start();

        oscGain.gain.value = 0.035;
        osc.connect(oscGain);
        oscGain.connect(this.masterGain);
        osc.start();
      }
    }

    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }

    if (this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, now);
      this.masterGain.gain.linearRampToValueAtTime(0.4, now + 1.2);
    }
    this.fallbackPlaying = true;
  }

  private stopFallbackSynth() {
    if (!this.fallbackPlaying || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, now);
    this.masterGain.gain.linearRampToValueAtTime(0, now + 0.5);
    this.fallbackPlaying = false;
  }
}

export const ambientAudio = new AmbientSoundEngine();
