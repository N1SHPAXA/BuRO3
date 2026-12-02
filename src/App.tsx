import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import {
  ArrowRight,
  ArrowUp,
  BookOpen,
  Calculator,
  Check,
  Code2,
  Coins,
  Compass,
  Copy,
  FileText,
  Film,
  Globe,
  Heart,
  Image,
  Menu,
  Mic,
  MicOff,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Share2,
  Sparkles,
  Square,
  Trash2,
  X,
} from "lucide-react";
import {
  auth,
  getAuthIdToken,
  signInWithGooglePopup,
  signOutFirebase,
  testFirestoreConnection,
} from "./lib/firebase";
import {
  chargeCloudQuota,
  createCloudChat,
  createSafeId,
  DAILY_FREE_LIMIT,
  DEFAULT_SETTINGS,
  deleteCloudChat,
  deleteCloudMemory,
  loadLocalChats,
  loadLocalMemories,
  loadLocalSettings,
  loadLocalWallet,
  normalizeWalletState,
  purchaseCloudTokens,
  saveCloudMemory,
  saveCloudMessage,
  saveLocalChats,
  saveLocalMemories,
  saveLocalSettings,
  saveLocalWallet,
  subscribeToCloudChats,
  subscribeToCloudMemories,
  subscribeToCloudMessages,
  subscribeToCloudUserProfile,
  syncUserProfile,
  updateCloudChatMeta,
  updateCloudSettings,
} from "./lib/storage";
import type {
  AssistantMode,
  AttachmentItem,
  AuthUserInfo,
  BuxModelId,
  ChatMessage,
  ChatSession,
  GroundingSource,
  LearnedMemory,
  MemoryCategory,
  ThinkingLevelMode,
  UserSettings,
  WalletQuotaState,
} from "./types";
import { DragonEmblem } from "./components/DragonEmblem";
import { GalacticAstrolabe, GalacticBackdrop } from "./components/GalacticBackdrop";
import { MarkdownRenderer } from "./components/MarkdownRenderer";
import { ASSISTANT_MODES, ExploreModal } from "./components/ExploreModal";
import { KnowledgeModal } from "./components/KnowledgeModal";
import { SearchModal } from "./components/SearchModal";
import { SettingsModal } from "./components/SettingsModal";
import { AuthGateModal } from "./components/AuthGateModal";
import { TokenWalletModal } from "./components/TokenWalletModal";

const BUX_MODEL_STORAGE_KEY = "buro3_bux_model_v1";

const BUX_MODELS: Array<{
  id: BuxModelId;
  name: string;
  shortTag: string;
  desc: string;
  accent: string;
  metered: boolean;
}> = [
  {
    id: "arpit",
    name: "BuX-1 ARPIT",
    shortTag: "Math & Logic",
    desc: "Mathematics, formal proofs, equations, and patterns",
    accent: "text-[#a98bff]",
    metered: false,
  },
  {
    id: "bonish",
    name: "BuX-1 BONISH",
    shortTag: "Chill Dude",
    desc: "Laid-back, witty, grounded chill dude & everyday companion",
    accent: "text-[#ff9ec7]",
    metered: false,
  },
  {
    id: "uday",
    name: "BuX-1 UDAY",
    shortTag: "Universal Flagship",
    desc: "Everything else from everyday basics to top-tier research",
    accent: "text-[#f2eaff]",
    metered: false,
  },
  {
    id: "sulav",
    name: "BuX-1 SULAV",
    shortTag: "Images & Video",
    desc: "Visual art, SVG, motion scenes, and image inspection",
    accent: "text-[#79e4ff]",
    metered: true,
  },
  {
    id: "khali",
    name: "BuX-1 KHALI",
    shortTag: "Code, Apps & Games",
    desc: "Exceptional programming, web dev, interactive apps & games",
    accent: "text-[#7df7c6]",
    metered: true,
  },
];

function normalizeClientBuxModel(id?: string | null): BuxModelId {
  if (id === "arpit" || id === "sulav" || id === "khali" || id === "bonish" || id === "uday") {
    return id;
  }
  if (id === "bishesh") return "bonish";
  if (id === "x") return "uday";
  return "uday";
}

function getBuxModelMeta(id?: string) {
  const normalized = normalizeClientBuxModel(id);
  return BUX_MODELS.find((m) => m.id === normalized) || BUX_MODELS[2];
}

function loadInitialBuxModel(): BuxModelId {
  try {
    const saved = localStorage.getItem(BUX_MODEL_STORAGE_KEY);
    if (saved) {
      return normalizeClientBuxModel(saved);
    }
  } catch {
    // ignore storage access issues
  }
  return "uday";
}

const GUEST_USER: AuthUserInfo = {
  uid: "local",
  displayName: "Local Explorer",
  email: "",
  photoURL: "",
  isGuest: true,
};

