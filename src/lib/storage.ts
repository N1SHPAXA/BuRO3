import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from "firebase/firestore";
import { db, handleFirestoreError, OperationType } from "./firebase";
import type {
  AssistantMode,
  AuthUserInfo,
  BuxModelId,
  ChatMessage,
  ChatSession,
  GroundingSource,
  LearnedMemory,
  MemoryCategory,
  ThinkingLevelMode,
  UserSettings,
  VoiceName,
  WalletQuotaState,
} from "../types";

const LOCAL_CHATS_KEY = "nepex_chats_v2";
const LOCAL_MEMORIES_KEY = "nepex_memories_v2";
const LOCAL_SETTINGS_KEY = "nepex_settings_v2";
const LOCAL_WALLET_KEY = "buro3_wallet_v1";

export const DAILY_FREE_LIMIT = 10;
export const LOGIN_REWARD_TOKENS = 351;

export function getTodayDateKey(): string {
  return new Date().toISOString().slice(0, 10);
}

export function normalizeWalletState(
  raw?: Partial<WalletQuotaState> | null
): WalletQuotaState {
  const today = getTodayDateKey();
  const sameDay = raw?.quotaDate === today;
  const clampInt = (v: unknown, max: number) =>
    typeof v === "number" && Number.isFinite(v)
      ? Math.max(0, Math.min(max, Math.floor(v)))
      : 0;

  return {
    tokenBalance: clampInt(raw?.tokenBalance, 1_000_000),
    quotaDate: today,
    sulavUsedToday: sameDay ? clampInt(raw?.sulavUsedToday, 10_000) : 0,
    khaliUsedToday: sameDay ? clampInt(raw?.khaliUsedToday, 10_000) : 0,
    totalNprSpent: clampInt(raw?.totalNprSpent, 10_000_000),
  };
}

export const DEFAULT_SETTINGS: UserSettings = {
  customSystemInstruction: "",
  preferredThinkingLevel: "HIGH",
  autoLearn: true,
  enableSearch: false,
  voiceAnswerEnabled: false,
  voiceName: "Kore",
  voiceAutoSend: false,
};

export function createSafeId(prefix = "id"): string {
  const raw =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID().replace(/[^a-zA-Z0-9_-]/g, "")
      : `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}_${raw}`.slice(0, 120);
}

function clampString(val: string, maxLen: number): string {
  return String(val || "").slice(0, maxLen);
}

// ===== LOCAL STORAGE HELPERS =====

export function loadLocalWallet(): WalletQuotaState {
  try {
    const raw = localStorage.getItem(LOCAL_WALLET_KEY);
    if (!raw) return normalizeWalletState();
    return normalizeWalletState(JSON.parse(raw) as Partial<WalletQuotaState>);
  } catch {
    return normalizeWalletState();
  }
}

