export type ThinkingLevelMode = "LOW" | "HIGH" | "XHIGH";

export type BuxModelId = "arpit" | "sulav" | "khali" | "bonish" | "uday";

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
}

export interface AuthUserInfo {
  uid: string;
  displayName: string;
  email: string;
  photoURL: string;
  isGuest: boolean;
}
