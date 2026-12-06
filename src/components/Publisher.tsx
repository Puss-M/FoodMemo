"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ImagePlus, MapPin, Send, X, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { validateImageFile, MAX_IMAGE_BYTES } from "@/lib/validation";
import { CUISINES, SCENARIOS, PRESET_TAGS, MAX_TAGS } from "@/lib/tags";
import { createReview } from "@/app/actions";
import { useComposerStore } from "@/store/useComposerStore";
import LocationPicker from "@/components/LocationPicker";
import type { Coords } from "@/types/domain";

const MAX_IMAGES = 9;

/**
 * Compress an image before upload.
 *
 * Kept client-side because it saves bandwidth, but it is no longer the only
 * guard: the bucket has a file-size and MIME allowlist, and the server action
 * validates the resulting URL list. A client-side-only limit is not a security
 * control.
 */
async function compressImage(file: File): Promise<File> {
  const bitmap = await createImageBitmap(file);
  const maxWidth = 1600;
  const scale = Math.min(1, maxWidth / bitmap.width);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) return file;
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/jpeg", 0.8),
  );
  if (!blob) return file;
  return new File([blob], "photo.jpg", { type: "image/jpeg" });
}

export default function Publisher({ userId }: { userId: string }) {
  const router = useRouter();
  const { draft, clearDraft } = useComposerStore();

  const [expanded, setExpanded] = useState(false);
  const [content, setContent] = useState("");
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [files, setFiles] = useState<File[]>([]);
  const [previews, setPreviews] = useState<string[]>([]);
  const [location, setLocation] = useState<{ name: string; coords: Coords } | null>(null);
  const [showLocation, setShowLocation] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Pick up a withdrawn review handed over by the feed.
  useEffect(() => {
    if (!draft) return;
    setContent(draft.content);
    setSelectedTags(draft.tags);
    setPreviews(draft.imageUrls);
    setLocation(
      draft.locationName && draft.locationCoords
        ? { name: draft.locationName, coords: draft.locationCoords }
        : null,
    );
    setExpanded(true);
    clearDraft();
  }, [draft, clearDraft]);

  // Revoke outstanding object URLs on unmount: the previous version leaked a
  // blob per selected image until the page was reloaded.
  useEffect(() => {
    return () => {
      setPreviews((current) => {
        for (const url of current) {
          if (url.startsWith("blob:")) URL.revokeObjectURL(url);
        }
        return current;
      });
    };
  }, []);

  function handleFiles(event: React.ChangeEvent<HTMLInputElement>) {
    const selected = Array.from(event.target.files ?? []);
    const room = MAX_IMAGES - previews.length;
    if (room <= 0) {
      toast.error(`最多上传 ${MAX_IMAGES} 张图片`);
      return;
    }

    const accepted: File[] = [];
    for (const file of selected.slice(0, room)) {
      const problem = validateImageFile(file);
      if (problem) {
        toast.error(`${file.name}: ${problem}`);
        continue;
      }
      accepted.push(file);
    }

    if (accepted.length > 0) {
      setFiles((prev) => [...prev, ...accepted]);
      setPreviews((prev) => [...prev, ...accepted.map((f) => URL.createObjectURL(f))]);
    }
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  function removeImage(index: number) {
    const url = previews[index];
    if (url?.startsWith("blob:")) {
      URL.revokeObjectURL(url);
      const blobIndex = previews.slice(0, index).filter((p) => p.startsWith("blob:")).length;
      setFiles((prev) => prev.filter((_, i) => i !== blobIndex));
    }
    setPreviews((prev) => prev.filter((_, i) => i !== index));
  }

  function toggleTag(tag: string) {
    setSelectedTags((prev) => {
      if (prev.includes(tag)) return prev.filter((t) => t !== tag);
      if (prev.length >= MAX_TAGS) {
        toast.error(`最多选择 ${MAX_TAGS} 个标签`);
        return prev;
      }
      return [...prev, tag];
    });
  }

  async function uploadImages(): Promise<string[]> {
    if (files.length === 0) return [];

    const supabase = getSupabaseBrowserClient();
    const urls: string[] = [];

    for (const file of files) {
      const compressed = await compressImage(file);
      if (compressed.size > MAX_IMAGE_BYTES) {
        throw new Error("图片压缩后仍然过大");
      }
      // The bucket policy requires the first path segment to be the user id.
      const path = `${userId}/${crypto.randomUUID()}.jpg`;

      const { error } = await supabase.storage
        .from("fm-images")
        .upload(path, compressed, { contentType: "image/jpeg", upsert: false });
      if (error) throw error;

      urls.push(supabase.storage.from("fm-images").getPublicUrl(path).data.publicUrl);
    }

    return urls;
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!content.trim() || submitting) return;

    setSubmitting(true);
    try {
      const uploaded = files.length > 0 ? await uploadImages() : [];
      const keptRemote = previews.filter((url) => !url.startsWith("blob:"));
      const imageUrls = [...keptRemote, ...uploaded];

      const result = await createReview({
        content: content.trim(),
        tags: selectedTags,
        imageUrls,
        locationName: location?.name ?? null,
        locationCoords: location?.coords ?? null,
      });

      if (!result.ok) {
        toast.error(result.error);
        return;
      }

      toast.success("发布成功");
      setContent("");
      setSelectedTags([]);
      setFiles([]);
      setPreviews([]);
      setLocation(null);
      setExpanded(false);
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "发布失败，请重试");
    } finally {
      setSubmitting(false);
    }
  }

  if (!expanded) {
    return (
      <button
        id="composer-trigger"
        type="button"
        onClick={() => setExpanded(true)}
        className="mb-8 flex w-full items-center gap-3 rounded-full border border-zinc-200 bg-white p-3 text-left text-sm text-zinc-500 shadow-sm transition-all hover:shadow-md"
      >
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-orange-100 text-base">
          ✏️
        </span>
        分享你今天吃了什么…
      </button>
    );
  }

  const remaining = 1000 - content.length;

  return (
    <form
      onSubmit={handleSubmit}
      className="mb-8 space-y-3 rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm"
    >
      <label htmlFor="review-content" className="sr-only">
        评价内容
      </label>
      <textarea
        id="review-content"
        value={content}
        onChange={(e) => setContent(e.target.value)}
        maxLength={1000}
        rows={3}
        autoFocus
        placeholder="味道怎么样？值不值得推荐？"
        className="w-full resize-none rounded-xl bg-zinc-50 px-3 py-2 text-[15px] text-zinc-900 placeholder:text-zinc-400 focus:ring-2 focus:ring-orange-500/20 focus:outline-none"
      />
      <div className="text-right text-xs text-zinc-400">还可输入 {remaining} 字</div>

      {previews.length > 0 && (
        <ul className="grid grid-cols-3 gap-2">
          {previews.map((url, index) => (
            <li key={url} className="relative aspect-square overflow-hidden rounded-lg">
              {/* eslint-disable-next-line @next/next/no-img-element -- blob: previews cannot go through next/image */}
              <img src={url} alt="" className="h-full w-full object-cover" />
              <button
                type="button"
                onClick={() => removeImage(index)}
                aria-label="移除图片"
                className="absolute top-1 right-1 rounded-full bg-black/60 p-1 text-white"
              >
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}

      <fieldset>
        <legend className="mb-1 text-xs font-medium text-zinc-500">菜系</legend>
        <div className="flex flex-wrap gap-1.5">
          {CUISINES.map((cuisine) => (
            <button
              key={cuisine}
              type="button"
              onClick={() => toggleTag(cuisine)}
              aria-pressed={selectedTags.includes(cuisine)}
              className={`rounded-full px-2.5 py-1 text-xs transition-colors ${
                selectedTags.includes(cuisine)
                  ? "bg-orange-500 text-white"
                  : "bg-zinc-100 text-zinc-600 hover:bg-zinc-200"
              }`}
            >
              {cuisine}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-1 text-xs font-medium text-zinc-500">场景 / 评价</legend>
        <div className="flex flex-wrap gap-1.5">
          {[...SCENARIOS, ...PRESET_TAGS].map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={() => toggleTag(tag)}
              aria-pressed={selectedTags.includes(tag)}
              className={`rounded-full px-2.5 py-1 text-xs transition-colors ${
                selectedTags.includes(tag)
                  ? "bg-blue-500 text-white"
                  : "bg-zinc-100 text-zinc-600 hover:bg-zinc-200"
              }`}
            >
              {tag}
            </button>
          ))}
        </div>
      </fieldset>

      {location && (
        <div className="flex items-center gap-2 rounded-lg bg-orange-50 px-3 py-2 text-sm text-orange-800">
          <MapPin className="h-4 w-4" aria-hidden="true" />
          {location.name}
          <button
            type="button"
            onClick={() => setLocation(null)}
            className="ml-auto text-xs text-orange-700 hover:underline"
          >
            移除
          </button>
        </div>
      )}

      <div className="flex items-center justify-between border-t border-zinc-100 pt-3">
        <div className="flex items-center gap-1">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            onChange={handleFiles}
            className="hidden"
            id="review-images"
          />
          <label
            htmlFor="review-images"
            className="cursor-pointer rounded-lg p-2 text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-900"
            aria-label="添加图片"
          >
            <ImagePlus className="h-5 w-5" aria-hidden="true" />
          </label>
          <button
            type="button"
            onClick={() => setShowLocation(true)}
            aria-label="添加位置"
            className="rounded-lg p-2 text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-900"
          >
            <MapPin className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setExpanded(false);
              setContent("");
              setFiles([]);
              setPreviews([]);
              setSelectedTags([]);
            }}
            className="rounded-xl px-3 py-2 text-sm text-zinc-500 hover:bg-zinc-100"
          >
            取消
          </button>
          <button
            type="submit"
            disabled={!content.trim() || submitting}
            className="inline-flex items-center gap-2 rounded-xl bg-orange-500 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Send className="h-4 w-4" aria-hidden="true" />
            )}
            发布
          </button>
        </div>
      </div>

      {showLocation && (
        <LocationPicker
          onSelect={(selected) => {
            setLocation({ name: selected.name, coords: { lat: selected.lat, lng: selected.lng } });
            setShowLocation(false);
          }}
          onClose={() => setShowLocation(false)}
        />
      )}
    </form>
  );
}
