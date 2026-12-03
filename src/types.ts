export type ThinkingLevelMode = "LOW" | "HIGH" | "XHIGH";

export type BuxModelId = "arpit" | "sulav" | "khali" | "bonish" | "uday";

export type VoiceName = "Kore" | "Puck" | "Charon" | "Fenrir" | "Zephyr";

export interface VoiceOptionMeta {
  id: VoiceName;
  label: string;
  gender: "Woman" | "Man";
  style: string;
}

export const VOICE_OPTIONS: VoiceOptionMeta[] = [
  { id: "Kore", label: "Luna", gender: "Woman", style: "Calm & clear" },
  { id: "Zephyr", label: "Aria", gender: "Woman", style: "Warm & bright" },
  { id: "Puck", label: "Leo", gender: "Man", style: "Friendly & lively" },
  { id: "Charon", label: "Atlas", gender: "Man", style: "Deep & steady" },
  { id: "Fenrir", label: "Orion", gender: "Man", style: "Bold & crisp" },
];

export interface WalletQuotaState {
  tokenBalance: number;
  quotaDate: string;
  sulavUsedToday: number;
  khaliUsedToday: number;
  totalNprSpent: number;
}

export type AssistantMode =
  | "general"
  | "coding"
  | "architect"
  | "science"
  | "creative"
  | "security";

export type MemoryCategory =
  | "fact"
  | "programming"
  | "preference"
  | "concept"
  | "rule";

export interface GroundingSource {
  title: string;
  uri: string;
}

export interface AttachmentItem {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  dataBase64?: string;
  textContent?: string;
  previewUrl?: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  buxModel?: BuxModelId;
  redirectedFrom?: BuxModelId;
  redirectReason?: string;
  attachmentsSummary?: string;
  groundingSources?: GroundingSource[];
  searchQueries?: string[];
  learnedTopic?: string;
  createdAt: number;
}

export interface ChatSession {
  id: string;
  title: string;
  mode: AssistantMode;
  messageCount: number;
  createdAt: number;
  updatedAt: number;
  messages: ChatMessage[];
}

export interface LearnedMemory {
  id: string;
  category: MemoryCategory;
  topic: string;
  content: string;
  source: "auto" | "manual";
  createdAt: number;
  updatedAt: number;
}

export interface UserSettings {
  customSystemInstruction: string;
  preferredThinkingLevel: ThinkingLevelMode;
  autoLearn: boolean;
  enableSearch: boolean;
  voiceAnswerEnabled: boolean;
  voiceName: VoiceName;
  voiceAutoSend: boolean;
}

export interface AuthUserInfo {
  uid: string;
  displayName: string;
  email: string;
  photoURL: string;
  isGuest: boolean;
}
