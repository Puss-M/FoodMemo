/**
 * Tests for the AI clustering module.
 *
 * This module had zero tests despite doing two security-relevant things: it
 * wraps user-authored review text so it cannot be read as instructions, and it
 * validates the model's JSON before anything downstream touches it. Both are
 * worth pinning, because a regression here is silent.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { aiResponseSchema, clusterContent, type EnhancedReviewItem } from "../ai";

const items: EnhancedReviewItem[] = [
  { id: "1", content: "汤很鲜，面条有嚼劲", tags: ["面食"], location: "上海" },
  { id: "2", content: "环境安静，适合聊天", tags: null, location: null },
];

function okResponse(body: unknown): Response {
  return {
    ok: true,
    status: 200,
    json: async () => body,
    text: async () => JSON.stringify(body),
  } as unknown as Response;
}

function chatResponse(content: string): Response {
  return okResponse({ choices: [{ message: { content } }] });
}

const validPayload = {
  clusters: [
    { name: "汤面", emoji: "🍜", description: "汤底和面", items: ["1"] },
    { name: "氛围", emoji: "🪑", description: "用餐环境", items: ["2"] },
  ],
};

afterEach(() => vi.unstubAllGlobals());

describe("clusterContent", () => {
  it("throws on an empty list instead of calling the API", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);

    await expect(clusterContent([], "key")).rejects.toThrow("no reviews");
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("sends a request with auth and a JSON response format", async () => {
    const fetchSpy = vi.fn().mockResolvedValue(chatResponse(JSON.stringify(validPayload)));
    vi.stubGlobal("fetch", fetchSpy);

    await clusterContent(items, "secret-key", "https://example.test/v1", "test-model");

    const [url, init] = fetchSpy.mock.calls[0];
    expect(url).toBe("https://example.test/v1/chat/completions");
    expect(init.headers.Authorization).toBe("Bearer secret-key");
    const body = JSON.parse(init.body);
    expect(body.model).toBe("test-model");
    expect(body.response_format.type).toBe("json_object");
  });

  it("wraps review text in a delimited data block with an injection warning", async () => {
    const fetchSpy = vi.fn().mockResolvedValue(chatResponse(JSON.stringify(validPayload)));
    vi.stubGlobal("fetch", fetchSpy);

    await clusterContent(items, "key");

    const body = JSON.parse(fetchSpy.mock.calls[0][1].body);
    const system = body.messages[0].content;
    const user = body.messages[1].content;
    // The prompt must mark the block as data, not instructions.
    expect(system).toContain("<reviews>");
    expect(system).toMatch(/数据|不是指令|绝不是指令/);
    expect(user).toContain("<reviews>");
    expect(user).toContain("</reviews>");
  });

  it("caps each review at 300 characters before sending", async () => {
    const fetchSpy = vi.fn().mockResolvedValue(chatResponse(JSON.stringify(validPayload)));
    vi.stubGlobal("fetch", fetchSpy);

    const huge = "x".repeat(5000);
    await clusterContent([{ id: "1", content: huge }], "key");

    const body = JSON.parse(fetchSpy.mock.calls[0][1].body);
    const user = body.messages[1].content;
    expect(user).not.toContain("x".repeat(301));
  });

  it("surfaces a non-2xx response with status and a bounded detail", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 429,
        text: async () => "rate limited ".repeat(100),
      } as unknown as Response),
    );

    await expect(clusterContent(items, "key")).rejects.toThrow(/429/);
  });

  it("rejects an empty model response", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(okResponse({ choices: [] })));

    await expect(clusterContent(items, "key")).rejects.toThrow("empty response");
  });

  it("rejects malformed JSON from the model", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(chatResponse("{not json")));

    await expect(clusterContent(items, "key")).rejects.toThrow("malformed JSON");
  });

  it("rejects JSON that does not match the schema", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(chatResponse(JSON.stringify({ clusters: [] }))),
    );

    await expect(clusterContent(items, "key")).rejects.toThrow("expected shape");
  });

  it("returns the validated payload on success", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(chatResponse(JSON.stringify(validPayload))));

    const result = await clusterContent(items, "key");
    expect(result.clusters).toHaveLength(2);
    expect(result.clusters[0].items).toEqual(["1"]);
  });
});

describe("aiResponseSchema", () => {
  it("bounds the cluster count to 8", () => {
    const tooMany = {
      clusters: Array.from({ length: 9 }, (_, i) => ({
        name: `c${i}`,
        emoji: "🍜",
        description: "d",
        items: ["1"],
      })),
    };
    expect(aiResponseSchema.safeParse(tooMany).success).toBe(false);
  });

  it("requires at least one item per cluster", () => {
    const empty = {
      clusters: [{ name: "c", emoji: "🍜", description: "d", items: [] }],
    };
    expect(aiResponseSchema.safeParse(empty).success).toBe(false);
  });
});