export function saveLocalWallet(wallet: WalletQuotaState): void {
  try {
    localStorage.setItem(
      LOCAL_WALLET_KEY,
      JSON.stringify(normalizeWalletState(wallet))
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function loadLocalChats(): ChatSession[] {
  try {
    const raw = localStorage.getItem(LOCAL_CHATS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveLocalChats(chats: ChatSession[]): void {
  try {
    localStorage.setItem(LOCAL_CHATS_KEY, JSON.stringify(chats.slice(0, 100)));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadLocalMemories(): LearnedMemory[] {
  try {
    const raw = localStorage.getItem(LOCAL_MEMORIES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveLocalMemories(memories: LearnedMemory[]): void {
  try {
    localStorage.setItem(
      LOCAL_MEMORIES_KEY,
      JSON.stringify(memories.slice(0, 200))
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function loadLocalSettings(): UserSettings {
  try {
    const raw = localStorage.getItem(LOCAL_SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveLocalSettings(settings: UserSettings): void {
  try {
    localStorage.setItem(LOCAL_SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}

// ===== FIRESTORE OPERATIONS =====

function parseCloudUserProfile(
  uid: string,
  data: Record<string, unknown>
): { settings: UserSettings; wallet: WalletQuotaState } {
  const level: ThinkingLevelMode =
    data.preferredThinkingLevel === "LOW" ||
    data.preferredThinkingLevel === "XHIGH"
      ? data.preferredThinkingLevel
      : "HIGH";

  let savedSearchPref = false;
  let savedVoicePref = {
    voiceAnswerEnabled: false,
    voiceName: "Kore" as VoiceName,
    voiceAutoSend: false,
  };
  try {
    savedSearchPref = localStorage.getItem(`buro3_search_${uid}`) === "1";
    const rawVoice = localStorage.getItem(`buro3_voice_${uid}`);
    if (rawVoice) {
      const parsed = JSON.parse(rawVoice) as Partial<UserSettings>;
      const validVoice =
        parsed.voiceName === "Puck" ||
        parsed.voiceName === "Charon" ||
        parsed.voiceName === "Fenrir" ||
        parsed.voiceName === "Zephyr" ||
        parsed.voiceName === "Kore"
          ? parsed.voiceName
          : "Kore";
      savedVoicePref = {
        voiceAnswerEnabled: Boolean(parsed.voiceAnswerEnabled),
        voiceName: validVoice,
        voiceAutoSend: Boolean(parsed.voiceAutoSend),
      };
    }
  } catch {
    savedSearchPref = false;
  }

  const wallet = normalizeWalletState({
    tokenBalance: typeof data.tokenBalance === "number" ? data.tokenBalance : 0,
    quotaDate: typeof data.quotaDate === "string" ? data.quotaDate : "",
    sulavUsedToday:
      typeof data.sulavUsedToday === "number" ? data.sulavUsedToday : 0,
    khaliUsedToday:
      typeof data.khaliUsedToday === "number" ? data.khaliUsedToday : 0,
    totalNprSpent:
      typeof data.totalNprSpent === "number" ? data.totalNprSpent : 0,
  });

  return {
    settings: {
      customSystemInstruction: String(data.systemInstruction || ""),
      preferredThinkingLevel: level,
      autoLearn: typeof data.autoLearn === "boolean" ? data.autoLearn : true,
      enableSearch: savedSearchPref,
      voiceAnswerEnabled: savedVoicePref.voiceAnswerEnabled,
      voiceName: savedVoicePref.voiceName,
      voiceAutoSend: savedVoicePref.voiceAutoSend,
    },
    wallet,
  };
}

export async function syncUserProfile(
  user: AuthUserInfo
): Promise<{
  settings: UserSettings;
  wallet: WalletQuotaState;
  bonusAwarded: number;
}> {
  if (user.isGuest) {
    return {
      settings: loadLocalSettings(),
      wallet: loadLocalWallet(),
      bonusAwarded: 0,
    };
  }

  const path = `users/${user.uid}`;
  const ref = doc(db, "users", user.uid);

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      const initialWallet = normalizeWalletState({
        tokenBalance: LOGIN_REWARD_TOKENS,
      });
      await setDoc(ref, {
        uid: clampString(user.uid, 128),
        displayName: clampString(user.displayName, 120),
        email: clampString(user.email, 254),
        photoURL: clampString(user.photoURL, 500),
        systemInstruction: "",
        preferredThinkingLevel: "HIGH",
        autoLearn: true,
        tokenBalance: initialWallet.tokenBalance,
        quotaDate: initialWallet.quotaDate,
        sulavUsedToday: initialWallet.sulavUsedToday,
        khaliUsedToday: initialWallet.khaliUsedToday,
        totalNprSpent: initialWallet.totalNprSpent,
        welcomeBonusClaimed: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return {
        settings: { ...DEFAULT_SETTINGS },
        wallet: initialWallet,
        bonusAwarded: LOGIN_REWARD_TOKENS,
      };
    }

    const data = snap.data() as Record<string, unknown>;
    const rawBalance =
      typeof data.tokenBalance === "number" ? data.tokenBalance : 0;
    const rawSpent =
      typeof data.totalNprSpent === "number" ? data.totalNprSpent : 0;
    const usedSulav =
      typeof data.sulavUsedToday === "number" ? data.sulavUsedToday : 0;
    const usedKhali =
      typeof data.khaliUsedToday === "number" ? data.khaliUsedToday : 0;
    const alreadyClaimedInCloud = data.welcomeBonusClaimed === true;

    let bonusAwarded = 0;
    let nextBalance = rawBalance;
    if (!alreadyClaimedInCloud && rawBalance === 0 && rawSpent === 0) {
      nextBalance = LOGIN_REWARD_TOKENS;
      bonusAwarded = LOGIN_REWARD_TOKENS;
    }

    const wallet = normalizeWalletState({
      tokenBalance: nextBalance,
      quotaDate: typeof data.quotaDate === "string" ? data.quotaDate : "",
      sulavUsedToday: usedSulav,
      khaliUsedToday: usedKhali,
      totalNprSpent: rawSpent,
    });

    await updateDoc(ref, {
      displayName: clampString(user.displayName, 120),
      email: clampString(user.email, 254),
      photoURL: clampString(user.photoURL, 500),
      tokenBalance: wallet.tokenBalance,
      quotaDate: wallet.quotaDate,
      sulavUsedToday: wallet.sulavUsedToday,
      khaliUsedToday: wallet.khaliUsedToday,
      totalNprSpent: wallet.totalNprSpent,
      welcomeBonusClaimed: true,
      updatedAt: serverTimestamp(),
    });

    const parsed = parseCloudUserProfile(user.uid, {
      ...data,
      tokenBalance: wallet.tokenBalance,
      quotaDate: wallet.quotaDate,
      sulavUsedToday: wallet.sulavUsedToday,
      khaliUsedToday: wallet.khaliUsedToday,
      totalNprSpent: wallet.totalNprSpent,
    });

    return {
      settings: parsed.settings,
      wallet: parsed.wallet,
      bonusAwarded,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeToCloudUserProfile(
  uid: string,
  onData: (profile: { settings: UserSettings; wallet: WalletQuotaState }) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = `users/${uid}`;
  return onSnapshot(
    doc(db, "users", uid),
    (snap) => {
      if (!snap.exists()) return;
      const data = snap.data() as Record<string, unknown>;
      onData(parseCloudUserProfile(uid, data));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        onError?.(wrapped as Error);
      }
    }
  );
}

export async function chargeCloudQuota(
  uid: string,
  model: BuxModelId
): Promise<WalletQuotaState | null> {
  if (model !== "sulav" && model !== "khali") return null;
  const path = `users/${uid}`;
  const ref = doc(db, "users", uid);
  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) return null;
      const data = snap.data() as Record<string, unknown>;
      const cur = normalizeWalletState({
        tokenBalance:
          typeof data.tokenBalance === "number" ? data.tokenBalance : 0,
        quotaDate: typeof data.quotaDate === "string" ? data.quotaDate : "",
        sulavUsedToday:
          typeof data.sulavUsedToday === "number" ? data.sulavUsedToday : 0,
        khaliUsedToday:
          typeof data.khaliUsedToday === "number" ? data.khaliUsedToday : 0,
        totalNprSpent:
          typeof data.totalNprSpent === "number" ? data.totalNprSpent : 0,
      });
      const usedToday =
        model === "sulav" ? cur.sulavUsedToday : cur.khaliUsedToday;
      const next: WalletQuotaState =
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

      tx.update(ref, {
        tokenBalance: next.tokenBalance,
        quotaDate: next.quotaDate,
        sulavUsedToday: next.sulavUsedToday,
        khaliUsedToday: next.khaliUsedToday,
        totalNprSpent: next.totalNprSpent,
        updatedAt: serverTimestamp(),
      });
      return next;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function purchaseCloudTokens(
  uid: string,
  tokens: number,
  npr: number
): Promise<WalletQuotaState> {
  const safeTokens = Math.max(1, Math.min(700, Math.floor(tokens)));
  const safeNpr = Math.max(100, Math.min(5000, Math.floor(npr)));
  const path = `users/${uid}`;
  const ref = doc(db, "users", uid);
  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      const data = snap.exists()
        ? (snap.data() as Record<string, unknown>)
        : {};
      const cur = normalizeWalletState({
        tokenBalance:
          typeof data.tokenBalance === "number" ? data.tokenBalance : 0,
        quotaDate: typeof data.quotaDate === "string" ? data.quotaDate : "",
        sulavUsedToday:
          typeof data.sulavUsedToday === "number" ? data.sulavUsedToday : 0,
        khaliUsedToday:
          typeof data.khaliUsedToday === "number" ? data.khaliUsedToday : 0,
        totalNprSpent:
          typeof data.totalNprSpent === "number" ? data.totalNprSpent : 0,
      });

      const next = normalizeWalletState({
        ...cur,
        tokenBalance: cur.tokenBalance + safeTokens,
        totalNprSpent: cur.totalNprSpent + safeNpr,
      });

      tx.update(ref, {
        tokenBalance: next.tokenBalance,
        quotaDate: next.quotaDate,
        sulavUsedToday: next.sulavUsedToday,
        khaliUsedToday: next.khaliUsedToday,
        totalNprSpent: next.totalNprSpent,
        updatedAt: serverTimestamp(),
      });
      return next;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateCloudWallet(
  uid: string,
  wallet: WalletQuotaState
): Promise<void> {
  const path = `users/${uid}`;
  const clean = normalizeWalletState(wallet);
  try {
    await updateDoc(doc(db, "users", uid), {
      tokenBalance: clean.tokenBalance,
      quotaDate: clean.quotaDate,
      sulavUsedToday: clean.sulavUsedToday,
      khaliUsedToday: clean.khaliUsedToday,
      totalNprSpent: clean.totalNprSpent,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateCloudSettings(
  uid: string,
  settings: UserSettings
): Promise<void> {
  const path = `users/${uid}`;
  try {
    try {
      localStorage.setItem(
        `buro3_search_${uid}`,
        settings.enableSearch ? "1" : "0"
      );
      localStorage.setItem(
        `buro3_voice_${uid}`,
        JSON.stringify({
          voiceAnswerEnabled: Boolean(settings.voiceAnswerEnabled),
          voiceName: settings.voiceName || "Kore",
          voiceAutoSend: Boolean(settings.voiceAutoSend),
        })
      );
    } catch {
      // ignore storage errors
    }
    await updateDoc(doc(db, "users", uid), {
      systemInstruction: clampString(settings.customSystemInstruction, 2000),
      preferredThinkingLevel: settings.preferredThinkingLevel,
      autoLearn: Boolean(settings.autoLearn),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeToCloudChats(
  uid: string,
  onData: (chats: ChatSession[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = `users/${uid}/chats`;
  const q = query(
    collection(db, "users", uid, "chats"),
    where("userId", "==", uid),
    orderBy("updatedAt", "desc")
  );

  return onSnapshot(
    q,
    (snap) => {
      const list: ChatSession[] = snap.docs.map((d) => {
        const data = d.data();
        const createdMs = data.createdAt?.toMillis?.() ?? Date.now();
        const updatedMs = data.updatedAt?.toMillis?.() ?? Date.now();
        return {
          id: d.id,
          title: String(data.title || "New chat"),
          mode: (data.mode as AssistantMode) || "general",
          messageCount: Number(data.messageCount || 0),
          createdAt: createdMs,
          updatedAt: updatedMs,
          messages: [],
        };
      });
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError?.(wrapped as Error);
      }
    }
  );
}

export function subscribeToCloudMessages(
  uid: string,
  chatId: string,
  onData: (messages: ChatMessage[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = `users/${uid}/chats/${chatId}/messages`;
  const q = query(
    collection(db, "users", uid, "chats", chatId, "messages"),
    where("userId", "==", uid),
    orderBy("createdAt", "asc")
  );

  return onSnapshot(
    q,
    (snap) => {
      const msgs: ChatMessage[] = snap.docs.map((d) => {
        const data = d.data();
        let sources: GroundingSource[] | undefined;
        if (
          typeof data.groundingSourcesJson === "string" &&
          data.groundingSourcesJson
        ) {
          try {
            const parsed = JSON.parse(data.groundingSourcesJson);
            if (Array.isArray(parsed)) sources = parsed;
          } catch {
            sources = undefined;
          }
        }
        return {
          id: d.id,
          role: data.role === "assistant" ? "assistant" : "user",
          content: String(data.content || ""),
          attachmentsSummary: data.attachmentsSummary
            ? String(data.attachmentsSummary)
            : undefined,
          groundingSources: sources,
          learnedTopic: data.learnedTopic ? String(data.learnedTopic) : undefined,
          createdAt: data.createdAt?.toMillis?.() ?? Date.now(),
        };
      });
      onData(msgs);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError?.(wrapped as Error);
      }
    }
  );
}

export async function createCloudChat(
  uid: string,
  chatId: string,
  title: string,
  mode: AssistantMode
): Promise<void> {
  const path = `users/${uid}/chats/${chatId}`;
  try {
    await setDoc(doc(db, "users", uid, "chats", chatId), {
      id: clampString(chatId, 128),
      userId: clampString(uid, 128),
      title: clampString(title.trim() || "New chat", 140),
      mode: clampString(mode, 64),
      messageCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCloudChatMeta(
  uid: string,
  chatId: string,
  updates: { title?: string; messageCount?: number; mode?: AssistantMode }
): Promise<void> {
  const path = `users/${uid}/chats/${chatId}`;
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (updates.title !== undefined) {
    payload.title = clampString(updates.title.trim() || "New chat", 140);
  }
  if (updates.messageCount !== undefined) {
    payload.messageCount = Math.max(
      0,
      Math.min(5000, Math.floor(updates.messageCount))
    );
  }
  if (updates.mode !== undefined) {
    payload.mode = clampString(updates.mode, 64);
  }

  try {
    await updateDoc(doc(db, "users", uid, "chats", chatId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveCloudMessage(
  uid: string,
  chatId: string,
  msg: ChatMessage
): Promise<void> {
  const path = `users/${uid}/chats/${chatId}/messages/${msg.id}`;
  const payload: Record<string, unknown> = {
    id: clampString(msg.id, 128),
    userId: clampString(uid, 128),
    role: msg.role,
    content: clampString(msg.content || " ", 60000),
    createdAt: serverTimestamp(),
  };

  if (msg.attachmentsSummary) {
    payload.attachmentsSummary = clampString(msg.attachmentsSummary, 500);
  }
  if (msg.groundingSources && msg.groundingSources.length > 0) {
    payload.groundingSourcesJson = clampString(
      JSON.stringify(msg.groundingSources.slice(0, 12)),
      12000
    );
  }
  if (msg.learnedTopic) {
    payload.learnedTopic = clampString(msg.learnedTopic, 200);
  }

  try {
    await setDoc(
      doc(db, "users", uid, "chats", chatId, "messages", msg.id),
      payload
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteCloudMessage(
  uid: string,
  chatId: string,
  messageId: string
): Promise<void> {
  const path = `users/${uid}/chats/${chatId}/messages/${messageId}`;
  try {
    await deleteDoc(doc(db, "users", uid, "chats", chatId, "messages", messageId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteCloudChat(
  uid: string,
  chatId: string
): Promise<void> {
  const messagesPath = `users/${uid}/chats/${chatId}/messages`;
  try {
    const q = query(
      collection(db, "users", uid, "chats", chatId, "messages"),
      where("userId", "==", uid)
    );
    const snap = await getDocs(q);
    for (const d of snap.docs) {
      await deleteDoc(d.ref);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, messagesPath);
  }

  const chatPath = `users/${uid}/chats/${chatId}`;
  try {
    await deleteDoc(doc(db, "users", uid, "chats", chatId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, chatPath);
  }
}

export function subscribeToCloudMemories(
  uid: string,
  onData: (memories: LearnedMemory[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = `users/${uid}/memories`;
  const q = query(
    collection(db, "users", uid, "memories"),
    where("userId", "==", uid),
    orderBy("updatedAt", "desc")
  );

  return onSnapshot(
    q,
    (snap) => {
      const list: LearnedMemory[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          category: (data.category as MemoryCategory) || "fact",
          topic: String(data.topic || "Memory"),
          content: String(data.content || ""),
          source: data.source === "manual" ? "manual" : "auto",
          createdAt: data.createdAt?.toMillis?.() ?? Date.now(),
          updatedAt: data.updatedAt?.toMillis?.() ?? Date.now(),
        };
      });
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError?.(wrapped as Error);
      }
    }
  );
}

export async function saveCloudMemory(
  uid: string,
  memory: LearnedMemory
): Promise<void> {
  const path = `users/${uid}/memories/${memory.id}`;
  try {
    await setDoc(doc(db, "users", uid, "memories", memory.id), {
      id: clampString(memory.id, 128),
      userId: clampString(uid, 128),
      category: memory.category,
      topic: clampString(memory.topic.trim() || "Memory", 120),
      content: clampString(memory.content.trim() || " ", 2000),
      source: memory.source,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteCloudMemory(
  uid: string,
  memoryId: string
): Promise<void> {
  const path = `users/${uid}/memories/${memoryId}`;
  try {
    await deleteDoc(doc(db, "users", uid, "memories", memoryId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
