import { WifiOff } from "lucide-react";
import { useEffect, useState } from "react";

/** Say it once, at the top, instead of letting every request fail with its own error. */
export function OfflineBanner() {
  const [offline, setOffline] = useState(typeof navigator !== "undefined" && !navigator.onLine);
  useEffect(() => {
    const on = () => setOffline(false);
    const off = () => setOffline(true);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => { window.removeEventListener("online", on); window.removeEventListener("offline", off); };
  }, []);
  if (!offline) return null;
  return (
    <div role="status" className="flex items-center justify-center gap-2 bg-ink px-4 py-2 text-center text-[14px] text-paper">
      <WifiOff className="h-4 w-4 shrink-0" />
      You’re offline. Your documents are safe – questions and uploads will work again when you reconnect.
    </div>
  );
}
