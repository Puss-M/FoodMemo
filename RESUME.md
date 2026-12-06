# 简历要点（可直接取用）

> 按 STAR 结构写，每条都能对应到仓库里的具体文件，面试被追问时可直接打开。

## 一句话版本

> 独立重构一个邀请制美食评价 PWA：把 26 个互相冲突的手写 SQL 补丁收敛为 5 个可重放的迁移，
> 建立 RLS 优先的数据访问模型，用真实数据库与浏览器把授权、并发、性能写成可回归的测试。

## 项目描述（简历正文用）

**FoodMemo — 基于熟人信任链的美食评价 PWA** · 独立开发
Next.js 16 · React 19 · TypeScript (strict) · Supabase / PostgreSQL · Tailwind CSS 4

- **数据访问重构**：把散落在 26 个 `.sql` 补丁里的 schema（含一个会关闭 RLS 的 `SIMPLE_FIX.sql`）
  收敛为 5 个有序、幂等、可在 CI 从零重放的 migration；补齐了应用写入但 schema 中根本不存在的
  两列（`location_name` / `location_coords`）与缺失的 `reviews` DELETE 策略。
- **性能**：首页从"加载全部评价 + 每张卡片 4 次查询"（`5N+1`，30 条评价即 151 次请求）
  改为单次 SQL 读模型 + keyset 分页，单屏固定 3 次查询；侧边栏的全表扫描改为数据库聚合。
- **授权与并发**：以 `UPDATE ... WHERE is_used = false RETURNING` 实现邀请码原子消费，
  修复了"SELECT → 检查 → 建号 → 更新"的竞态（并发请求可复用同一码），并移除硬编码后门。
- **质量体系**：tsc strict 零错误、0 个 `any`、ESLint strict 零错误；
  48 个单元测试（98% 行覆盖）+ 13 个真实数据库集成测试（断言越权访问失败）
  - 13 个 Playwright E2E；GitHub Actions 四段流水线（static / database / build / e2e）。
- **可观测性**：`instrumentation.ts` 启动自检 + 结构化 JSON 日志（自动脱敏）+ Web Vitals 上报。

## 面试可展开的 5 个技术点

### 1. 为什么 RLS 是"可验证的不变量"而不是配置

anon key 必然存在于浏览器，所以授权只能在数据库层。我把 10 张表全部 `ENABLE + FORCE
ROW LEVEL SECURITY`，并且用 `tests/db/rls.test.ts` 断言"Bob 读不到 Alice 的收藏"、
"Bob 不能以 Alice 身份发评价"、"Bob 删不掉 Alice 的评价"。

同时把 `profiles` 的 UPDATE 收紧到列级授权（只允许 `username/avatar_url/bio`），
所以即使行归属正确，用户也不能改写 `invited_by`。

> 追问点：为什么不用 service role 一把梭？因为它绕过 RLS，等于把授权逻辑搬到应用层，
> 而应用层最容易漏。本仓库只有两处用 service role：认领邀请码、创建 auth 用户。

### 2. 邀请码为什么会重复使用

原实现是 check-then-act：`SELECT` 查码 → `if (is_used)` → 调 Auth API 建号 →
`UPDATE` 标记已用。这个序列跨越了一次 HTTP 调用，根本无法放在一个事务里。

改成在数据库里一条语句完成认领（`UPDATE ... WHERE is_used = false RETURNING`），
行锁天然串行化并发调用；建号失败时再显式回滚（`release_invitation_code`），
避免一次网络抖动就把邀请码烧掉。

测试直接起 5 个并发请求抢一个码，断言返回行数之和恰好为 1。

### 3. N+1 是怎么定位和消除的

原代码每张卡片的 `useEffect` 里发 4 个查询：我是否点赞、我是否收藏、我是否关注、
总赞数，再加一个是评论数。30 条评价 = 151 次请求。

消除方式不是加缓存（缓存改变不了 N+1，每张卡片仍需自己的查询），而是把
"这张卡片在当前用户视角下的全部状态"做成一个 SQL 读模型
（`get_feed`，`SECURITY INVOKER` 保证 RLS 仍生效），一次返回。
分页用 `(created_at, id)` 做 keyset，而不是 `OFFSET`——后者在并发插入时会漂移。

### 4. 为什么坚持 webpack 而不是默认的 Turbopack

`@ducanh2912/next-pwa` 是 webpack 插件，靠 `webpack(config)` 钩子生成 service worker。
Next 16 默认走 Turbopack，这个钩子不会执行——构建成功，但 PWA 悄无声息地失效了。

这类"构建通过但功能消失"的问题最难发现，所以我把它写成了 ADR，并让 Dependabot
不自动升级这个包的大版本。

### 5. Server Action 的三条铁律

1. 用 `getUser()` 而不是 `getSession()`——后者只解码 cookie，验不了签名。
2. 用 Zod 校验后再落库，schema 与前端表单共用一份，两边不可能不一致。
3. 返回 `ActionResult` 判别联合而不是抛异常，忘记处理失败分支会是编译错误。

> 追问点：proxy.ts 不是已经拦了吗？是，但 matcher 改一行就可能漏掉某条路径，
> 而且 Server Action 是页面的 POST，不能假设它一定被覆盖。

## 需要坦白说明的取舍

面试官更看重你知道界限在哪，而不是声称什么都做了：

- 图片没做服务端变换：Supabase 图片变换是 Pro 套餐功能，免费额度下用 Next 的优化器。
- 没做离线写入队列：Background Sync 只有 Chromium 支持且未进 Baseline，做成 demo 意义不大。
- AI 聚类做了登录校验和输入裁剪，但没有按用户维度的令牌桶限流。
- 全站中文硬编码，没做 i18n；标签值同时是数据键，国际化需要先拆 ID 与展示名。
