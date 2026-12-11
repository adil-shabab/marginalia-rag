import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Button, Field, Input } from "@/components/ui";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useToast } from "@/lib/toast";
import { useTitle } from "@/lib/useTitle";

export default function Account() {
  useTitle("Account & privacy");
  const { user, logout } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();
  const [name, setName] = useState(user?.name ?? "");
  const [confirmText, setConfirmText] = useState("");

  const save = useMutation({
    mutationFn: () => api.updateMe({ name }),
    onSuccess: (u) => { qc.setQueryData(["me"], u); toast("success", "Saved"); },
    onError: (e: ApiError) => toast("error", e.message),
  });
  const del = useMutation({
    mutationFn: api.deleteAccount,
    onSuccess: () => { logout(); },
    onError: (e: ApiError) => toast("error", e.message),
  });

  return (
    <div className="mx-auto max-w-2xl space-y-10 px-5 py-8 sm:px-8">
      <h1 className="text-[32px] font-bold">Account &amp; privacy</h1>

      <section className="space-y-4">
        <h2 className="text-xl font-bold">Profile</h2>
        <form onSubmit={(e) => { e.preventDefault(); save.mutate(); }} className="flex items-end gap-3">
          <div className="flex-1">
            <Field label="Name" htmlFor="acct-name">
              <Input id="acct-name" value={name} onChange={(e) => setName(e.target.value)} />
            </Field>
          </div>
          <Button type="submit" variant="secondary" loading={save.isPending}>Save</Button>
        </form>
        <p className="text-sm text-slate">Signed in as {user?.email}</p>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-bold">How your documents are handled</h2>
        <ul className="list-disc space-y-2 pl-5 text-[15px] leading-7 marker:text-slate">
          <li>Only you can see your files, the text extracted from them, and your chats. Every search is limited to your own account.</li>
          <li>Files are stored on this server, never at a public link. Search indexing runs on this server too.</li>
          <li>To write an answer, the few passages relevant to your question are sent to the AI model provider (Anthropic). Whole files are never sent.</li>
          <li>Uploading a new version removes the old version’s text from search. Deleting a document removes the file, every version, and answers that quoted it.</li>
        </ul>
      </section>

      <section className="space-y-3 rounded-panel border border-danger/25 p-5">
        <h2 className="text-xl font-bold">Delete account</h2>
        <p className="text-slate">
          Permanently deletes your account, every document and version, and all chats. This can’t be undone.
        </p>
        <Field label='Type "delete my account" to confirm' htmlFor="confirm-delete">
          <Input id="confirm-delete" value={confirmText} onChange={(e) => setConfirmText(e.target.value)} autoComplete="off" />
        </Field>
        <Button variant="danger" disabled={confirmText.trim().toLowerCase() !== "delete my account"} loading={del.isPending} onClick={() => del.mutate()}>
          Delete account and all data
        </Button>
      </section>
    </div>
  );
}
