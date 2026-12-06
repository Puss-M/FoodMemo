/**
 * Creates deterministic development fixtures: two users, an invite chain, and
 * a handful of reviews with likes/comments.
 *
 * Idempotent — safe to run against a freshly reset database any number of
 * times. Users go through the admin API because auth.users is not seeded by SQL.
 */
import { createClient } from "@supabase/supabase-js";

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "http://127.0.0.1:54321";
// Required, never defaulted: a committed key is a key even when it is a local
// one, and GitHub push protection rejects it. Source it from the local stack:
//   eval "$(supabase status -o env | sed 's/^/export /')"
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!SERVICE) {
  console.error(
    "SUPABASE_SERVICE_ROLE_KEY is not set. Run `supabase start`, export the " +
      "values from `supabase status -o env`, then run this script again.",
  );
  process.exit(1);
}

const admin = createClient(URL, SERVICE, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const USERS = [
  { email: "alice@foodmemo.test", password: "Password123!", username: "爱吃的小明" },
  { email: "bob@foodmemo.test", password: "Password123!", username: "干饭王" },
];

const REVIEWS = [
  {
    author: 0,
    content: "玉林路的这家串串香真的绝了，锅底香而不燥，牛肉串现煮现吃。",
    tags: ["川菜", "👍 推荐", "👯 朋友聚餐"],
  },
  {
    author: 0,
    content: "宽窄巷子旁边的小面，红油抄手必点，面要硬一点更香。",
    tags: ["面食", "小吃", "👍 推荐"],
  },
  {
    author: 1,
    content: "春熙路那家日料性价比一般，刺身新鲜但分量偏少，不建议节假日去。",
    tags: ["日韩", "💣 避雷"],
  },
  {
    author: 1,
    content: "公司楼下的咖啡，美式 15 块，豆子偏酸，适合赶工时续命。",
    tags: ["咖啡", "☕", "👤 一人食"],
  },
  {
    author: 0,
    content: "建设路的火锅排队两小时，但毛肚和鸭肠确实值得，建议提前取号。",
    tags: ["火锅", "👍 推荐", "🍻 部门团建"],
  },
];

async function ensureUser({ email, password, username }) {
  const { data: existing } = await admin.auth.admin.listUsers({ perPage: 1000 });
  const found = existing?.users?.find((u) => u.email === email);
  if (found) return found.id;

  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { username },
  });
  if (error) throw error;
  return data.user.id;
}

async function main() {
  const ids = [];
  for (const user of USERS) ids.push(await ensureUser(user));
  console.log(`users ready: ${ids.length}`);

  // Give alice one unused invitation code.
  const { error: codeError } = await admin
    .from("fm_invitation_codes")
    .insert({ code: "E2ETEST", generated_by: ids[0] })
    .select();
  if (codeError && codeError.code !== "23505") throw codeError;

  const { data: existingReviews } = await admin.from("reviews").select("id").limit(1);
  if (existingReviews && existingReviews.length > 0) {
    console.log("reviews already present, skipping");
  } else {
    const { data: inserted, error } = await admin
      .from("reviews")
      .insert(
        REVIEWS.map((review) => ({
          user_id: ids[review.author],
          content: review.content,
          tags: review.tags,
        })),
      )
      .select("id");
    if (error) throw error;
    console.log(`reviews seeded: ${inserted.length}`);

    // A like and a comment so the read model has something to aggregate.
    await admin.from("fm_likes").insert({ user_id: ids[1], review_id: inserted[0].id });
    await admin.from("comments").insert({
      review_id: inserted[0].id,
      user_id: ids[1],
      content: "同感，这家我也常去！",
    });
  }

  console.log("\nfixtures ready");
  console.log("  alice@foodmemo.test / Password123!");
  console.log("  bob@foodmemo.test   / Password123!");
  console.log("  invite code: E2ETEST");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
