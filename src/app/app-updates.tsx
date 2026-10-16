"use client";

import { useIsMutating, useQueryClient } from "@tanstack/react-query";
import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type Dispatch, type ReactNode, type SetStateAction } from "react";

const UpdateBlockersContext = createContext<Dispatch<SetStateAction<number>> | null>(null);

export function useAppUpdateBlocker(isBlocked: boolean) {
  const setBlockers = useContext(UpdateBlockersContext);
  if (!setBlockers) throw new Error("AppUpdateProvider is required.");

  useLayoutEffect(() => {
    if (!isBlocked) return;
    setBlockers((count) => count + 1);
    return () => setBlockers((count) => count - 1);
  }, [isBlocked, setBlockers]);
}

export function AppUpdateProvider({ children }: { children: ReactNode }) {
  const [blockers, setBlockers] = useState(0);
  const pendingMutations = useIsMutating();
  const queryClient = useQueryClient();
  const hasDraft = useRef(false);

  useLayoutEffect(() => {
    hasDraft.current = blockers > 0;
  }, [blockers]);

  useEffect(() => {
    const currentVersion = process.env.NEXT_PUBLIC_APP_VERSION;
    if (process.env.NODE_ENV !== "production" || !currentVersion || blockers > 0 || pendingMutations > 0) return;

    const controller = new AbortController();
    let checking = false;
    let reloading = false;

    async function checkVersion() {
      const canReload = () => !controller.signal.aborted && !hasDraft.current && queryClient.isMutating() === 0;
      if (checking || reloading || document.visibilityState !== "visible" || !canReload()) return;
      checking = true;
      try {
        const response = await fetch("/api/app-version", {
          cache: "no-store",
          credentials: "omit",
          signal: controller.signal,
        });
        if (!response.ok) return;
        const data: unknown = await response.json();
        const version = data && typeof data === "object" && "version" in data ? data.version : null;
        if (typeof version === "string" && version.length > 0 && version !== currentVersion && canReload()) {
          reloading = true;
          window.location.reload();
        }
      } catch {
        // A failed version check must not interrupt offline use or an in-progress task.
      } finally {
        checking = false;
      }
    }

    void checkVersion();
    document.addEventListener("visibilitychange", checkVersion);
    window.addEventListener("focus", checkVersion);
    window.addEventListener("online", checkVersion);
    return () => {
      controller.abort();
      document.removeEventListener("visibilitychange", checkVersion);
      window.removeEventListener("focus", checkVersion);
      window.removeEventListener("online", checkVersion);
    };
  }, [blockers, pendingMutations, queryClient]);

  return <UpdateBlockersContext.Provider value={setBlockers}>{children}</UpdateBlockersContext.Provider>;
}
