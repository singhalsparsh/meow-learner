"use client";

import { useEffect, useState } from "react";

/**
 * Global offline indicator. Listens to the browser's online/offline events and
 * renders a non-modal banner. No service worker this phase (TODO(phase-8)).
 */
export function OfflineBanner() {
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    const update = () => setOffline(!navigator.onLine);
    update();
    window.addEventListener("offline", update);
    window.addEventListener("online", update);
    return () => {
      window.removeEventListener("offline", update);
      window.removeEventListener("online", update);
    };
  }, []);

  if (!offline) {
    return null;
  }

  return (
    <div role="status" className="border-b border-border bg-surface-2 px-4 py-2 text-center text-sm text-foreground">
      You&apos;re offline — your work is saved on this device.
    </div>
  );
}
