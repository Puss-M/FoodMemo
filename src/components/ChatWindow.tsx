"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { X, Send, Loader2, MessageCircle } from "lucide-react";
import { toast } from "sonner";

interface Message {
  id: string;
  sender_id: string;
  receiver_id: string;
  content: string;
  is_read: boolean;
  created_at: string;
}

interface ChatWindowProps {
  currentUserId: string;
  targetUser: {
    id: string;
    username: string;
    avatar_url: string | null;
  };
  onClose: () => void;
}

export default function ChatWindow({ currentUserId, targetUser, onClose }: ChatWindowProps) {
  const supabase = getSupabaseBrowserClient();
  const [messages, setMessages] = useState<Message[]>([]);
  const [newMessage, setNewMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const fetchMessages = useCallback(async () => {
    // `loading` already starts as true; setting it again before the await would
    // be a synchronous setState inside the caller's effect.
    const { data, error } = await supabase
      .from("messages")
      .select("*")
      .or(
        `and(sender_id.eq.${currentUserId},receiver_id.eq.${targetUser.id}),and(sender_id.eq.${targetUser.id},receiver_id.eq.${currentUserId})`,
      )
      .order("created_at", { ascending: true });

    if (!error && data) {
      setMessages(data);
    }
    setLoading(false);
  }, [currentUserId, supabase, targetUser.id]);

  // Fetch messages
  useEffect(() => {
    // Intentional: this effect subscribes to an external system and the initial
    // fetch is part of that subscription lifecycle. `fetchMessages` is async, so
    // its setState calls land in a microtask, not synchronously during render —
    // which is exactly the pattern the rule is guarding against.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void fetchMessages();

    // Subscribe to realtime updates
    const channel = supabase
      .channel("messages")
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "messages",
          filter: `receiver_id=eq.${currentUserId}`,
        },
        (payload: { new: Message }) => {
          // Only add if it's from the person we are chatting with
          if (payload.new.sender_id === targetUser.id) {
            setMessages((prev) => [...prev, payload.new]);
          }
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [currentUserId, targetUser.id, supabase, fetchMessages]);

  // Auto scroll to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMessage.trim()) return;

    setSending(true);
    const { error } = await supabase.from("messages").insert({
      sender_id: currentUserId,
      receiver_id: targetUser.id,
      content: newMessage.trim(),
    });

    if (error) {
      toast.error("发送失败");
      console.error(error);
      setSending(false);
    } else {
      setNewMessage("");
      setSending(false);
      // Optimistic update (or rather, confirms successful send)
      const sentMsg: Message = {
        id: "temp-" + Date.now(),
        sender_id: currentUserId,
        receiver_id: targetUser.id,
        content: newMessage.trim(),
        is_read: false,
        created_at: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, sentMsg]);
    }
  };

  const timeAgo = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMin = Math.floor(diffMs / 60000);

    if (diffMin < 1) return "刚刚";
    if (diffMin < 60) return `${diffMin}分钟前`;
    const diffHour = Math.floor(diffMin / 60);
    if (diffHour < 24) return `${diffHour}小时前`;
    return date.toLocaleDateString("zh-CN", { month: "short", day: "numeric" });
  };

  return (
    <div className="fixed right-4 bottom-4 z-50 flex h-96 w-80 flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-zinc-100 bg-linear-to-r from-orange-500 to-orange-400 p-3">
        <div className="flex items-center gap-2">
          <img
            src={
              targetUser.avatar_url ||
              `https://api.dicebear.com/7.x/initials/svg?seed=${targetUser.username}`
            }
            alt=""
            className="h-8 w-8 rounded-full border-2 border-white/50"
          />
          <span className="font-medium text-white">{targetUser.username}</span>
        </div>
        <button onClick={onClose} className="p-1 text-white/70 hover:text-white">
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Messages */}
      <div className="flex-1 space-y-3 overflow-y-auto bg-zinc-50 p-3">
        {loading ? (
          <div className="flex h-full items-center justify-center">
            <Loader2 className="h-6 w-6 animate-spin text-zinc-300" />
          </div>
        ) : messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center text-zinc-400">
            <MessageCircle className="mb-2 h-12 w-12 opacity-30" />
            <p className="text-sm">开始聊天吧！</p>
          </div>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex ${msg.sender_id === currentUserId ? "justify-end" : "justify-start"}`}
            >
              <div
                className={`max-w-[70%] rounded-2xl px-3 py-2 text-sm ${
                  msg.sender_id === currentUserId
                    ? "rounded-br-sm bg-orange-500 text-white"
                    : "rounded-bl-sm border border-zinc-100 bg-white text-zinc-800"
                }`}
              >
                <p>{msg.content}</p>
                <p
                  className={`mt-1 text-[10px] ${msg.sender_id === currentUserId ? "text-white/60" : "text-zinc-400"}`}
                >
                  {timeAgo(msg.created_at)}
                </p>
              </div>
            </div>
          ))
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Input */}
      <form onSubmit={handleSend} className="border-t border-zinc-100 bg-white p-3">
        <div className="flex gap-2">
          <input
            type="text"
            value={newMessage}
            onChange={(e) => setNewMessage(e.target.value)}
            placeholder="输入消息..."
            className="flex-1 rounded-full border border-zinc-200 px-3 py-2 text-sm focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20 focus:outline-none"
          />
          <button
            type="submit"
            disabled={!newMessage.trim() || sending}
            className="rounded-full bg-orange-500 p-2 text-white transition-colors hover:bg-orange-600 disabled:opacity-50"
          >
            {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          </button>
        </div>
      </form>
    </div>
  );
}
