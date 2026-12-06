"use client";

/**
 * Last-resort boundary: catches errors thrown in the root layout itself, where
 * `error.tsx` cannot help. Must render its own <html>/<body>.
 */
export default function GlobalError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  return (
    <html lang="zh-CN">
      <body
        style={{ fontFamily: "system-ui, sans-serif", padding: "4rem 1.5rem", textAlign: "center" }}
      >
        <h1 style={{ fontSize: "1.25rem", fontWeight: 700 }}>应用加载失败</h1>
        <p style={{ color: "#71717a", marginTop: "0.5rem" }}>
          请刷新页面重试。
          {error.digest ? `（错误编号 ${error.digest}）` : ""}
        </p>
        <button
          onClick={retry}
          style={{
            marginTop: "1.5rem",
            padding: "0.5rem 1rem",
            borderRadius: "0.75rem",
            background: "#f97316",
            color: "white",
            border: "none",
            cursor: "pointer",
          }}
        >
          重新加载
        </button>
      </body>
    </html>
  );
}
