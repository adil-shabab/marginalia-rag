export type User = { id: number; email: string; name: string; created_at: string };

export type VersionStatus = "queued" | "processing" | "ready" | "failed";

export type DocWarning = { type: "instructions"; page: number | null; excerpt: string };

export type Version = {
  id: string;
  version_no: number;
  original_name: string;
  mime_type: string;
  size_bytes: number;
  status: VersionStatus;
  error: string;
  is_current: boolean;
  page_count: number | null;
  chunk_count: number;
  warnings: DocWarning[];
  created_at: string;
  processed_at: string | null;
};

export type Doc = {
  id: string;
  title: string;
  created_at: string;
  updated_at: string;
  latest: Version | null;
  current: Version | null;
  version_count: number;
};

export type DocDetail = Doc & { versions: Version[]; summary: string; suggested_questions: string[] };

export type Citation = {
  n: number;
  chunk_id: number;
  document_id: string;
  document_title: string;
  version_no: number;
  page_start: number | null;
  page_end: number | null;
  kind: "text" | "table";
  snippet: string;
  score: number;
  outdated?: boolean;
};

export type MessageStatus = "answered" | "not_found" | "extractive" | "error" | "redacted" | "";

export type Message = {
  id: string;
  role: "user" | "assistant";
  content: string;
  status: MessageStatus;
  citations: Citation[];
  created_at: string;
  pending?: boolean;
};

export type Conversation = { id: string; title: string; document_ids: string[]; created_at: string; updated_at: string };
export type ConversationDetail = Conversation & { messages: Message[] };
