# 5 分钟上线与手机 PWA 安装指南

本应用默认**纯本地离线可用**（数据保存在浏览器 IndexedDB），配置以下两步即可随时随地手机 + 电脑双端同步刷题。

## 一、免费部署到公网（Vercel 或 Cloudflare Pages 二选一）

1. 在本地初始化 Git 并推送到你的私有 GitHub 仓库：
   ```bash
   cd D:\projects\grammar-trainer
   git init
   git add .
   git commit -m "Initial grammar trainer PWA"
   ```
2. **Vercel 方式（最省心）**：
   - 打开 [vercel.com](https://vercel.com) → Add New Project → 导入该仓库；
   - Framework 自动识别为 `Vite`，直接点 **Deploy**（约 40 秒拿到专属 HTTPS 域名）。
3. **Cloudflare Pages 方式**：
   - 打开 Cloudflare Dashboard → Workers & Pages → Connect to Git；
   - Build command 填 `npm run build`，Output directory 填 `dist`，点击部署。

## 二、手机安装为独立 App（PWA）

- **iPhone (Safari)**：用 Safari 打开你的专属网址 → 点击底部中间「分享」图标 → 选择「添加到主屏幕」→ 桌面出现独立图标，打开即全屏无地址栏，支持离线刷题。
- **Android (Chrome / Edge)**：打开专属网址 → 右上角菜单 → 选择「安装应用 / 添加到主屏幕」。

## 三、开启电脑 ⇄ 手机免费云同步（Supabase，可选）

1. 注册并打开 [supabase.com](https://supabase.com) 免费项目；
2. 进入左侧 **SQL Editor**，粘贴运行本项目 `supabase/schema.sql`；
3. 进入 **Project Settings → API**，复制 `Project URL` 与 `anon public` key；
4. 在电脑与手机的应用「设置 → 云端双端同步」里填入这两项，并设置相同的**档案名**与**个人口令（建议 12 位以上）**，点击「立即双向同步」即可。
5. （进阶）你也可以把这两项填到 Vercel 环境变量 `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY`，重新部署后每次打开就自动带入，不用重复粘贴。
