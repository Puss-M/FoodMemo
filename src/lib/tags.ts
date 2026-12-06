/**
 * The single tag taxonomy.
 *
 * Previously the cuisine list existed three times (Publisher, SearchBar,
 * ReviewCard) and had already drifted: ReviewCard classified a tag as "cuisine"
 * using a list that included entries SearchBar could not produce. Anything that
 * needs to know about tags imports from here.
 */

export const CUISINES = [
  "调酒",
  "川菜",
  "火锅",
  "粤菜",
  "湘菜",
  "东北菜",
  "江浙菜",
  "新疆菜",
  "烧烤",
  "日韩",
  "西餐",
  "东南亚",
  "甜点",
  "面食",
  "小吃",
  "素食",
  "咖啡",
  "奶茶",
  "轻食",
  "食堂",
] as const;

export const SCENARIOS = ["👤 一人食", "👩‍❤️‍👨 约会", "👯 朋友聚餐", "🍻 部门团建", "💼 商务"] as const;

export const PRESET_TAGS = ["👍 推荐", "💣 避雷", "🏫 食堂"] as const;

export type Cuisine = (typeof CUISINES)[number];
export type Scenario = (typeof SCENARIOS)[number];

const cuisineSet = new Set<string>(CUISINES);
const scenarioSet = new Set<string>(SCENARIOS);
const presetSet = new Set<string>(PRESET_TAGS);

export type TagKind = "cuisine" | "scenario" | "preset" | "other";

export function classifyTag(tag: string): TagKind {
  if (cuisineSet.has(tag)) return "cuisine";
  if (scenarioSet.has(tag)) return "scenario";
  if (presetSet.has(tag)) return "preset";
  return "other";
}

/** Tailwind classes per tag kind, kept next to the classifier so they stay in sync. */
export const TAG_STYLES: Record<TagKind, string> = {
  cuisine: "bg-orange-50 text-orange-600 hover:bg-orange-100",
  scenario: "bg-blue-50 text-blue-600 hover:bg-blue-100",
  preset: "bg-emerald-50 text-emerald-600 hover:bg-emerald-100",
  other: "bg-zinc-100 text-zinc-600 hover:bg-zinc-200",
};

/** Max tags the composer allows; mirrors reviews_tag_count in the schema. */
export const MAX_TAGS = 8;
