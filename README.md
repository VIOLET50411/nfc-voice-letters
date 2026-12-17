# 给你的有声信箱 · NFC 手写语音信

把一枚 **NTAG215 NFC 标签**贴在手写信上，她用手机轻轻一碰：
1. 输入你们的**纪念日小暗号**（防误扫，解锁一次后手机会温柔记住 1 年）
2. 看到专属**暖黄信封 + 火漆印**，轻触火漆印瞬间拆信并**播放你念给她的声音**
3. 系统会在**云端（Cloudflare D1）永久盖上当天的日期邮戳**（按中国标准时间），以后随时再碰或打开网页都能看到她是在哪一天拆开的，还能反复重听，并自动汇总成**我们的有声信箱时光轴**
4. 信纸下方藏着**默认收起的拍立得合影与悄悄话折页**，绝不剧透手写信本身

---

## 一、如何换成你自己的录音、照片和文案

### 1. 替换语音和照片
把你的录音文件（推荐 `.mp3` 或 `.m4a`，手机语音备忘录导出即可）和你们的合影（`.jpg` / `.png`）放到 `public/media/` 文件夹里，例如：
- `public/media/letter-01.mp3`
- `public/media/photo-01.jpg`

> 小建议：录音导出成 `.mp3` 或 `.m4a`（一般 2~5 MB），iPhone Safari 和安卓浏览器加载最快、最省流量。

### 2. 修改信件标题、称呼、悄悄话
打开 [`src/letters.ts`](./src/letters.ts)：
- 把 `audioUrl` 改成 `"/media/letter-01.mp3"`
- 把 `photoUrl` 改成 `"/media/photo-01.jpg"`
- 修改 `title`（标题）、`recipient`（称呼）、`sender`（落款）、`sealText`（火漆印上的 1 个字，如 `念`）、`secretNote`（折叠悄悄话）

### 3. 修改纪念日暗号
- **本地预览**：修改根目录的 `.dev.vars` 里的 `PASSCODE=1211`（改成你们的 4 位纪念日数字；如果暗号不是 4 位，记得同步改 `src/letters.ts` 里的 `passcodeLength`）。
- **上线部署后**：用 Cloudflare Secret 设置（见下方部署步骤），暗号不会暴露在前端代码里。
- 如果不想设暗号，把 `src/letters.ts` 里的 `passcodeRequired` 改成 `false` 即可。

### 4. 以后怎么添加第 2 封、第 3 封新信？
以后再写新的手写信时，只需要 3 步：
1. 把新录音放进 `public/media/`（如 `letter-02.mp3`）
2. 在 `src/letters.ts` 的 `LETTERS` 数组里新增或编辑对应条目（`id: "02"`、`"03"`…）
3. 重新运行 `npm run deploy`，然后把新链接写入新的 NTAG215 标签：
   `https://你的域名/?letter=02&from=nfc`

---

## 二、本地立刻预览

```bash
cd nfc-voice-letters
npm install
npm run db:migrate:local
npm run dev
```

打开浏览器访问 `http://localhost:8787/?letter=01&from=nfc`（本地默认暗号：`1211`）。

---

## 三、免费部署到 Cloudflare（云端永久保存拆信记录）

Cloudflare Workers + D1 的免费额度完全够两个人用一辈子（每天 10 万次请求、500 万次 D1 读取）。

1. **登录 Cloudflare**
   ```bash
   npx wrangler login
   ```
2. **创建云端 D1 数据库**
   ```bash
   npx wrangler d1 create nfc-voice-letters-db
   ```
   把命令行返回的 `database_id` 复制并替换到 `wrangler.jsonc` 中的 `database_id`。
3. **初始化云端数据表**
   ```bash
   npm run db:migrate:remote
   ```
4. **设置你的专属纪念日暗号和会话密钥**
   ```bash
   npx wrangler secret put PASSCODE
   npx wrangler secret put SESSION_SECRET
   ```
   （`PASSCODE` 输入你们的纪念日数字；`SESSION_SECRET` 随便输入一串 32 位以上随机字符即可）
5. **一键上线**
   ```bash
   npm run deploy
   ```

> **国内手机访问小贴士**：
> Cloudflare 默认分配的 `*.workers.dev` 域名在部分国内移动网络下可能访问较慢或被干扰。如果她平时在大陆使用手机直接碰 NFC，强烈建议在 Cloudflare 控制台为这个 Worker 绑定一个你自己的便宜域名（如 `letter.yourdomain.com`，在 Worker -> Settings -> Domains & Routes 添加自定义域即可，免费自动配 HTTPS，国内访问会稳很多）。

---

## 四、把链接写入 NTAG215 NFC 标签

1. 在手机应用商店下载免费 App：**NFC Tools**（iPhone App Store / 安卓各大商店都有）。
2. 打开 NFC Tools → 点 **「写 (Write)」** → **「添加记录 (Add a record)」** → 选择 **「URL / URI」**。
3. 填入你的信件链接（注意保留 `https://`）：
   - 第 1 封信：`https://你的域名/?letter=01&from=nfc`
   - 第 2 封信：`https://你的域名/?letter=02&from=nfc`
   *(也可以用更短的写法：`https://你的域名/l/01?from=nfc`，仅占约 40 字节，NTAG215 有 504 字节空间，绰绰有余！)*
4. 点 **「写 (Write)」**，把 NTAG215 贴纸贴近手机顶部（iPhone 在顶部摄像头附近，安卓多在机身中上部），提示写入成功即可。
5. **写入后实测一次**：退回手机主屏幕（不要开着 App），直接用手机轻碰标签，确认会自动弹出网页通知！
   - 贴在纸质信封/信纸背面或夹层里信号很好，只需避免紧贴金属装饰物即可。
   - **温馨提醒**：如果你自己先用手机测试“点开了火漆印”，会留下你的测试记录；送给她之前可以在本地/云端清空测试记录：
     ```bash
     npx wrangler d1 execute nfc-voice-letters-db --remote --command "DELETE FROM letter_opens; DELETE FROM letter_plays;"
     ```
     这样她第一次轻碰拆信时，就会精准盖上属于她的那一天邮戳！
