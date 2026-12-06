import { describe, expect, it } from "vitest";
import {
  commentSchema,
  feedQuerySchema,
  firstIssue,
  inviteCodeSchema,
  passwordSchema,
  profileUpdateSchema,
  registerSchema,
  reviewSchema,
  usernameSchema,
  validateImageFile,
} from "@/lib/validation";

describe("usernameSchema", () => {
  it("accepts Chinese names", () => {
    expect(usernameSchema.safeParse("干饭王").success).toBe(true);
  });

  it("rejects an empty or whitespace-only name", () => {
    expect(usernameSchema.safeParse("   ").success).toBe(false);
  });

  it("rejects more than 20 characters", () => {
    expect(usernameSchema.safeParse("a".repeat(21)).success).toBe(false);
  });

  it("rejects markup characters", () => {
    expect(usernameSchema.safeParse("<script>x</script>").success).toBe(false);
  });
});

describe("passwordSchema", () => {
  it("requires letters and digits", () => {
    expect(passwordSchema.safeParse("alllettersonly").success).toBe(false);
    expect(passwordSchema.safeParse("123456789").success).toBe(false);
    expect(passwordSchema.safeParse("Password123").success).toBe(true);
  });

  it("rejects shorter than 8 characters", () => {
    expect(passwordSchema.safeParse("Ab1").success).toBe(false);
  });

  it("rejects beyond bcrypt's 72-byte limit", () => {
    expect(passwordSchema.safeParse(`a1${"x".repeat(80)}`).success).toBe(false);
  });
});

describe("inviteCodeSchema", () => {
  it("normalises case and whitespace", () => {
    const parsed = inviteCodeSchema.parse("  abc123  ");
    expect(parsed).toBe("ABC123");
  });

  it("rejects codes shorter than 6 characters", () => {
    expect(inviteCodeSchema.safeParse("AB12").success).toBe(false);
  });

  it("rejects symbols", () => {
    expect(inviteCodeSchema.safeParse("ABC-123").success).toBe(false);
  });
});

describe("registerSchema", () => {
  it("lowercases the email", () => {
    const parsed = registerSchema.parse({
      email: "User@Example.COM ",
      password: "Password123",
      username: "小明",
      inviteCode: "abc123",
    });
    expect(parsed.email).toBe("user@example.com");
    expect(parsed.inviteCode).toBe("ABC123");
  });

  it("rejects a malformed email", () => {
    const result = registerSchema.safeParse({
      email: "not-an-email",
      password: "Password123",
      username: "小明",
      inviteCode: "abc123",
    });
    expect(result.success).toBe(false);
  });
});

describe("reviewSchema", () => {
  const base = {
    content: "很好吃",
    tags: ["川菜"],
    imageUrls: [],
    locationName: null,
    locationCoords: null,
  };

  it("accepts a minimal review", () => {
    expect(reviewSchema.safeParse(base).success).toBe(true);
  });

  it("rejects empty content", () => {
    expect(reviewSchema.safeParse({ ...base, content: "   " }).success).toBe(false);
  });

  it("rejects more than 1000 characters", () => {
    expect(reviewSchema.safeParse({ ...base, content: "x".repeat(1001) }).success).toBe(false);
  });

  it("rejects more than 9 images", () => {
    const imageUrls = Array.from({ length: 10 }, (_, i) => `https://cdn.example.com/${i}.jpg`);
    expect(reviewSchema.safeParse({ ...base, imageUrls }).success).toBe(false);
  });

  it("rejects more than 8 tags", () => {
    expect(reviewSchema.safeParse({ ...base, tags: Array(9).fill("tag") }).success).toBe(false);
  });

  it("rejects out-of-range coordinates", () => {
    const result = reviewSchema.safeParse({
      ...base,
      locationCoords: { lat: 200, lng: 0 },
    });
    expect(result.success).toBe(false);
  });
});

describe("commentSchema", () => {
  it("rejects a non-uuid review id", () => {
    expect(
      commentSchema.safeParse({ reviewId: "abc", content: "hi", replyToUserId: null }).success,
    ).toBe(false);
  });

  it("rejects content over 500 characters", () => {
    expect(
      commentSchema.safeParse({
        reviewId: "6f1a5b0e-0000-4000-8000-000000000000",
        content: "x".repeat(501),
        replyToUserId: null,
      }).success,
    ).toBe(false);
  });
});

describe("profileUpdateSchema", () => {
  it("allows a null bio", () => {
    expect(profileUpdateSchema.safeParse({ username: "小明", bio: null }).success).toBe(true);
  });

  it("rejects a bio over 160 characters", () => {
    expect(profileUpdateSchema.safeParse({ username: "小明", bio: "x".repeat(161) }).success).toBe(
      false,
    );
  });
});

describe("feedQuerySchema", () => {
  it("defaults the limit", () => {
    expect(feedQuerySchema.parse({}).limit).toBe(20);
  });

  it("coerces a string limit from the query string", () => {
    expect(feedQuerySchema.parse({ limit: "5" }).limit).toBe(5);
  });

  it("clamps out-of-range limits", () => {
    expect(feedQuerySchema.safeParse({ limit: 0 }).success).toBe(false);
    expect(feedQuerySchema.safeParse({ limit: 100 }).success).toBe(false);
  });
});

describe("validateImageFile", () => {
  it("accepts jpeg/png/webp under the size cap", () => {
    expect(validateImageFile({ type: "image/jpeg", size: 1024 })).toBeNull();
  });

  it("rejects svg, which can carry script", () => {
    expect(validateImageFile({ type: "image/svg+xml", size: 1024 })).toContain("JPG");
  });

  it("rejects files over 5MB", () => {
    expect(validateImageFile({ type: "image/png", size: 6 * 1024 * 1024 })).toContain("5MB");
  });
});

describe("firstIssue", () => {
  it("returns the message and field path of the first problem", () => {
    const result = reviewSchema.safeParse({ content: "", tags: [], imageUrls: [] });
    expect(result.success).toBe(false);
    if (!result.success) {
      const issue = firstIssue(result.error);
      expect(issue.error).toBeTruthy();
      expect(issue.field).toBe("content");
    }
  });
});
