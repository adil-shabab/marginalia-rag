import { useQuery } from "@tanstack/react-query";
import { api } from "./api";
import type { Doc } from "./types";

export const isBusy = (d: Doc) => d.latest?.status === "queued" || d.latest?.status === "processing";

/** Documents list; polls every 2s while anything is still being read so status updates live. */
export function useDocuments() {
  return useQuery({
    queryKey: ["documents"],
    queryFn: api.documents,
    refetchInterval: (q) => (q.state.data?.some(isBusy) ? 2000 : false),
  });
}

export function useConversations() {
  return useQuery({ queryKey: ["conversations"], queryFn: api.conversations });
}

/**
 * A document is marked ready before its summary and suggested questions are written (a separate
 * background step). Keep re-checking until they arrive – but give up after ~1 minute so a failed
 * summary can't poll forever.
 */
export function pollUntilSummary(q: { state: { data?: { current?: unknown; summary?: string; latest?: { status: string } | null }; dataUpdateCount: number } }) {
  const d = q.state.data;
  if (!d) return false as const;
  const reading = d.latest?.status === "queued" || d.latest?.status === "processing";
  if (reading) return 2000;
  return d.current && !d.summary && q.state.dataUpdateCount < 30 ? 2000 : (false as const);
}
