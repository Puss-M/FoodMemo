import { create } from "zustand";

interface FollowStore {
  followingMap: Record<string, boolean>;
  setFollowStatus: (userId: string, isFollowing: boolean) => void;
  isFollowingUser: (userId: string) => boolean;
}

/**
 * Small client cache of follow state.
 *
 * Its only job is to keep every card and the profile header showing the same
 * answer for "am I following this person" after one of them toggles it. Server
 * state is still the source of truth on navigation.
 */
export const useFollowStore = create<FollowStore>((set, get) => ({
  followingMap: {},
  setFollowStatus: (userId, isFollowing) =>
    set((state) => ({ followingMap: { ...state.followingMap, [userId]: isFollowing } })),
  isFollowingUser: (userId) => Boolean(get().followingMap[userId]),
}));
