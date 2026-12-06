import { create } from "zustand";
import type { Coords } from "@/types/domain";

export interface ComposerDraft {
  content: string;
  tags: string[];
  imageUrls: string[];
  locationName: string | null;
  locationCoords: Coords | null;
}

interface ComposerStore {
  draft: ComposerDraft | null;
  setDraft: (draft: ComposerDraft) => void;
  clearDraft: () => void;
}

/**
 * Holds a withdrawn review while it is re-opened in the composer.
 *
 * Typed now — it used to carry `locationCoords: { lat; lng } | null` inline and
 * a comma-joined `tags: string`, which forced the composer to re-parse a string
 * that was never properly escaped.
 */
export const useComposerStore = create<ComposerStore>((set) => ({
  draft: null,
  setDraft: (draft) => set({ draft }),
  clearDraft: () => set({ draft: null }),
}));
