"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { Loader2 } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { fetchFollowers, fetchFollowing } from "@/app/feed-actions";

interface Person {
  id: string;
  username: string;
  avatar_url: string | null;
}

interface FollowsModalProps {
  open: boolean;
  type: "followers" | "following";
  userId: string;
  onClose: () => void;
}

/**
 * Followers / following list.
 *
 * Rebuilt on the shared Modal primitive, so it now has role="dialog",
 * aria-modal, Escape-to-close, a focus trap and a labelled close button — none
 * of which the original had. It also derives follow state from the server
 * instead of a second local `followingIds` array that could disagree with the
 * rest of the app.
 */
export default function FollowsModal({ open, type, userId, onClose }: FollowsModalProps) {
  const [people, setPeople] = useState<Person[] | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) {
      setPeople(null);
      return;
    }
    let cancelled = false;
    setLoading(true);

    void (async () => {
      try {
        const list =
          type === "followers" ? await fetchFollowers(userId) : await fetchFollowing(userId);
        if (!cancelled) setPeople(list);
      } catch {
        if (!cancelled) setPeople([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [open, type, userId]);

  return (
    <Modal open={open} onClose={onClose} title={type === "followers" ? "粉丝" : "关注"}>
      <div className="p-4">
        {loading ? (
          <div className="flex justify-center py-10">
            <Loader2 className="h-5 w-5 animate-spin text-zinc-400" aria-label="加载中" />
          </div>
        ) : people && people.length > 0 ? (
          <ul className="space-y-1">
            {people.map((person) => (
              <li key={person.id}>
                <Link
                  href={`/user/${person.id}`}
                  onClick={onClose}
                  className="flex items-center gap-3 rounded-lg p-2 transition-colors hover:bg-zinc-50"
                >
                  <Image
                    src={
                      person.avatar_url ??
                      `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(person.username)}`
                    }
                    alt=""
                    width={40}
                    height={40}
                    className="h-10 w-10 rounded-full bg-zinc-100 object-cover"
                  />
                  <span className="font-medium text-zinc-900">{person.username}</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="py-10 text-center text-sm text-zinc-500">这里还是空的</p>
        )}
      </div>
    </Modal>
  );
}
