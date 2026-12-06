"use client";

import { useState } from "react";
import Image from "next/image";
import { Upload, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { validateImageFile } from "@/lib/validation";
import { updateAvatarUrl } from "@/app/actions";

/**
 * Avatar upload.
 *
 * Hardened: the extension is no longer taken from the filename (an attacker
 * could upload `x.html`), the MIME type and size are checked, and the path is
 * always `<uid>/avatar.jpg` inside the `avatars` bucket, whose policy requires
 * that prefix. The profile update goes through a server action so it is
 * validated and audited like every other write.
 */
export default function AvatarUpload() {
  const [uploading, setUploading] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);

  async function handleUpload(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;

    const problem = validateImageFile(file);
    if (problem) {
      toast.error(problem);
      return;
    }

    setUploading(true);
    try {
      const supabase = getSupabaseBrowserClient();
      const { data: userData } = await supabase.auth.getUser();
      if (!userData.user) throw new Error("请先登录");

      // Extension derived from type, never from the user-supplied filename.
      const extension =
        file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
      const path = `${userData.user.id}/avatar.${extension}`;

      const { error: uploadError } = await supabase.storage
        .from("avatars")
        .upload(path, file, { upsert: true, contentType: file.type });
      if (uploadError) throw uploadError;

      const publicUrl = supabase.storage.from("avatars").getPublicUrl(path).data.publicUrl;

      const result = await updateAvatarUrl(publicUrl);
      if (!result.ok) throw new Error(result.error);

      setPreview(publicUrl);
      toast.success("头像已更新");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "上传失败");
    } finally {
      setUploading(false);
      event.target.value = "";
    }
  }

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="group relative">
        <div className="h-24 w-24 overflow-hidden rounded-full border-4 border-white bg-zinc-100 shadow-lg">
          {preview ? (
            <Image
              src={preview}
              alt="当前头像"
              width={96}
              height={96}
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-2xl font-bold text-zinc-400">
              👤
            </div>
          )}
        </div>

        <label
          htmlFor="avatar-upload"
          className="absolute inset-0 flex cursor-pointer items-center justify-center rounded-full bg-black/40 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100"
        >
          <span className="sr-only">更换头像</span>
          {uploading ? (
            <Loader2 className="h-6 w-6 animate-spin text-white" aria-hidden="true" />
          ) : (
            <Upload className="h-6 w-6 text-white" aria-hidden="true" />
          )}
        </label>

        <input
          type="file"
          id="avatar-upload"
          accept="image/jpeg,image/png,image/webp"
          onChange={handleUpload}
          disabled={uploading}
          className="sr-only"
        />
      </div>

      <p className="text-xs text-zinc-500">点击头像更换 · 支持 JPG/PNG/WebP，≤5MB</p>
    </div>
  );
}
