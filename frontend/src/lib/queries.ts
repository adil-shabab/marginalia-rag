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
