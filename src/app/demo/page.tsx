import type { Metadata } from "next";
import DemoClient from "./demo-client";

export const metadata: Metadata = {
  title: "访客演示 · FoodMemo",
  description: "不用登录也能逛的 FoodMemo 熟人美食圈演示。",
};

export default function DemoPage() {
  return <DemoClient />;
}