const TEXT_EXTENSIONS = new Set([
  "txt",
  "md",
  "json",
  "ts",
  "tsx",
  "js",
  "jsx",
  "py",
  "html",
  "css",
  "scss",
  "csv",
  "xml",
  "yaml",
  "yml",
  "sql",
  "sh",
  "env",
  "rs",
  "go",
  "java",
  "cpp",
  "c",
  "h",
]);

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const res = String(reader.result || "");
      const idx = res.indexOf(",");
      resolve(idx >= 0 ? res.slice(idx + 1) : res);
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function readFileAsText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(file);
  });
}

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<AuthUserInfo>(GUEST_USER);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [chats, setChats] = useState<ChatSession[]>([]);
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [cloudMessages, setCloudMessages] = useState<ChatMessage[]>([]);
  const [streamingContent, setStreamingContent] = useState("");
  const [streamingSources, setStreamingSources] = useState<GroundingSource[]>([]);
  const [streamingLearned, setStreamingLearned] = useState<string | null>(null);
  const [streamingRedirect, setStreamingRedirect] = useState<{
    fromModel: BuxModelId;
    toModel: BuxModelId;
    reason: string;
  } | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isWaitingFirstToken, setIsWaitingFirstToken] = useState(false);
  const [thinkingStage, setThinkingStage] = useState("Deep reasoning...");
  const [chatError, setChatError] = useState<string | null>(null);

  const [memories, setMemories] = useState<LearnedMemory[]>([]);
  const [settings, setSettings] = useState<UserSettings>(DEFAULT_SETTINGS);
  const [wallet, setWallet] = useState<WalletQuotaState>(loadLocalWallet);
  const [buxModel, setBuxModel] = useState<BuxModelId>(loadInitialBuxModel);
  const [mode, setMode] = useState<AssistantMode>("general");
  const [thinkingLevel, setThinkingLevel] = useState<ThinkingLevelMode>("HIGH");
  const [enableSearch, setEnableSearch] = useState(false);
  const [enableAutoLearn, setEnableAutoLearn] = useState(true);

  const [inputValue, setInputValue] = useState("");
  const [attachments, setAttachments] = useState<AttachmentItem[]>([]);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [showModelMenu, setShowModelMenu] = useState(false);
  const [showWalletModal, setShowWalletModal] = useState(false);
  const [walletLimitNotice, setWalletLimitNotice] = useState<string | null>(null);
  const [showSearchModal, setShowSearchModal] = useState(false);
  const [showExploreModal, setShowExploreModal] = useState(false);
  const [showKnowledgeModal, setShowKnowledgeModal] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [copiedMessageId, setCopiedMessageId] = useState<string | null>(null);

  const [toast, setToast] = useState<{
    message: string;
    isError: boolean;
  } | null>(null);

  const toastTimerRef = useRef<number | null>(null);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const modelMenuRef = useRef<HTMLDivElement | null>(null);
  const walletRef = useRef<WalletQuotaState>(wallet);
  const abortControllerRef = useRef<AbortController | null>(null);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);
  const prevUidRef = useRef<string>("local");

  useEffect(() => {
    walletRef.current = wallet;
  }, [wallet]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const showToast = useCallback((message: string, isError = false) => {
    setToast({ message, isError });
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 3200);
  }, []);

  // Initialize Firebase connection test + Auth state listener
  useEffect(() => {
    testFirestoreConnection();

    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      const nextUid = fbUser ? fbUser.uid : "local";
      const uidChanged = prevUidRef.current !== nextUid;
      prevUidRef.current = nextUid;
      if (uidChanged) {
        if (abortControllerRef.current) {
          abortControllerRef.current.abort();
        }
        setActiveChatId(null);
        setCloudMessages([]);
        setChatError(null);
        setWalletLimitNotice(null);
      }

      if (fbUser) {
        const nextUser: AuthUserInfo = {
          uid: fbUser.uid,
          displayName:
            fbUser.displayName || fbUser.email?.split("@")[0] || "BuRo3 Explorer",
          email: fbUser.email || "",
          photoURL: fbUser.photoURL || "",
          isGuest: false,
        };
        setUser(nextUser);
        setShowAuthModal(false);
        setAuthError(null);
        void testFirestoreConnection();

        let synced = false;
        let lastSyncErr: unknown = null;
        for (let attempt = 0; attempt < 2; attempt++) {
          try {
            const {
              settings: loadedSettings,
              wallet: loadedWallet,
              bonusAwarded,
            } = await syncUserProfile(nextUser);
            setSettings(loadedSettings);
            setWallet(loadedWallet);
            walletRef.current = loadedWallet;
            setThinkingLevel(loadedSettings.preferredThinkingLevel);
            setEnableAutoLearn(loadedSettings.autoLearn);
            setEnableSearch(loadedSettings.enableSearch);
            if (bonusAwarded > 0) {
              showToast(
                `Welcome! +${bonusAwarded} Free Tokens added to your wallet.`
              );
            }
            synced = true;
            break;
          } catch (err) {
            lastSyncErr = err;
            if (attempt === 0) {
              await new Promise((r) => setTimeout(r, 700));
            }
          }
        }
        if (!synced && lastSyncErr) {
          console.error("Profile sync failed:", lastSyncErr);
          showToast(
            "Signed in, but cloud profile sync failed. Check your connection or reload.",
            true
          );
        }
      } else {
        setUser(GUEST_USER);
        const localSettings = loadLocalSettings();
        const localWallet = loadLocalWallet();
        setSettings(localSettings);
        setWallet(localWallet);
        walletRef.current = localWallet;
        setThinkingLevel(localSettings.preferredThinkingLevel);
        setEnableAutoLearn(localSettings.autoLearn);
        setEnableSearch(localSettings.enableSearch);
        setChats(loadLocalChats());
        setMemories(loadLocalMemories());
        if (!sessionStorage.getItem("nepex_auth_dismissed")) {
          setShowAuthModal(true);
        }
      }
      setAuthReady(true);
    });

    return () => unsub();
  }, [showToast]);

  // Close model menu on outside click or Escape
  useEffect(() => {
    if (!showModelMenu) return;
    const onPointerDown = (e: MouseEvent) => {
      if (
        modelMenuRef.current &&
        !modelMenuRef.current.contains(e.target as Node)
      ) {
        setShowModelMenu(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowModelMenu(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [showModelMenu]);

  // Cloud Firestore subscriptions when signed in
  useEffect(() => {
    if (!authReady || user.isGuest) return;

    const unsubProfile = subscribeToCloudUserProfile(
      user.uid,
      ({ settings: nextSettings, wallet: nextWallet }) => {
        setSettings(nextSettings);
        setWallet(nextWallet);
        walletRef.current = nextWallet;
      },
      (err) => showToast(`Wallet sync issue: ${err.message}`, true)
    );

    const unsubChats = subscribeToCloudChats(
      user.uid,
      (cloudList) => {
        setChats(cloudList);
      },
      (err) => showToast(`Sync issue: ${err.message}`, true)
    );

    const unsubMemories = subscribeToCloudMemories(
      user.uid,
      (memList) => {
        setMemories(memList);
      },
      (err) => showToast(`Memory sync issue: ${err.message}`, true)
    );

    return () => {
      unsubProfile();
      unsubChats();
      unsubMemories();
    };
  }, [authReady, user.isGuest, user.uid, showToast]);

  // Cloud active chat messages subscription
  useEffect(() => {
    if (user.isGuest || !activeChatId) {
      setCloudMessages([]);
      return;
    }

    const unsubMsgs = subscribeToCloudMessages(
      user.uid,
      activeChatId,
      (msgs) => {
        setCloudMessages(msgs);
      },
      (err) => showToast(`Could not load messages: ${err.message}`, true)
    );

    return () => unsubMsgs();
  }, [user.isGuest, user.uid, activeChatId, showToast]);

  // Keyboard shortcut Cmd/Ctrl + K for chat search
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setShowSearchModal((v) => !v);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Responsive sidebar initial state on narrow viewports
  useEffect(() => {
    if (window.innerWidth < 768) {
      setSidebarOpen(false);
    }
  }, []);

  const activeChat = useMemo(
    () => chats.find((c) => c.id === activeChatId) || null,
    [chats, activeChatId]
  );

  const activeMessages: ChatMessage[] = useMemo(() => {
    if (!activeChatId) return [];
    if (user.isGuest) {
      return activeChat?.messages || [];
    }
    return cloudMessages;
  }, [activeChatId, user.isGuest, activeChat, cloudMessages]);

  // Auto-scroll to bottom when messages or stream update
  useEffect(() => {
    const el = chatScrollRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [activeMessages.length, streamingContent, isWaitingFirstToken]);

  // Auto-resize textarea
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 150)}px`;
  }, [inputValue]);

  const handleGoogleSignIn = async () => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      await signInWithGooglePopup();
      showToast("Signed in with Google.");
    } catch (err) {
      const rawMsg =
        err instanceof Error ? err.message : "Google sign-in failed.";
      const friendlyMsg = rawMsg.includes("auth/unauthorized-domain")
        ? "This domain isn't authorized for Google Sign-In yet. Add this domain in Firebase Auth settings, or choose Continue without Sign In below."
        : rawMsg.includes("auth/popup-blocked")
        ? "Sign-in popup was blocked by your browser. Allow popups for this site to claim 351 free tokens, or Continue without Sign In."
        : rawMsg.includes("auth/popup-closed-by-user") ||
          rawMsg.includes("auth/cancelled-popup-request")
        ? "Sign-in was canceled. Sign in with Google to claim 351 free tokens, or Continue without Sign In."
        : rawMsg.includes("auth/network-request-failed")
        ? "Network error during Google Sign-In. Check your internet connection and try again."
        : rawMsg;
      setAuthError(friendlyMsg);
      showToast(friendlyMsg, true);
    } finally {
      setAuthLoading(false);
    }
  };

  const handleContinueLocal = () => {
    sessionStorage.setItem("nepex_auth_dismissed", "1");
    setShowAuthModal(false);
  };

  const handleSignOut = async () => {
    try {
      await signOutFirebase();
      setActiveChatId(null);
      setCloudMessages([]);
      setShowSettingsModal(false);
      sessionStorage.removeItem("nepex_auth_dismissed");
      setShowAuthModal(true);
      showToast("Signed out.");
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Could not sign out.",
        true
      );
    }
  };

  const handleAddMemory = useCallback(
    async (
      category: MemoryCategory,
      topic: string,
      content: string,
      source: "manual" | "auto"
    ) => {
      const now = Date.now();
      const mem: LearnedMemory = {
        id: createSafeId("mem"),
        category,
        topic: topic.slice(0, 120),
        content: content.slice(0, 2000),
        source,
        createdAt: now,
        updatedAt: now,
      };

      if (user.isGuest) {
        setMemories((prev) => {
          const next = [mem, ...prev];
          saveLocalMemories(next);
          return next;
        });
      } else {
        await saveCloudMemory(user.uid, mem);
      }
    },
    [user.isGuest, user.uid]
  );

  const handleDeleteMemory = useCallback(
    async (id: string) => {
      if (user.isGuest) {
        setMemories((prev) => {
          const next = prev.filter((m) => m.id !== id);
          saveLocalMemories(next);
          return next;
        });
      } else {
        await deleteCloudMemory(user.uid, id);
      }
      showToast("Memory removed.");
    },
    [user.isGuest, user.uid, showToast]
  );

  const handleSaveSettings = async (next: UserSettings) => {
    setSettings(next);
    setThinkingLevel(next.preferredThinkingLevel);
    setEnableAutoLearn(next.autoLearn);
    setEnableSearch(next.enableSearch);

    if (user.isGuest) {
      saveLocalSettings(next);
    } else {
      await updateCloudSettings(user.uid, next);
    }
    showToast("Settings saved.");
  };

  const applyQuotaCharge = useCallback(
    (model?: BuxModelId) => {
      if (model !== "sulav" && model !== "khali") return;
      const cur = normalizeWalletState(walletRef.current);
      const usedToday =
        model === "sulav" ? cur.sulavUsedToday : cur.khaliUsedToday;
      const optimistic: WalletQuotaState =
        usedToday < DAILY_FREE_LIMIT
          ? {
              ...cur,
              sulavUsedToday:
                model === "sulav" ? cur.sulavUsedToday + 1 : cur.sulavUsedToday,
              khaliUsedToday:
                model === "khali" ? cur.khaliUsedToday + 1 : cur.khaliUsedToday,
            }
          : {
              ...cur,
              tokenBalance: Math.max(0, cur.tokenBalance - 1),
              sulavUsedToday:
                model === "sulav" ? cur.sulavUsedToday + 1 : cur.sulavUsedToday,
              khaliUsedToday:
                model === "khali" ? cur.khaliUsedToday + 1 : cur.khaliUsedToday,
            };

      walletRef.current = optimistic;
      setWallet(optimistic);

      if (user.isGuest) {
        saveLocalWallet(optimistic);
      } else {
        void chargeCloudQuota(user.uid, model)
          .then((authoritative) => {
            if (authoritative) {
              walletRef.current = authoritative;
              setWallet(authoritative);
            }
          })
          .catch((err) => {
            console.error("Wallet quota sync error:", err);
          });
      }
    },
    [user.isGuest, user.uid]
  );

  const handleBuyTokens = useCallback(
    async (tokens: number, npr: number) => {
      if (user.isGuest) {
        const cur = normalizeWalletState(walletRef.current);
        const next: WalletQuotaState = {
          ...cur,
          tokenBalance: cur.tokenBalance + tokens,
          totalNprSpent: cur.totalNprSpent + npr,
        };
        walletRef.current = next;
        setWallet(next);
        saveLocalWallet(next);
      } else {
        const updated = await purchaseCloudTokens(user.uid, tokens, npr);
        walletRef.current = updated;
        setWallet(updated);
      }
      setWalletLimitNotice(null);
      setChatError(null);
      showToast(`Added ${tokens.toLocaleString()} tokens (Nrp. ${npr}).`);
    },
    [user.isGuest, user.uid, showToast]
  );

  const selectBuxModel = useCallback((nextModel: BuxModelId) => {
    setBuxModel(nextModel);
    try {
      localStorage.setItem(BUX_MODEL_STORAGE_KEY, nextModel);
    } catch {
      // ignore storage errors
    }
  }, []);

  const handleNewChat = () => {
    if (isGenerating && abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    setActiveChatId(null);
    setStreamingContent("");
    setStreamingSources([]);
    setStreamingLearned(null);
    setStreamingRedirect(null);
    setChatError(null);
    setInputValue("");
    setAttachments((prev) => {
      prev.forEach((a) => {
        if (a.previewUrl) URL.revokeObjectURL(a.previewUrl);
      });
      return [];
    });
    if (window.innerWidth < 768) {
      setSidebarOpen(false);
    }
  };

  const handleSelectChat = (id: string) => {
    if (id !== activeChatId && isGenerating && abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const found = chats.find((c) => c.id === id);
    setActiveChatId(id);
    setChatError(null);
    if (found?.mode) setMode(found.mode);
    if (window.innerWidth < 768) setSidebarOpen(false);
  };

  const handleDeleteChat = async (id: string) => {
    if (activeChatId === id) {
      if (isGenerating && abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      setActiveChatId(null);
    }
    try {
      if (user.isGuest) {
        setChats((prev) => {
          const next = prev.filter((c) => c.id !== id);
          saveLocalChats(next);
          return next;
        });
      } else {
        await deleteCloudChat(user.uid, id);
      }
      showToast("Chat deleted.");
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Could not delete chat.",
        true
      );
    }
  };

  const handleShareChat = async () => {
    if (!activeChat || activeMessages.length === 0) {
      showToast("Start a conversation first to share or export it.");
      return;
    }
    const transcript = [
      `# ${activeChat.title}`,
      `Exported from BuRo3 by NepeX`,
      "",
      ...activeMessages.map(
        (m) =>
          `### ${
            m.role === "user"
              ? "You"
              : `BuRo3 (${getBuxModelMeta(m.buxModel).name})`
          }\n${m.content}\n`
      ),
    ].join("\n");

    try {
      await navigator.clipboard.writeText(transcript);
      showToast("Conversation copied as Markdown.");
    } catch {
      const blob = new Blob([transcript], { type: "text/markdown" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${activeChat.title.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}.md`;
      a.click();
      URL.revokeObjectURL(url);
      showToast("Conversation downloaded as Markdown.");
    }
  };

  const handleFilesSelected = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const nextItems: AttachmentItem[] = [];

    for (const file of Array.from(files).slice(0, 6)) {
      if (file.size > 15 * 1024 * 1024) {
        showToast(`${file.name} exceeds 15 MB limit.`, true);
        continue;
      }
      const ext = file.name.split(".").pop()?.toLowerCase() || "";
      const isText =
        file.type.startsWith("text/") ||
        TEXT_EXTENSIONS.has(ext) ||
        file.type === "application/json";

      try {
        if (isText) {
          const textContent = await readFileAsText(file);
          nextItems.push({
            id: createSafeId("att"),
            name: file.name,
            mimeType: file.type || "text/plain",
            size: file.size,
            textContent,
          });
        } else {
          const dataBase64 = await readFileAsBase64(file);
          const previewUrl = file.type.startsWith("image/")
            ? URL.createObjectURL(file)
            : undefined;
          nextItems.push({
            id: createSafeId("att"),
            name: file.name,
            mimeType: file.type || "application/octet-stream",
            size: file.size,
            dataBase64,
            previewUrl,
          });
        }
      } catch {
        showToast(`Could not read ${file.name}.`, true);
      }
    }

    if (nextItems.length > 0) {
      setAttachments((prev) => [...prev, ...nextItems].slice(0, 6));
    }
  };

  const removeAttachment = (id: string) => {
    setAttachments((prev) => {
      const found = prev.find((a) => a.id === id);
      if (found?.previewUrl) URL.revokeObjectURL(found.previewUrl);
      return prev.filter((a) => a.id !== id);
    });
  };

  const toggleVoiceInput = () => {
    if (isListening && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => {
        continuous: boolean;
        interimResults: boolean;
        lang: string;
        onresult: (e: {
          results: ArrayLike<ArrayLike<{ transcript: string }>>;
        }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        continuous: boolean;
        interimResults: boolean;
        lang: string;
        onresult: (e: {
          results: ArrayLike<ArrayLike<{ transcript: string }>>;
        }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
    };

    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      showToast("Voice dictation is not supported in this browser.", true);
      return;
    }

    const rec = new SpeechRec();
    rec.continuous = false;
    rec.interimResults = false;
    rec.lang = "en-US";
    rec.onresult = (event) => {
      const parts: string[] = [];
      for (let i = 0; i < event.results.length; i++) {
        const res = event.results[i];
        if (res && res[0]) parts.push(res[0].transcript);
      }
      const spoken = parts.join(" ").trim();
      if (spoken) {
        setInputValue((prev) => (prev ? `${prev} ${spoken}` : spoken));
      }
    };
    rec.onerror = () => {
      setIsListening(false);
      showToast("Voice capture stopped or microphone permission denied.", true);
    };
    rec.onend = () => {
      setIsListening(false);
    };
    recognitionRef.current = rec;
    setIsListening(true);
    rec.start();
  };

  const sendMessage = async (
    overrideText?: string,
    overrideMode?: AssistantMode,
    overrideBuxModel?: BuxModelId,
    options?: { skipUserAppend?: boolean }
  ) => {
    const text = (overrideText ?? inputValue).trim();
    const currentAttachments = overrideText ? [] : attachments;
    const skipUserAppend = Boolean(options?.skipUserAppend);

    if ((!text && currentAttachments.length === 0) || isGenerating) return;

    const effectiveText =
      text ||
      `Analyze the attached ${currentAttachments.length === 1 ? "file" : "files"}: ${currentAttachments
        .map((a) => a.name)
        .join(", ")}`;

    const effectiveMode = overrideMode || mode;
    const requestedBuxModel = overrideBuxModel || buxModel;
    if (overrideBuxModel) {
      selectBuxModel(overrideBuxModel);
    }
    const now = Date.now();
    const chatId = activeChatId || createSafeId("chat");
    const isNewChat = !activeChatId;

    const historyBefore = activeMessages;
    let conversationPayload: Array<{ role: "user" | "assistant"; content: string }>;

    if (skipUserAppend && historyBefore.length > 0) {
      conversationPayload = historyBefore.map((m) => ({
        role: m.role,
        content: m.content,
      }));
    } else {
      const userMsg: ChatMessage = {
        id: createSafeId("msg"),
        role: "user",
        content: effectiveText,
        attachmentsSummary:
          currentAttachments.length > 0
            ? currentAttachments.map((a) => a.name).join(", ")
            : undefined,
        createdAt: now,
      };
      conversationPayload = [...historyBefore, userMsg].map((m) => ({
        role: m.role,
        content: m.content,
      }));

      if (!overrideText) {
        setInputValue("");
        setAttachments([]);
      }

      // Persist user turn cleanly
      if (user.isGuest) {
        setChats((prev) => {
          let next: ChatSession[];
          if (isNewChat) {
            const newChat: ChatSession = {
              id: chatId,
              title: effectiveText.slice(0, 64),
              mode: effectiveMode,
              messageCount: 1,
              createdAt: now,
              updatedAt: now,
              messages: [userMsg],
            };
            next = [newChat, ...prev];
          } else {
            next = prev.map((c) =>
              c.id === chatId
                ? {
                    ...c,
                    updatedAt: now,
                    messageCount: c.messages.length + 1,
                    messages: [...c.messages, userMsg],
                  }
                : c
            );
          }
          saveLocalChats(next);
          return next;
        });
        setActiveChatId(chatId);
      } else {
        try {
          if (isNewChat) {
            await createCloudChat(
              user.uid,
              chatId,
              effectiveText.slice(0, 64),
              effectiveMode
            );
            setActiveChatId(chatId);
          }
          await saveCloudMessage(user.uid, chatId, userMsg);
          await updateCloudChatMeta(user.uid, chatId, {
            messageCount: historyBefore.length + 1,
          });
        } catch (cloudErr) {
          console.error("Cloud message sync skipped:", cloudErr);
          setActiveChatId(chatId);
        }
      }
    }

    setIsGenerating(true);
    setIsWaitingFirstToken(true);
    setChatError(null);
    setThinkingStage(
      `${getBuxModelMeta(requestedBuxModel).name} · ${
        thinkingLevel === "XHIGH" ? "Deep reasoning..." : "Synthesizing..."
      }`
    );
    setStreamingContent("");
    setStreamingSources([]);
    setStreamingLearned(null);
    setStreamingRedirect(null);

    const controller = new AbortController();
    abortControllerRef.current = controller;

    const streamState: {
      accumulatedText: string;
      collectedSources: GroundingSource[];
      learnedTopic: string | undefined;
      activeBuxModel: BuxModelId;
      tokenLimitBlocked: boolean;
      redirectInfo: {
        fromModel: BuxModelId;
        toModel: BuxModelId;
        reason: string;
      } | null;
    } = {
      accumulatedText: "",
      collectedSources: [],
      learnedTopic: undefined,
      activeBuxModel: requestedBuxModel,
      tokenLimitBlocked: false,
      redirectInfo: null,
    };

    try {
      const requestPayload = JSON.stringify({
        messages: conversationPayload,
        attachments: currentAttachments.map((a) => ({
          name: a.name,
          mimeType: a.mimeType,
          dataBase64: a.dataBase64,
          textContent: a.textContent,
        })),
        memories: memories.map((m) => ({
          category: m.category,
          topic: m.topic,
          content: m.content,
        })),
        buxModel: requestedBuxModel,
        wallet: normalizeWalletState(walletRef.current),
        mode: effectiveMode,
        thinkingLevel,
        enableSearch,
        enableAutoLearn,
        customSystemInstruction: settings.customSystemInstruction,
        userName: user.isGuest ? "" : user.displayName,
      });

      const idToken = !user.isGuest ? await getAuthIdToken() : null;
      const reqHeaders: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (idToken) {
        reqHeaders.Authorization = `Bearer ${idToken}`;
      }

      let response: Response | null = null;
      let lastFetchErr: unknown = null;
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          const resAttempt = await fetch("/api/chat", {
            method: "POST",
            headers: reqHeaders,
            signal: controller.signal,
            body: requestPayload,
          });
          if (
            (resAttempt.status === 404 ||
              resAttempt.status === 502 ||
              resAttempt.status === 503 ||
              resAttempt.status === 504) &&
            attempt < 2
          ) {
            setThinkingStage("Waking up BuRo3 engine...");
            await new Promise((r) => setTimeout(r, 900 * (attempt + 1)));
            continue;
          }
          response = resAttempt;
          break;
        } catch (fetchErr) {
          if ((fetchErr as Error)?.name === "AbortError") throw fetchErr;
          lastFetchErr = fetchErr;
          if (attempt < 2) {
            setThinkingStage("Reconnecting to BuRo3 engine...");
            await new Promise((r) => setTimeout(r, 800 * (attempt + 1)));
          }
        }
      }

      if (!response) {
        throw lastFetchErr instanceof Error
          ? lastFetchErr
          : new Error("Failed to connect to BuRo3 engine.");
      }

      if (!response.ok || !response.body) {
        const rawBody = await response.text().catch(() => "");
        let errPayload: { error?: string; code?: string } = {};
        try {
          errPayload = JSON.parse(rawBody) as { error?: string; code?: string };
        } catch {
          const looksLikeHtml = /<!doctype|<html/i.test(rawBody);
          errPayload = {
            error:
              response.status === 404 && looksLikeHtml
                ? "BuRo3 backend API (/api/chat) returned HTTP 404. Check that Netlify Functions (netlify.toml + netlify/functions/api.ts) or the full-stack server are deployed."
                : looksLikeHtml
                ? `BuRo3 engine is warming up (HTTP ${response.status}). Please retry in a moment.`
                : rawBody.trim().slice(0, 220) ||
                  `BuRo3 engine error (HTTP ${response.status}).`,
          };
        }
        if (response.status === 402 || errPayload.code === "INSUFFICIENT_TOKENS") {
          const msg =
            errPayload.error ||
            "Daily free limit reached. Buy tokens (starting at Nrp. 100 = 10 Tokens, up to Nrp. 5,000) to continue.";
          setWalletLimitNotice(msg);
          setShowWalletModal(true);
          setChatError(msg);
          return;
        }
        throw new Error(errPayload.error || `Request failed (${response.status})`);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      const processSseEvent = async (evt: string) => {
        const line = evt
          .split(/\r?\n/)
          .find((l) => l.startsWith("data: "));
        if (!line) return;

        let parsed: {
          type: string;
          stage?: string;
          text?: string;
          error?: string;
          model?: BuxModelId;
          fromModel?: BuxModelId;
          toModel?: BuxModelId;
          freeLimit?: number;
          reason?: string;
          sources?: GroundingSource[];
          memory?: {
            category: MemoryCategory;
            topic: string;
            content: string;
          };
        };

        try {
          parsed = JSON.parse(line.slice(6));
        } catch {
          return;
        }

        if (parsed.type === "model_redirect" && parsed.toModel) {
          const fromModel = parsed.fromModel || streamState.activeBuxModel;
          const toModel = parsed.toModel;
          const reason =
            parsed.reason || `Handled by ${getBuxModelMeta(toModel).name}`;
          streamState.activeBuxModel = toModel;
          streamState.redirectInfo = { fromModel, toModel, reason };
          streamState.accumulatedText = "";
          setStreamingContent("");
          setIsWaitingFirstToken(true);
          setStreamingRedirect(streamState.redirectInfo);
          selectBuxModel(toModel);
          showToast(
            `Redirected from ${getBuxModelMeta(fromModel).name} to ${getBuxModelMeta(toModel).name}`
          );
        } else if (parsed.type === "token_limit_reached") {
          streamState.tokenLimitBlocked = true;
          const targetMeta = getBuxModelMeta(parsed.toModel || "khali");
          const msg = `This task belongs to ${targetMeta.name}, and your ${parsed.freeLimit || DAILY_FREE_LIMIT} free daily rounds are used up. Buy tokens (starting at Nrp. 100 = 10 Tokens, up to Nrp. 5,000) to continue.`;
          setWalletLimitNotice(msg);
          setShowWalletModal(true);
          setChatError(msg);
        } else if (parsed.type === "quota_charge" && parsed.model) {
          applyQuotaCharge(parsed.model);
        } else if (parsed.type === "stage" && parsed.stage) {
          setThinkingStage(parsed.stage);
        } else if (parsed.type === "delta" && parsed.text) {
          setIsWaitingFirstToken(false);
          streamState.accumulatedText += parsed.text;
          setStreamingContent(streamState.accumulatedText);
        } else if (parsed.type === "sources" && Array.isArray(parsed.sources)) {
          streamState.collectedSources = parsed.sources;
          setStreamingSources(streamState.collectedSources);
        } else if (parsed.type === "memory_learned" && parsed.memory) {
          streamState.learnedTopic = parsed.memory.topic;
          setStreamingLearned(streamState.learnedTopic);
          try {
            await handleAddMemory(
              parsed.memory.category,
              parsed.memory.topic,
              parsed.memory.content,
              "auto"
            );
          } catch (memErr) {
            console.error("Auto-memory save skipped:", memErr);
          }
        } else if (parsed.type === "error") {
          throw new Error(parsed.error || "Model stream error.");
        }
      };

      while (true) {
        const { done, value } = await reader.read();
        if (done) {
          buffer += decoder.decode();
          if (buffer.trim()) {
            await processSseEvent(buffer);
          }
          break;
        }

        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split(/\r?\n\r?\n/);
        buffer = events.pop() || "";

        for (const evt of events) {
          await processSseEvent(evt);
        }
      }

      if (streamState.tokenLimitBlocked && !streamState.accumulatedText.trim()) {
        return;
      }

      const finalText =
        streamState.accumulatedText.trim() ||
        "I completed processing your request, though no text output was returned.";

      const assistantMsg: ChatMessage = {
        id: createSafeId("msg"),
        role: "assistant",
        content: finalText,
        buxModel: streamState.activeBuxModel,
        redirectedFrom: streamState.redirectInfo?.fromModel,
        redirectReason: streamState.redirectInfo?.reason,
        groundingSources:
          streamState.collectedSources.length > 0
            ? streamState.collectedSources
            : undefined,
        learnedTopic: streamState.learnedTopic,
        createdAt: Date.now(),
      };

      if (user.isGuest) {
        setChats((prev) => {
          const next = prev.map((c) =>
            c.id === chatId
              ? {
                  ...c,
                  updatedAt: Date.now(),
                  messageCount: c.messages.length + 1,
                  messages: [...c.messages, assistantMsg],
                }
              : c
          );
          saveLocalChats(next);
          return next;
        });
      } else {
        try {
          await saveCloudMessage(user.uid, chatId, assistantMsg);
          await updateCloudChatMeta(user.uid, chatId, {
            messageCount: historyBefore.length + 2,
          });
        } catch (cloudErr) {
          console.error("Cloud assistant message sync skipped:", cloudErr);
        }
      }
    } catch (err) {
      if ((err as Error)?.name === "AbortError") {
        if (streamState.accumulatedText.trim()) {
          const partialMsg: ChatMessage = {
            id: createSafeId("msg"),
            role: "assistant",
            content: streamState.accumulatedText.trim(),
            buxModel: streamState.activeBuxModel,
            redirectedFrom: streamState.redirectInfo?.fromModel,
            redirectReason: streamState.redirectInfo?.reason,
            createdAt: Date.now(),
          };
          if (user.isGuest) {
            setChats((prev) => {
              const next = prev.map((c) =>
                c.id === chatId
                  ? {
                      ...c,
                      messages: [...c.messages, partialMsg],
                      messageCount: c.messages.length + 1,
                    }
                  : c
              );
              saveLocalChats(next);
              return next;
            });
          } else {
            await saveCloudMessage(user.uid, chatId, partialMsg);
          }
        }
      } else {
        const errMsg =
          err instanceof Error ? err.message : "Failed to generate response.";
        setChatError(errMsg);
        showToast(errMsg, true);
      }
    } finally {
      setIsGenerating(false);
      setIsWaitingFirstToken(false);
      setStreamingContent("");
      setStreamingSources([]);
      setStreamingLearned(null);
      setStreamingRedirect(null);
      abortControllerRef.current = null;
      currentAttachments.forEach((a) => {
        if (a.previewUrl) URL.revokeObjectURL(a.previewUrl);
      });
    }
  };

  const handleRegenerateLast = () => {
    if (isGenerating || activeMessages.length === 0) return;
    const lastMessage = activeMessages[activeMessages.length - 1];
    const lastUser = [...activeMessages]
      .reverse()
      .find((m) => m.role === "user");
    if (lastUser) {
      sendMessage(lastUser.content, undefined, undefined, {
        skipUserAppend: lastMessage?.role === "user",
      });
    }
  };

  const handleCopyMessage = async (msgId: string, content: string) => {
    try {
      await navigator.clipboard.writeText(content);
      setCopiedMessageId(msgId);
      setTimeout(() => setCopiedMessageId(null), 1800);
    } catch {
      showToast("Clipboard permission unavailable.", true);
    }
  };

  const thinkingLabel =
    thinkingLevel === "XHIGH"
      ? "Deep"
      : thinkingLevel === "LOW"
      ? "Fast"
      : "Balanced";

  const activeModeObj =
    ASSISTANT_MODES.find((m) => m.id === mode) || ASSISTANT_MODES[0];

  return (
    <div className="relative flex h-screen w-full overflow-hidden text-[#f4f6ff]">
      {/* Galactic Starfield & Coordinate Horizon */}
      <GalacticBackdrop />

      {/* Hidden File Input for Multimodal Attachments */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="image/*,video/*,audio/*,.pdf,.txt,.md,.json,.ts,.tsx,.js,.jsx,.py,.html,.css,.csv,.sql,.yaml,.yml"
        className="hidden"
        onChange={(e) => {
          handleFilesSelected(e.target.files);
          e.target.value = "";
        }}
      />

      {/* Mobile Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-20 bg-black/65 md:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* SIDEBAR */}
      <aside
        className={`fixed inset-y-0 left-0 z-30 flex w-[268px] flex-col border-r border-[#79e4ff]/12 bg-[#060916]/95 px-3.5 pb-3.5 pt-4 backdrop-blur-xl transition-transform duration-200 md:static md:translate-x-0 ${
          sidebarOpen
            ? "translate-x-0"
            : "-translate-x-full md:-ml-[268px]"
        }`}
      >
        <div className="mb-5 flex items-center justify-between px-2">
          <div className="flex items-center gap-2.5">
            <DragonEmblem className="h-8 w-8 drop-shadow-[0_0_8px_rgba(121,228,255,0.38)]" />
            <div className="leading-none">
              <span className="font-display text-2xl font-extrabold tracking-tight text-[#f8f5ff] whitespace-nowrap">
                BuRo
                <span className="bg-gradient-to-br from-[#f2eaff] via-[#bca2ff] to-[#6fe5ff] bg-clip-text text-transparent">
                  3
                </span>
              </span>
              <div className="mt-0.5 text-[10px] font-medium tracking-wider text-[#8d93b8]">
                by NepeX
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close sidebar"
            className="rounded-lg p-1.5 text-[#aeb2d1] hover:bg-[#9185ff]/12 hover:text-white md:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <button
          type="button"
          onClick={handleNewChat}
          className="mb-1.5 flex w-full items-center gap-2.5 rounded-xl border border-[#ad94ff]/24 bg-gradient-to-r from-[#9371ff]/20 to-[#48b0da]/10 px-3 py-2.5 text-left text-[13px] font-semibold text-[#e6dbff] transition hover:brightness-110 whitespace-nowrap"
        >
          <Plus className="h-4 w-4 text-[#79e4ff] shrink-0" />
          <span>New chat</span>
        </button>

        <button
          type="button"
          onClick={() => setShowSearchModal(true)}
          className="mb-1 flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-[13px] font-medium text-[#c2c4df] transition hover:bg-[#7d71dc]/14 hover:text-white whitespace-nowrap"
        >
          <span className="flex items-center gap-2.5">
            <Search className="h-4 w-4 text-[#9ea2c4] shrink-0" />
            <span>Search</span>
          </span>
          <span className="font-mono text-[10px] text-[#777b9f]">⌘K</span>
        </button>

        <button
          type="button"
          onClick={() => setShowExploreModal(true)}
          className="mb-1 flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-[13px] font-medium text-[#c2c4df] transition hover:bg-[#7d71dc]/14 hover:text-white whitespace-nowrap"
        >
          <Compass className="h-4 w-4 text-[#79e4ff] shrink-0" />
          <span>Modes</span>
        </button>

        <button
          type="button"
          onClick={() => setShowKnowledgeModal(true)}
          className="mb-1 flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-[13px] font-medium text-[#c2c4df] transition hover:bg-[#7d71dc]/14 hover:text-white whitespace-nowrap"
        >
          <span className="flex items-center gap-2.5">
            <BookOpen className="h-4 w-4 text-[#b99aff] shrink-0" />
            <span>Memory</span>
          </span>
          <span className="font-mono text-[11px] text-[#8f93b6] tabular-nums">
            {memories.length}
          </span>
        </button>

        <div className="mb-1.5 mt-5 px-2.5 text-[11px] font-medium tracking-wide text-[#777da7]">
          Recent chats
        </div>

        <div className="flex-1 overflow-y-auto pr-1">
          {chats.length === 0 ? (
            <div className="px-2.5 py-2 text-xs text-[#777b9f]">
              Your conversations will appear here.
            </div>
          ) : (
            chats.map((chat) => {
              const active = chat.id === activeChatId;
              return (
                <div
                  key={chat.id}
                  className={`group mb-1 flex items-center gap-1 rounded-xl border transition-colors ${
                    active
                      ? "border-[#ad94ff]/20 bg-[#7d71dc]/16"
                      : "border-transparent hover:bg-[#7d71dc]/10"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => handleSelectChat(chat.id)}
                    className="min-w-0 flex-1 truncate px-2.5 py-2 text-left text-[12.5px] text-[#d5d6f0] hover:text-white"
                  >
                    ✦ {chat.title}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteChat(chat.id)}
                    title="Delete chat"
                    aria-label={`Delete chat ${chat.title}`}
                    className="mr-1 rounded-lg p-1.5 text-[#8589a8] opacity-0 transition group-hover:opacity-100 focus:opacity-100 hover:bg-red-500/15 hover:text-red-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })
          )}
        </div>

        <div className="mt-3 border-t border-[#a4aaff]/10 pt-3">
          <button
            type="button"
            onClick={() => {
              setWalletLimitNotice(null);
              setShowWalletModal(true);
            }}
            className="mb-1 flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-[13px] font-medium text-[#c2c4df] transition hover:bg-[#7d71dc]/14 hover:text-white whitespace-nowrap"
          >
            <span className="flex items-center gap-2.5">
              <Coins className="h-4 w-4 text-[#79e4ff] shrink-0" />
              <span>Tokens</span>
            </span>
            <span className="font-mono text-[11px] font-semibold text-[#79e4ff] tabular-nums">
              {wallet.tokenBalance.toLocaleString()}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setShowSettingsModal(true)}
            className="mb-1.5 flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[13px] font-medium text-[#c2c4df] transition hover:bg-[#7d71dc]/14 hover:text-white whitespace-nowrap"
          >
            <Settings className="h-4 w-4 text-[#9ea2c4] shrink-0" />
            <span>Settings</span>
          </button>

          <button
            type="button"
            onClick={() =>
              user.isGuest ? setShowAuthModal(true) : setShowSettingsModal(true)
            }
            className="flex w-full items-center gap-2.5 rounded-xl p-2 text-left transition hover:bg-[#9185ff]/12"
          >
            {user.photoURL ? (
              <img
                src={user.photoURL}
                alt={user.displayName}
                referrerPolicy="no-referrer"
                className="h-9 w-9 rounded-full border border-white/20 object-cover shrink-0"
              />
            ) : (
              <div className="grid h-9 w-9 place-items-center rounded-full border border-white/20 bg-gradient-to-br from-[#c4a8ff] via-[#536fe0] to-[#42b9d0] text-xs font-extrabold text-white shrink-0">
                {user.displayName.charAt(0).toUpperCase()}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <div className="truncate text-xs font-semibold text-[#eeeaff]">
                {user.displayName}
              </div>
              <div className="truncate text-[11px] text-[#898eaf]">
                {user.isGuest ? "Guest · Sign in for +351 tokens" : "Google Cloud Synced"}
              </div>
            </div>
          </button>
        </div>
      </aside>

      {/* MAIN WORKSPACE */}
      <main className="relative z-10 flex min-w-0 flex-1 flex-col">
        {/* Top Bar (Clean 3-Zone Header) */}
        <header className="flex h-16 shrink-0 items-center justify-between gap-4 border-b border-[#79e4ff]/12 bg-[#050814]/70 px-4 backdrop-blur-xl sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen((v) => !v)}
              aria-label="Toggle sidebar"
              className="rounded-xl p-2 text-[#aeb2d1] transition hover:bg-[#79e4ff]/10 hover:text-white"
            >
              <Menu className="h-5 w-5" />
            </button>

            <div className="relative" ref={modelMenuRef}>
              <button
                type="button"
                onClick={() => setShowModelMenu((v) => !v)}
                className="inline-flex items-center gap-2 rounded-xl px-3 py-1.5 text-sm font-semibold text-[#eef3ff] transition hover:bg-white/6 whitespace-nowrap shrink-0"
              >
                <span>{getBuxModelMeta(buxModel).name}</span>
                <span className="text-[#6f779c]" aria-hidden="true">
                  ·
                </span>
                <span className="text-[#79e4ff]">{thinkingLabel}</span>
                <span className="text-xs text-[#9297b7]">⌄</span>
              </button>

              {showModelMenu && (
                <div className="absolute left-0 top-full z-40 mt-2 max-h-[75vh] w-[320px] overflow-y-auto rounded-2xl border border-[#79e4ff]/20 bg-[#090e1f] p-2.5 shadow-2xl">
                  <div className="flex items-center justify-between px-2.5 py-1 text-[11px] font-semibold text-[#868ab0]">
                    <span>BuRo3 Models</span>
                    <span className="text-[#79e4ff]">5 Specialists</span>
                  </div>
                  <div className="mt-1 space-y-1">
                    {BUX_MODELS.map((m) => {
                      const freeLeft =
                        m.id === "sulav"
                          ? Math.max(0, DAILY_FREE_LIMIT - wallet.sulavUsedToday)
                          : m.id === "khali"
                          ? Math.max(0, DAILY_FREE_LIMIT - wallet.khaliUsedToday)
                          : null;
                      const quotaLabel =
                        freeLeft === null
                          ? "Free"
                          : freeLeft > 0
                          ? `${freeLeft}/10 free`
                          : "1 token";

                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => {
                            selectBuxModel(m.id);
                            setShowModelMenu(false);
                            showToast(`Switched to ${m.name}.`);
                          }}
                          className={`flex w-full items-start justify-between rounded-xl px-3 py-2 text-left transition ${
                            buxModel === m.id
                              ? "bg-[#151e3d] text-white"
                              : "text-[#cfd1ea] hover:bg-[#10162f]"
                          }`}
                        >
                          <div className="min-w-0 flex-1 pr-2">
                            <div className="flex items-center justify-between gap-2 text-xs font-semibold">
                              <span className={`truncate ${m.accent}`}>
                                {m.name}
                              </span>
                              <span
                                className={`shrink-0 text-[10px] font-medium tabular-nums ${
                                  freeLeft === 0
                                    ? "text-amber-300"
                                    : "text-[#79e4ff]"
                                }`}
                              >
                                {quotaLabel}
                              </span>
                            </div>
                            <div className="mt-0.5 text-[11px] text-[#8b8fb3]">
                              {m.shortTag} · {m.desc}
                            </div>
                          </div>
                          {buxModel === m.id && (
                            <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#79e4ff]" />
                          )}
                        </button>
                      );
                    })}
                  </div>

                  <div className="mt-2.5 border-t border-[#79e4ff]/12 pt-2.5">
                    <div className="mb-1.5 px-2.5 text-[11px] font-semibold text-[#868ab0]">
                      Reasoning Depth
                    </div>
                    <div className="grid grid-cols-3 gap-1">
                      {(
                        [
                          { id: "LOW", label: "Fast" },
                          { id: "HIGH", label: "Balanced" },
                          { id: "XHIGH", label: "Deep" },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            setThinkingLevel(opt.id);
                            setShowModelMenu(false);
                            showToast(`Reasoning depth set to ${opt.label}.`);
                          }}
                          className={`rounded-lg px-2 py-1.5 text-center text-[11px] font-semibold transition whitespace-nowrap ${
                            thinkingLevel === opt.id
                              ? "bg-[#19264e] text-[#79e4ff]"
                              : "text-[#aeb4d4] hover:bg-[#10162f] hover:text-white"
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
            {mode !== "general" && (
              <button
                type="button"
                onClick={() => setShowExploreModal(true)}
                className="hidden rounded-lg border border-[#79e4ff]/16 bg-[#0b1022]/75 px-2.5 py-1 text-xs text-[#9ea6c9] transition hover:border-[#79e4ff]/40 hover:text-white sm:inline-flex whitespace-nowrap shrink-0"
              >
                {activeModeObj.title}
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setWalletLimitNotice(null);
                setShowWalletModal(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#79e4ff]/22 bg-[#0b1022]/85 px-3 py-1.5 text-xs font-semibold text-[#e6eeff] transition hover:border-[#79e4ff]/55 hover:bg-[#131c3a] whitespace-nowrap shrink-0"
            >
              <Coins className="h-3.5 w-3.5 text-[#79e4ff] shrink-0" />
              <span className="font-mono tabular-nums">
                {wallet.tokenBalance.toLocaleString()}
              </span>
              <span className="hidden text-[#9ea6c9] sm:inline">Tokens</span>
            </button>

            {user.isGuest && (
              <button
                type="button"
                onClick={() => setShowAuthModal(true)}
                className="rounded-lg border border-[#79e4ff]/28 bg-[#0d142b] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:border-[#79e4ff]/60 hover:bg-[#142042] whitespace-nowrap shrink-0"
              >
                Sign in
              </button>
            )}
            {activeMessages.length > 0 && (
              <button
                type="button"
                onClick={handleShareChat}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#79e4ff]/18 bg-[#0b1022]/85 px-3.5 py-1.5 text-xs font-medium text-[#e0e8ff] transition hover:border-[#79e4ff]/50 hover:bg-[#131b38] whitespace-nowrap shrink-0"
              >
                <Share2 className="h-3.5 w-3.5" />
                <span>Share</span>
              </button>
            )}
          </div>
        </header>

        {/* CHAT VIEWPORT */}
        <section
          ref={chatScrollRef}
          className="flex-1 overflow-y-auto px-4 py-4 sm:px-6"
        >
          {activeMessages.length === 0 && !isGenerating ? (
            <div className="mx-auto flex min-h-full max-w-[680px] flex-col items-center justify-center py-4 text-center">
              <div className="mb-3 flex items-center justify-center">
                <GalacticAstrolabe>
                  <DragonEmblem className="h-14 w-14 sm:h-16 sm:w-16 drop-shadow-[0_0_24px_rgba(121,228,255,0.45)]" />
                </GalacticAstrolabe>
              </div>

              <h1 className="font-display text-3xl font-bold tracking-tight text-[#f5f8ff] sm:text-4xl [text-wrap:balance]">
                Explore Beyond
              </h1>
              <p className="mt-2 max-w-lg text-sm leading-relaxed text-[#9ea6c9]">
                BuRo3 by NepeX — five specialist engines with automatic routing. ARPIT, BONISH & UDAY are free; SULAV & KHALI include 10 free daily rounds.
              </p>

              {/* 5 Specialist Models */}
              <div className="mt-5 flex w-full max-w-[630px] flex-wrap justify-center gap-2">
                {BUX_MODELS.map((m) => {
                  const selected = buxModel === m.id;
                  const freeLeft =
                    m.id === "sulav"
                      ? Math.max(0, DAILY_FREE_LIMIT - wallet.sulavUsedToday)
                      : m.id === "khali"
                      ? Math.max(0, DAILY_FREE_LIMIT - wallet.khaliUsedToday)
                      : null;
                  const statusLabel =
                    freeLeft === null
                      ? "Free"
                      : freeLeft > 0
                      ? `${freeLeft}/10 free`
                      : "1 token";

                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => selectBuxModel(m.id)}
                      className={`w-[calc(50%-0.25rem)] rounded-xl border px-3.5 py-2.5 text-left transition sm:w-[198px] ${
                        selected
                          ? "border-[#79e4ff]/55 bg-[#111936] shadow-[0_0_24px_rgba(121,228,255,0.14)]"
                          : "border-[#79e4ff]/15 bg-[#0b1022]/75 hover:border-[#79e4ff]/38 hover:bg-[#0f1630]"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className={`text-xs font-bold whitespace-nowrap ${m.accent}`}>
                          {m.name}
                        </span>
                        <span
                          className={`text-[10px] font-medium tabular-nums whitespace-nowrap ${
                            freeLeft === 0 ? "text-amber-300" : "text-[#79e4ff]"
                          }`}
                        >
                          {statusLabel}
                        </span>
                      </div>
                      <div className="mt-1 text-[11px] font-medium text-[#cbd3f2] whitespace-nowrap">
                        {m.shortTag}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="mt-3.5 grid w-full max-w-[620px] grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() =>
                    sendMessage(
                      "Solve the recurrence a_n = 5 a_{n-1} - 6 a_{n-2} with a_0 = 2, a_1 = 5, prove the closed form by induction, and verify a_10 numerically.",
                      "science",
                      "arpit"
                    )
                  }
                  className="flex items-center justify-center gap-2.5 rounded-xl border border-[#79e4ff]/18 bg-[#0b1022]/80 px-4 py-2.5 text-sm font-medium text-[#e4ebff] transition hover:border-[#79e4ff]/45 hover:bg-[#111936] whitespace-nowrap"
                >
                  <Calculator className="h-4 w-4 text-[#a98bff] shrink-0" />
                  <span>Math & Logic</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    sendMessage(
                      "Create an interactive 60fps HTML5 Canvas orbital nebula motion scene with smooth particle trails, play/pause controls, and color themes.",
                      "creative",
                      "sulav"
                    )
                  }
                  className="flex items-center justify-center gap-2.5 rounded-xl border border-[#79e4ff]/18 bg-[#0b1022]/80 px-4 py-2.5 text-sm font-medium text-[#e4ebff] transition hover:border-[#79e4ff]/45 hover:bg-[#111936] whitespace-nowrap"
                >
                  <Image className="h-4 w-4 text-[#79e4ff] shrink-0" />
                  <span>Visuals & Motion</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    sendMessage(
                      "Create a complete, playable 60fps HTML5 galactic arcade space-dodger game in a single self-contained HTML file with keyboard and touch controls, power-ups, Web Audio sound effects, and restart.",
                      "coding",
                      "khali"
                    )
                  }
                  className="flex items-center justify-center gap-2.5 rounded-xl border border-[#79e4ff]/18 bg-[#0b1022]/80 px-4 py-2.5 text-sm font-medium text-[#e4ebff] transition hover:border-[#79e4ff]/45 hover:bg-[#111936] whitespace-nowrap"
                >
                  <Code2 className="h-4 w-4 text-[#7df7c6] shrink-0" />
                  <span>Build App or Game</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    sendMessage(
                      "Yo chill dude! Tell me what makes you awesome and help me plan a smooth, productive day ahead.",
                      "general",
                      "bonish"
                    )
                  }
                  className="flex items-center justify-center gap-2.5 rounded-xl border border-[#79e4ff]/18 bg-[#0b1022]/80 px-4 py-2.5 text-sm font-medium text-[#e4ebff] transition hover:border-[#79e4ff]/45 hover:bg-[#111936] whitespace-nowrap"
                >
                  <Heart className="h-4 w-4 text-[#ff9ec7] shrink-0" />
                  <span>Chill Dude Chat</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="mx-auto max-w-[780px] space-y-6 pb-4">
              {activeMessages.map((msg, idx) => {
                const isUser = msg.role === "user";
                const isLastAssistant =
                  !isUser && idx === activeMessages.length - 1 && !isGenerating;

                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${
                      isUser ? "items-end" : "items-start"
                    }`}
                  >
                    {isUser ? (
                      <div className="max-w-[85%] rounded-2xl rounded-br-sm border border-[#b199ff]/24 bg-gradient-to-br from-[#4c398b]/80 to-[#244369]/80 px-4 py-3 text-sm leading-relaxed text-[#f3efff] shadow-md">
                        {msg.attachmentsSummary && (
                          <div className="mb-1.5 text-[11px] text-[#bfefff]">
                            Attached: {msg.attachmentsSummary}
                          </div>
                        )}
                        <div className="whitespace-pre-wrap break-words">
                          {msg.content}
                        </div>
                      </div>
                    ) : (
                      <div className="group w-full max-w-[94%]">
                        {(msg.buxModel || msg.redirectedFrom) && (
                          <div className="mb-1.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[#848cb3]">
                            {msg.redirectedFrom ? (
                              <>
                                <span>
                                  Redirected from{" "}
                                  {getBuxModelMeta(msg.redirectedFrom).name}
                                </span>
                                <ArrowRight className="h-3 w-3 text-[#79e4ff]" />
                                <span className="font-semibold text-[#79e4ff]">
                                  {getBuxModelMeta(msg.buxModel).name}
                                </span>
                                {msg.redirectReason && (
                                  <span className="text-[#72799e]">
                                    · {msg.redirectReason}
                                  </span>
                                )}
                              </>
                            ) : (
                              <span className="font-medium text-[#8b93bc]">
                                {getBuxModelMeta(msg.buxModel).name}
                              </span>
                            )}
                          </div>
                        )}

                        {msg.learnedTopic && (
                          <div className="mb-2 flex items-center gap-1.5 text-xs text-[#79e4ff]">
                            <Sparkles className="h-3.5 w-3.5" />
                            <span>Remembered: {msg.learnedTopic}</span>
                          </div>
                        )}

                        <MarkdownRenderer content={msg.content} />

                        {msg.groundingSources &&
                          msg.groundingSources.length > 0 && (
                            <div className="mt-3 border-t border-[#99a0ff]/12 pt-2.5">
                              <div className="mb-1.5 text-[11px] font-semibold text-[#8f93b6]">
                                Sources
                              </div>
                              <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
                                {msg.groundingSources.map((src, sIdx) => (
                                  <a
                                    key={`${src.uri}_${sIdx}`}
                                    href={src.uri}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="max-w-[260px] truncate text-[#79e4ff] underline underline-offset-2 hover:text-[#b9f1ff]"
                                  >
                                    {src.title}
                                  </a>
                                ))}
                              </div>
                            </div>
                          )}

                        <div className="mt-2 flex items-center gap-2 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                          <button
                            type="button"
                            onClick={() =>
                              handleCopyMessage(msg.id, msg.content)
                            }
                            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] text-[#9ea2c4] hover:bg-[#99a0ff]/12 hover:text-white"
                          >
                            {copiedMessageId === msg.id ? (
                              <>
                                <Check className="h-3.5 w-3.5 text-emerald-400" />
                                <span>Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy className="h-3.5 w-3.5" />
                                <span>Copy</span>
                              </>
                            )}
                          </button>

                          {isLastAssistant && (
                            <button
                              type="button"
                              onClick={handleRegenerateLast}
                              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] text-[#9ea2c4] hover:bg-[#99a0ff]/12 hover:text-white"
                            >
                              <RefreshCw className="h-3.5 w-3.5" />
                              <span>Regenerate</span>
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}

              {/* Streaming Assistant Output */}
              {isGenerating && (
                <div className="w-full max-w-[94%]">
                  {streamingRedirect && (
                    <div className="mb-1.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[#848cb3]">
                      <span>
                        Redirected from{" "}
                        {getBuxModelMeta(streamingRedirect.fromModel).name}
                      </span>
                      <ArrowRight className="h-3 w-3 text-[#79e4ff]" />
                      <span className="font-semibold text-[#79e4ff]">
                        {getBuxModelMeta(streamingRedirect.toModel).name}
                      </span>
                      {streamingRedirect.reason && (
                        <span className="text-[#72799e]">
                          · {streamingRedirect.reason}
                        </span>
                      )}
                    </div>
                  )}

                  {streamingLearned && (
                    <div className="mb-2 flex items-center gap-1.5 text-xs text-[#79e4ff]">
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>Remembered: {streamingLearned}</span>
                    </div>
                  )}

                  {isWaitingFirstToken ? (
                    <div
                      className="flex w-fit items-center gap-3 py-2 text-xs tracking-wide text-[#79e4ff]/90"
                      role="status"
                      aria-live="polite"
                    >
                      <span
                        className="thinking-orbit relative inline-block h-[19px] w-[19px] rounded-full border border-[#79e4ff]/30"
                        aria-hidden="true"
                      >
                        <span className="absolute -top-[2px] left-[7px] h-[5px] w-[5px] rounded-full bg-[#fffdf5] shadow-[0_0_8px_2px_rgba(121,228,255,0.75)]" />
                      </span>
                      <span>{thinkingStage}</span>
                    </div>
                  ) : (
                    <MarkdownRenderer content={streamingContent} isStreaming />
                  )}

                  {streamingSources.length > 0 && (
                    <div className="mt-3 border-t border-[#79e4ff]/12 pt-2.5 text-xs">
                      <span className="mr-2 font-semibold text-[#8f93b6]">
                        Sources:
                      </span>
                      {streamingSources.map((s, i) => (
                        <a
                          key={`${s.uri}_${i}`}
                          href={s.uri}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mr-3 text-[#79e4ff] underline"
                        >
                          {s.title}
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {chatError && !isGenerating && (
                <div
                  role="alert"
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-400/35 bg-red-500/10 px-4 py-3 text-xs text-red-100"
                >
                  <span className="min-w-0 flex-1">{chatError}</span>
                  <button
                    type="button"
                    onClick={handleRegenerateLast}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-red-300/30 bg-red-500/20 px-3 py-1.5 font-semibold text-white transition hover:bg-red-500/35 whitespace-nowrap shrink-0"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>Retry</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </section>

        {/* INPUT FOOTER */}
        <footer className="mx-auto w-full max-w-[810px] shrink-0 px-4 pb-4 pt-2 sm:px-6">
          <div className="relative rounded-[22px] border border-[#79e4ff]/22 bg-[#0a0f21]/94 p-3.5 shadow-[0_16px_48px_rgba(0,0,0,0.45)] backdrop-blur-xl focus-within:border-[#79e4ff]/60">
            {/* Attachment Previews */}
            {attachments.length > 0 && (
              <div className="mb-2.5 flex flex-wrap gap-2">
                {attachments.map((att) => (
                  <div
                    key={att.id}
                    className="flex items-center gap-2 rounded-xl border border-[#99a0ff]/20 bg-[#11152c] px-2.5 py-1.5 text-xs text-[#e2e0f8]"
                  >
                    {att.previewUrl ? (
                      <img
                        src={att.previewUrl}
                        alt={att.name}
                        className="h-6 w-6 rounded object-cover"
                      />
                    ) : att.mimeType.startsWith("video/") ? (
                      <Film className="h-4 w-4 text-[#79e4ff] shrink-0" />
                    ) : (
                      <FileText className="h-4 w-4 text-[#a98bff] shrink-0" />
                    )}
                    <span className="max-w-[160px] truncate">{att.name}</span>
                    <button
                      type="button"
                      onClick={() => removeAttachment(att.id)}
                      aria-label={`Remove ${att.name}`}
                      className="rounded p-0.5 text-[#9ea2c4] hover:text-white"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <textarea
              ref={textareaRef}
              rows={1}
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              onKeyDown={(e) => {
                if (e.nativeEvent.isComposing) return;
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  sendMessage();
                }
              }}
              placeholder={`Ask ${getBuxModelMeta(buxModel).name} anything (${getBuxModelMeta(buxModel).shortTag})...`}
              className="block max-h-[150px] min-h-[30px] w-full resize-none bg-transparent text-sm leading-relaxed text-[#f4f1ff] placeholder-[#9296b5] outline-none"
            />

            <div className="mt-2.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  title="Attach code, document, image, or video"
                  aria-label="Attach files"
                  className="grid h-8 w-8 place-items-center rounded-full text-[#b0b3d1] transition hover:bg-[#9185ff]/16 hover:text-white"
                >
                  <Plus className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  onClick={() => setEnableSearch((v) => !v)}
                  aria-pressed={enableSearch}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition whitespace-nowrap shrink-0 ${
                    enableSearch
                      ? "border-[#79e4ff]/50 bg-[#79e4ff]/14 text-[#b8f3ff]"
                      : "border-[#a4a2e0]/18 text-[#9ea6c9] hover:border-[#79e4ff]/35 hover:text-white"
                  }`}
                >
                  <Globe className="h-3.5 w-3.5" />
                  <span>Web Search</span>
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={toggleVoiceInput}
                  title={isListening ? "Stop dictation" : "Voice dictation"}
                  aria-label={isListening ? "Stop dictation" : "Voice dictation"}
                  className={`grid h-8 w-8 place-items-center rounded-full transition ${
                    isListening
                      ? "bg-red-500/25 text-red-300"
                      : "text-[#b0b3d1] hover:bg-[#9185ff]/16 hover:text-white"
                  }`}
                >
                  {isListening ? (
                    <MicOff className="h-4 w-4" />
                  ) : (
                    <Mic className="h-4 w-4" />
                  )}
                </button>

                {isGenerating ? (
                  <button
                    type="button"
                    onClick={() => abortControllerRef.current?.abort()}
                    title="Stop generating"
                    aria-label="Stop generating"
                    className="grid h-9 w-9 place-items-center rounded-full border border-white/25 bg-[#2a2f5d] text-white transition hover:bg-[#383f7a]"
                  >
                    <Square className="h-3.5 w-3.5 fill-current" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => sendMessage()}
                    disabled={!inputValue.trim() && attachments.length === 0}
                    title="Send message"
                    aria-label="Send message"
                    className="grid h-9 w-9 place-items-center rounded-full border border-white/25 bg-gradient-to-br from-[#e0ceff] via-[#a68aff] to-[#6ccfe9] text-[#11132a] shadow-[0_4px_18px_rgba(141,117,255,0.34)] transition hover:scale-105 disabled:opacity-45 disabled:hover:scale-100"
                  >
                    <ArrowUp className="h-4 w-4 stroke-[2.5]" />
                  </button>
                )}
              </div>
            </div>
          </div>

          <p className="mt-2.5 text-center text-[11px] text-[#777d9f]">
            BuRo3 by NepeX · Verify critical code and math.
          </p>
        </footer>
      </main>

      {/* MODALS */}
      <SearchModal
        open={showSearchModal}
        chats={
          user.isGuest
            ? chats
            : chats.map((c) =>
                c.id === activeChatId ? { ...c, messages: cloudMessages } : c
              )
        }
        onClose={() => setShowSearchModal(false)}
        onSelectChat={handleSelectChat}
      />

      <ExploreModal
        open={showExploreModal}
        currentMode={mode}
        onClose={() => setShowExploreModal(false)}
        onSelectMode={(nextMode, starterPrompt) => {
          setMode(nextMode);
          if (starterPrompt) {
            handleNewChat();
            sendMessage(starterPrompt, nextMode);
          } else {
            const label =
              ASSISTANT_MODES.find((m) => m.id === nextMode)?.title || nextMode;
            showToast(`Mode switched to ${label}.`);
          }
        }}
      />

      <KnowledgeModal
        open={showKnowledgeModal}
        memories={memories}
        onClose={() => setShowKnowledgeModal(false)}
        onAddMemory={handleAddMemory}
        onDeleteMemory={handleDeleteMemory}
        onToast={showToast}
      />

      <SettingsModal
        open={showSettingsModal}
        user={user}
        settings={settings}
        onClose={() => setShowSettingsModal(false)}
        onSave={handleSaveSettings}
        onSignInGoogle={handleGoogleSignIn}
        onSignOut={handleSignOut}
      />

      <AuthGateModal
        open={showAuthModal}
        loading={authLoading}
        errorMessage={authError}
        onSignInGoogle={handleGoogleSignIn}
        onContinueLocal={handleContinueLocal}
      />

      <TokenWalletModal
        open={showWalletModal}
        wallet={wallet}
        isGuest={user.isGuest}
        authLoading={authLoading}
        limitNotice={walletLimitNotice}
        onClose={() => setShowWalletModal(false)}
        onBuyPack={handleBuyTokens}
        onSignInGoogle={handleGoogleSignIn}
      />

      {/* TOAST */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-xl border px-4 py-2.5 text-xs font-medium shadow-2xl ${
            toast.isError
              ? "border-red-400/50 bg-[#26121b] text-red-100"
              : "border-[#b29aff]/35 bg-[#141430] text-[#eee8ff]"
          }`}
        >
          {toast.message}
        </div>
      )}
    </div>
  );
}
