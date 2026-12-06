import { z } from "zod";

/**
 * Validation schemas for every server boundary.
 *
 * The previous code validated nothing server-side: the only "validation" was a
 * truthiness check and HTML `required` attributes, both trivially bypassed by
 * calling the server action or PostgREST directly. These schemas are the single
 * definition of what is valid, and they are shared by the server actions, the
 * client forms and the unit tests.
 */

export const usernameSchema = z
  .string()
  .trim()
  .min(1, "用户名不能为空")
  .max(20, "用户名最多 20 个字符")
  .regex(/^[\p{L}\p{N}_\-. ]+$/u, "用户名只能包含文字、数字、下划线、连字符和空格");

/**
 * Trim and lowercase *before* validating the format — `z.email()` checks the raw
 * string, so "User@Example.COM " would otherwise be rejected for its trailing
 * space.
 */
export const emailSchema = z.preprocess(
  (value) => (typeof value === "string" ? value.trim().toLowerCase() : value),
  z.email("邮箱格式不正确"),
);

export const passwordSchema = z
  .string()
  .min(8, "密码至少 8 位")
  .max(72, "密码最多 72 位") // bcrypt's limit; anything beyond is silently truncated
  .regex(/[a-zA-Z]/, "密码需包含字母")
  .regex(/\d/, "密码需包含数字");

export const inviteCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9]{6,12}$/, "邀请码格式不正确");

export const registerSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
  username: usernameSchema,
  inviteCode: inviteCodeSchema,
});

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "请输入密码"),
});

export const profileUpdateSchema = z.object({
  username: usernameSchema,
  bio: z.string().trim().max(160, "简介最多 160 字").nullable().optional(),
});

/** Accepts the comma/space separated string the composer produces. */
export const tagsSchema = z
  .array(z.string().trim().min(1).max(20))
  .max(8, "最多选择 8 个标签")
  .default([]);

export const coordsSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});

export const reviewSchema = z.object({
  content: z.string().trim().min(1, "写点什么吧").max(1000, "评价最多 1000 字"),
  tags: tagsSchema,
  imageUrls: z.array(z.url("图片地址无效")).max(9, "最多上传 9 张图片").default([]),
  locationName: z.string().trim().max(80).nullable().default(null),
  locationCoords: coordsSchema.nullable().default(null),
});

export const commentSchema = z.object({
  reviewId: z.uuid(),
  content: z.string().trim().min(1, "评论不能为空").max(500, "评论最多 500 字"),
  replyToUserId: z.uuid().nullable().default(null),
});

export const messageSchema = z.object({
  receiverId: z.uuid(),
  content: z.string().trim().min(1).max(2000),
});

export const feedQuerySchema = z.object({
  cursor: z.iso.datetime().optional(),
  cursorId: z.uuid().optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  tag: z.string().trim().max(20).optional(),
  cuisine: z.string().trim().max(20).optional(),
  q: z.string().trim().max(100).optional(),
});

/** Reject anything that is not a real image, before it reaches storage. */
export const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export function validateImageFile(file: { type: string; size: number }): string | null {
  if (!ALLOWED_IMAGE_TYPES.includes(file.type as (typeof ALLOWED_IMAGE_TYPES)[number])) {
    return "只支持 JPG、PNG、WebP 格式";
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return "图片不能超过 5MB";
  }
  return null;
}

/** Flatten a ZodError into the return shape server actions use. */
export function firstIssue(error: z.ZodError): { error: string; field?: string } {
  const issue = error.issues[0];
  return {
    error: issue?.message ?? "输入无效",
    field: issue?.path.join("."),
  };
}
