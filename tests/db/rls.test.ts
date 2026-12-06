/**
 * Live database tests.
 *
 * These connect to the local Supabase stack and assert the properties that the
 * audit found broken in the previous schema:
 *
 *   1. a user cannot read another user's private bookmarks
 *   2. a user cannot write a review as somebody else
 *   3. a user can delete only their own review (which failed silently before)
 *   4. an invitation code can be consumed exactly once, even under concurrency
 *   5. get_feed returns per-card state in a single query
 *
 * Run with: npm run test:db
 * Requires: supabase start
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Database } from "@/types/database";
import { LOCAL_URL as URL, localKeys } from "./local-supabase";

type Client = SupabaseClient<Database>;

const run = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const aliceEmail = `alice-${run}@foodmemo.test`;
const bobEmail = `bob-${run}@foodmemo.test`;

// Resolved inside beforeAll, not at module scope, so a missing key is a clear
// test failure ("set NEXT_PUBLIC_SUPABASE_ANON_KEY") rather than a crash while
// the file is being imported.
let admin: Client;
let anonKey: string;

let alice: Client;
let bob: Client;
let aliceId: string;
let bobId: string;
let aliceReviewId: string;

async function signUpAs(email: string, username: string): Promise<{ client: Client; id: string }> {
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password: "Password123!",
    email_confirm: true,
    user_metadata: { username },
  });
  if (error) throw error;

  const client = createClient<Database>(URL, anonKey);
  const { error: signInError } = await client.auth.signInWithPassword({
    email,
    password: "Password123!",
  });
  if (signInError) throw signInError;

  return { client, id: data.user.id };
}

beforeAll(async () => {
  const keys = localKeys();
  anonKey = keys.anonKey;
  admin = createClient<Database>(URL, keys.serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const a = await signUpAs(aliceEmail, `alice${run}`.slice(0, 28));
  alice = a.client;
  aliceId = a.id;

  const b = await signUpAs(bobEmail, `bob${run}`.slice(0, 28));
  bob = b.client;
  bobId = b.id;

  const { data, error } = await alice
    .from("reviews")
    .insert({ user_id: aliceId, content: `integration review ${run}`, tags: ["川菜"] })
    .select("id")
    .single();
  if (error) throw error;
  aliceReviewId = data.id;
});

afterAll(async () => {
  // Deleting the auth user cascades through profiles -> reviews -> likes, etc.
  await admin.auth.admin.deleteUser(aliceId).catch(() => {});
  await admin.auth.admin.deleteUser(bobId).catch(() => {});
});

describe("profiles", () => {
  it("creates a profile automatically from auth metadata", async () => {
    const { data } = await admin.from("profiles").select("username").eq("id", aliceId).single();

    expect(data?.username).toBe(`alice${run}`.slice(0, 28));
  });

  it("rejects a username longer than the column constraint", async () => {
    const { error } = await alice
      .from("profiles")
      .update({ username: "x".repeat(31) })
      .eq("id", aliceId);

    expect(error).not.toBeNull();
  });
});

describe("bookmarks are private", () => {
  it("hides alice's bookmark from bob", async () => {
    const { error: insertError } = await alice
      .from("fm_bookmarks")
      .insert({ user_id: aliceId, review_id: aliceReviewId });
    expect(insertError).toBeNull();

    const { data: asAlice } = await alice.from("fm_bookmarks").select("review_id");
    expect(asAlice).toHaveLength(1);

    const { data: asBob } = await bob.from("fm_bookmarks").select("review_id");
    expect(asBob).toHaveLength(0);
  });
});

describe("review ownership", () => {
  it("prevents writing a review attributed to another user", async () => {
    const { error } = await bob.from("reviews").insert({ user_id: aliceId, content: "forged" });

    expect(error).not.toBeNull();
    expect(error?.code).toBe("42501"); // insufficient_privilege from RLS
  });

  it("lets the author delete their own review", async () => {
    const { data: created, error: createError } = await alice
      .from("reviews")
      .insert({ user_id: aliceId, content: `to be deleted ${run}` })
      .select("id")
      .single();
    expect(createError).toBeNull();

    const { error: deleteError } = await alice.from("reviews").delete().eq("id", created!.id);
    expect(deleteError).toBeNull();

    const { data: remaining } = await admin.from("reviews").select("id").eq("id", created!.id);
    expect(remaining).toHaveLength(0);
  });

  it("does not let another user delete the review", async () => {
    await bob.from("reviews").delete().eq("id", aliceReviewId);

    const { data } = await admin.from("reviews").select("id").eq("id", aliceReviewId);
    expect(data).toHaveLength(1);
  });
});

describe("invitation codes are single-use and atomic", () => {
  it("consumes a code exactly once under concurrent claims", async () => {
    const code = `T${run.replace(/\W/g, "").slice(0, 9).toUpperCase()}`;
    const { error: seedError } = await admin
      .from("fm_invitation_codes")
      .insert({ code, generated_by: aliceId });
    expect(seedError).toBeNull();

    // Fire five claims in parallel; the UPDATE ... WHERE is_used = false
    // predicate means only one can return a row.
    const attempts = await Promise.all(
      Array.from({ length: 5 }, () =>
        admin.rpc("consume_invitation_code", { p_code: code }).then((r) => r.data?.length ?? 0),
      ),
    );

    expect(attempts.filter((n) => n === 1)).toHaveLength(1);
    expect(attempts.reduce((a, b) => a + b, 0)).toBe(1);
  });

  it("returns nothing for an already-used code", async () => {
    const code = `U${run.replace(/\W/g, "").slice(0, 9).toUpperCase()}`;
    await admin.from("fm_invitation_codes").insert({ code, generated_by: aliceId });

    const first = await admin.rpc("consume_invitation_code", { p_code: code });
    const second = await admin.rpc("consume_invitation_code", { p_code: code });

    expect(first.data).toHaveLength(1);
    expect(second.data).toHaveLength(0);
  });

  it("hides other users' codes", async () => {
    const { data } = await bob.from("fm_invitation_codes").select("code");
    expect(data).toHaveLength(0);
  });
});

describe("get_feed read model", () => {
  it("returns likes, comment counts and my own interaction state in one call", async () => {
    await bob.from("fm_likes").insert({ user_id: bobId, review_id: aliceReviewId });
    await bob.from("comments").insert({
      review_id: aliceReviewId,
      user_id: bobId,
      content: "好吃！",
    });

    const { data, error } = await bob.rpc("get_feed", { p_limit: 10, p_author: aliceId });

    expect(error).toBeNull();
    const row = data?.find((r) => r.id === aliceReviewId);
    expect(row).toBeDefined();
    expect(row!.like_count).toBe(1);
    expect(row!.comment_count).toBe(1);
    expect(row!.liked_by_me).toBe(true);
    expect(row!.following_author).toBe(false);
    expect(row!.author_username).toBe(`alice${run}`.slice(0, 28));
  });

  it("mines user stats in a single query", async () => {
    const { data, error } = await alice.rpc("get_user_stats", { p_user_id: aliceId });
    expect(error).toBeNull();
    expect(data?.[0]?.total_likes_received).toBe(1);
  });

  it("paginates with a keyset cursor rather than offset", async () => {
    for (let i = 0; i < 3; i++) {
      await alice.from("reviews").insert({ user_id: aliceId, content: `page ${i} ${run}` });
    }

    const firstPage = await alice.rpc("get_feed", { p_limit: 2, p_author: aliceId });
    expect(firstPage.data).toHaveLength(2);

    const last = firstPage.data!.at(-1)!;
    const secondPage = await alice.rpc("get_feed", {
      p_limit: 2,
      p_author: aliceId,
      p_cursor_time: last.created_at,
      p_cursor_id: last.id,
    });

    const firstIds = new Set(firstPage.data!.map((r) => r.id));
    expect(secondPage.data!.every((r) => !firstIds.has(r.id))).toBe(true);
  });

  it("escapes LIKE wildcards in search input", async () => {
    const { data } = await alice.rpc("get_feed", { p_search: "%", p_author: aliceId });
    // A literal "%" matches nothing; before escaping it acted as "match all".
    expect(data ?? []).toHaveLength(0);
  });
});
