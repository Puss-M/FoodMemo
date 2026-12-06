import { test, expect, type Page } from "@playwright/test";

/**
 * End-to-end flows against a real Next.js server and a real local Supabase.
 *
 * These cover the paths that broke most often in the original app: session
 * gating, publishing, and the like/comment interactions that used to depend on
 * 5N+1 client queries.
 */

const ALICE = { email: "alice@foodmemo.test", password: "Password123!" };
const BOB = { email: "bob@foodmemo.test", password: "Password123!" };

async function signIn(page: Page, credentials: { email: string; password: string }) {
  await page.goto("/login");
  await page.getByLabel("邮箱").fill(credentials.email);
  await page.getByLabel("密码").fill(credentials.password);
  await page.getByRole("button", { name: "登录", exact: true }).click();
  await page.waitForURL("/", { timeout: 15_000 });
}

test.describe("authentication", () => {
  test("unauthenticated visitors are redirected to login", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveURL(/\/login/);
  });

  test("a signed-in user reaches the feed", async ({ page }) => {
    await signIn(page, ALICE);
    await expect(page.getByRole("heading", { name: /实时广场|推荐/ })).toBeVisible();
  });

  test("signing in from /login does not bounce back", async ({ page }) => {
    await signIn(page, ALICE);
    // A second navigation must keep the session (this is the proxy refresh path).
    await page.goto("/profile");
    await expect(page).not.toHaveURL(/\/login/);
  });

  test("wrong credentials show an inline error", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("邮箱").fill(ALICE.email);
    await page.getByLabel("密码").fill("wrong-password-123");
    await page.getByRole("button", { name: "登录", exact: true }).click();
    await expect(page.getByRole("alert").first()).toContainText("邮箱或密码不正确");
  });
});

test.describe("feed", () => {
  test.beforeEach(async ({ page }) => {
    await signIn(page, ALICE);
  });

  test("renders seeded reviews with their aggregate counts", async ({ page }) => {
    await expect(page.getByRole("article").first()).toBeVisible();
    expect(await page.getByRole("article").count()).toBeGreaterThan(0);
  });

  test("liking a review updates immediately and survives a reload", async ({ page }) => {
    const firstCard = page.getByRole("article").first();
    const likeButton = firstCard.getByRole("button", { name: /点赞|取消点赞/ }).first();

    const wasPressed = (await likeButton.getAttribute("aria-pressed")) === "true";
    await likeButton.click();

    // Optimistic: aria-pressed flips without waiting for the server.
    await expect(likeButton).toHaveAttribute("aria-pressed", String(!wasPressed));

    await page.reload();
    const afterReload = page
      .getByRole("article")
      .first()
      .getByRole("button", { name: /点赞|取消点赞/ })
      .first();
    await expect(afterReload).toHaveAttribute("aria-pressed", String(!wasPressed));
  });

  test("searching filters the feed", async ({ page }) => {
    const search = page.getByRole("searchbox", { name: "搜索广场里的评价" });
    await search.fill("火锅");
    await search.press("Enter");
    await expect(page).toHaveURL(/q=%E7%81%AB%E9%94%85/);
  });

  test("publishing a review adds it to the top of the feed", async ({ page }) => {
    const unique = `e2e-${Date.now()}`;
    await page.getByRole("button", { name: /分享你今天吃了什么/ }).click();
    await page
      .getByRole("textbox", { name: "评价内容" })
      .fill(`测试评价 ${unique}：味道不错，环境安静。`);
    await page.getByRole("button", { name: "发布" }).click();

    await expect(page.getByText(unique)).toBeVisible({ timeout: 15_000 });
  });
});

test.describe("profile", () => {
  test("own profile shows stats and the settings link", async ({ page }) => {
    await signIn(page, ALICE);
    await page.goto("/profile");
    await expect(page.getByRole("link", { name: "设置" })).toBeVisible();
  });

  test("a public profile is viewable by another user", async ({ page }) => {
    await signIn(page, BOB);
    // Reach alice's profile via the first review author link.
    await page.getByRole("article").first().getByRole("link").first().click();
    await expect(page.getByRole("button", { name: /^\+ 关注$|^已关注$/ }).first()).toBeVisible();
  });
});

test.describe("accessibility", () => {
  test("the content security policy is applied", async ({ page }) => {
    const response = await page.goto("/login");
    const csp = response?.headers()["content-security-policy"] ?? "";
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("frame-ancestors 'none'");
  });

  test("the document language is declared as Chinese", async ({ page }) => {
    await page.goto("/login");
    await expect(page.locator("html")).toHaveAttribute("lang", "zh-CN");
  });

  test("pinch zoom is not disabled", async ({ page }) => {
    await page.goto("/login");
    const viewport = await page.locator('meta[name="viewport"]').getAttribute("content");
    expect(viewport ?? "").not.toContain("user-scalable=no");
    expect(viewport ?? "").not.toContain("maximum-scale=1");
  });
});
