"use client";

import { useEffect, useState } from "react";
import { useChatStore } from "@/store/useChatStore";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import ChatWindow from "@/components/ChatWindow";

/**
 * Mounts the chat window when a conversation is requested.
 *
 * The session is resolved once here rather than in every consumer; the client
 * is the shared singleton, so this no longer re-subscribes on each render.
 */
export default function ChatProvider({ children }: { children: React.ReactNode }) {
  const { isOpen, targetUser, closeChat } = useChatStore();
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const { data } = await getSupabaseBrowserClient().auth.getUser();
      if (!cancelled) setCurrentUserId(data.user?.id ?? null);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <>
      {children}
      {isOpen && targetUser && currentUserId && (
        <ChatWindow currentUserId={currentUserId} targetUser={targetUser} onClose={closeChat} />
      )}
    </>
  );
}
