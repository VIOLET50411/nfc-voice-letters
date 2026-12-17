import {
  buildClearSessionCookieHeader,
  buildSessionCookieHeader,
  createSessionToken,
  getSessionCookie,
  verifyPasscodeTimingSafe,
  verifySessionToken,
} from "./auth";
import { getLetterById, LETTERS, MAILBOX_CONFIG } from "./letters";
import {
  formatDisplayDate,
  formatStampDate,
  getChinaNow,
  summarizeDevice,
} from "./time";

interface OpenRow {
  id: number;
  letter_id: string;
  opened_at: string;
  opened_date: string;
  opened_time: string;
  source: string;
  device_label: string;
}

interface PlayRow {
  letter_id: string;
  play_count: number;
  last_played_at: string | null;
  last_played_date: string | null;
  last_played_time: string | null;
}

interface OpenVisitDTO {
  visitNumber: number;
  openedAt: string;
  openedDate: string;
  openedTime: string;
  displayDate: string;
  stampDate: string;
  source: string;
  sourceLabel: string;
  deviceLabel: string;
}

const REVISIT_DEDUP_MS = 10 * 60 * 1000; // 10 分钟内刷新同一封信不重复记脚印

function getPasscode(env: Env): string {
  return env.PASSCODE && env.PASSCODE.trim().length > 0 ? env.PASSCODE : "1211";
}

function getSessionSecret(env: Env): string {
  return env.SESSION_SECRET && env.SESSION_SECRET.trim().length > 0
    ? env.SESSION_SECRET
    : "fallback-dev-secret-please-set-wrangler-secret";
}

function sourceToLabel(source: string, isFirst: boolean): string {
  if (isFirst) {
    return source === "nfc" ? "轻碰信封 · 首次拆启" : "首次拆启这封信";
  }
  switch (source) {
    case "nfc":
      return "再次轻碰信封重温";
    case "mailbox":
      return "从语音信箱回看";
    default:
      return "再次打开重温";
  }
}

function formatVisitRows(rows: OpenRow[]): OpenVisitDTO[] {
  return rows.map((row, idx) => ({
    visitNumber: idx + 1,
    openedAt: row.opened_at,
    openedDate: row.opened_date,
    openedTime: row.opened_time,
    displayDate: formatDisplayDate(row.opened_date),
    stampDate: formatStampDate(row.opened_date),
    source: row.source,
    sourceLabel: sourceToLabel(row.source, idx === 0),
    deviceLabel: row.device_label,
  }));
}

async function isRequestAuthenticated(
  request: Request,
  env: Env
): Promise<boolean> {
  if (!MAILBOX_CONFIG.passcodeRequired) return true;
  const cookie = getSessionCookie(request);
  return verifySessionToken(cookie, getSessionSecret(env));
}

async function getLetterOpens(db: D1Database, letterId: string): Promise<OpenRow[]> {
  const result = await db
    .prepare(
      `SELECT id, letter_id, opened_at, opened_date, opened_time, source, device_label
       FROM letter_opens
       WHERE letter_id = ?
       ORDER BY id ASC`
    )
    .bind(letterId)
    .all<OpenRow>();
  return result.results ?? [];
}

async function getLetterPlay(db: D1Database, letterId: string): Promise<PlayRow | null> {
  const row = await db
    .prepare(
      `SELECT letter_id, play_count, last_played_at, last_played_date, last_played_time
       FROM letter_plays
       WHERE letter_id = ?`
    )
    .bind(letterId)
    .first<PlayRow>();
  return row ?? null;
}

function buildLetterStats(visits: OpenVisitDTO[], play: PlayRow | null) {
  const firstVisit = visits.length > 0 ? visits[0] : null;
  const lastVisit = visits.length > 0 ? visits[visits.length - 1] : null;
  return {
    isOpened: visits.length > 0,
    openCount: visits.length,
    firstOpened: firstVisit
      ? {
          date: firstVisit.openedDate,
          time: firstVisit.openedTime,
          displayDate: firstVisit.displayDate,
          stampDate: firstVisit.stampDate,
          source: firstVisit.source,
        }
      : null,
    lastOpened: lastVisit
      ? {
          date: lastVisit.openedDate,
          time: lastVisit.openedTime,
          displayDate: lastVisit.displayDate,
          stampDate: lastVisit.stampDate,
        }
      : null,
    playCount: play?.play_count ?? 0,
    lastPlayed:
      play && play.last_played_date && play.last_played_time
        ? {
            date: play.last_played_date,
            time: play.last_played_time,
            displayDate: formatDisplayDate(play.last_played_date),
          }
        : null,
  };
}

function jsonResponse(data: unknown, init?: ResponseInit): Response {
  const headers = new Headers(init?.headers);
  headers.set("Content-Type", "application/json; charset=utf-8");
  headers.set("Cache-Control", "no-store");
  return new Response(JSON.stringify(data), { ...init, headers });
}

export default {
  async fetch(
    request: Request,
    env: Env,
    _ctx: ExecutionContext
  ): Promise<Response> {
    const url = new URL(request.url);
    const { pathname } = url;

    try {
      // 保护 /media/* 音频和照片资源：开启暗号锁时需通过验证才允许访问，并直接流式透传支持 Range 拖拽进度
      if (pathname.startsWith("/media/")) {
        const authed = await isRequestAuthenticated(request, env);
        if (!authed) {
          return jsonResponse({ error: "请先输入纪念日暗号解锁" }, { status: 401 });
        }
        return env.ASSETS.fetch(request);
      }

      if (!pathname.startsWith("/api/")) {
        return env.ASSETS.fetch(request);
      }

      // 1. 获取基础配置与当前登录态（公开接口，不泄露具体音频与秘密内容）
      if (pathname === "/api/config" && request.method === "GET") {
        const authed = await isRequestAuthenticated(request, env);
        const requestedId =
          url.searchParams.get("letter") || MAILBOX_CONFIG.defaultLetterId;
        const target = getLetterById(requestedId) ?? LETTERS[0];

        return jsonResponse({
          mailboxTitle: MAILBOX_CONFIG.mailboxTitle,
          mailboxSubtitle: MAILBOX_CONFIG.mailboxSubtitle,
          passcodeRequired: MAILBOX_CONFIG.passcodeRequired,
          passcodeHint: MAILBOX_CONFIG.passcodeHint,
          passcodeLength: MAILBOX_CONFIG.passcodeLength,
          defaultLetterId: MAILBOX_CONFIG.defaultLetterId,
          authenticated: authed,
          previewEnvelope: target
            ? {
                id: target.id,
                numberLabel: target.numberLabel,
                recipient: target.recipient,
                writtenDate: target.writtenDate,
                sealText: target.sealText,
              }
            : null,
        });
      }

      // 2. 验证纪念日暗号并签发长期 Cookie
      if (pathname === "/api/unlock" && request.method === "POST") {
        const body = (await request.json().catch(() => null)) as {
          passcode?: unknown;
        } | null;
        const provided =
          typeof body?.passcode === "string" ? body.passcode : "";

        const ok = await verifyPasscodeTimingSafe(provided, getPasscode(env));
        if (!ok) {
          console.log(
            JSON.stringify({ message: "unlock_failed", path: pathname })
          );
          return jsonResponse(
            { ok: false, error: "暗号不太对哦，再想想我们的专属数字～" },
            { status: 401 }
          );
        }

        const token = await createSessionToken(getSessionSecret(env));
        console.log(
          JSON.stringify({ message: "unlock_succeeded", path: pathname })
        );
        return jsonResponse(
          { ok: true },
          {
            headers: {
              "Set-Cookie": buildSessionCookieHeader(token, url),
            },
          }
        );
      }

      // 3. 手动重新上锁
      if (pathname === "/api/lock" && request.method === "POST") {
        return jsonResponse(
          { ok: true },
          {
            headers: {
              "Set-Cookie": buildClearSessionCookieHeader(url),
            },
          }
        );
      }

      // 以下 API 均需先通过暗号验证
      const authed = await isRequestAuthenticated(request, env);
      if (!authed) {
        return jsonResponse(
          { error: "请先输入纪念日暗号解锁信箱", requiresAuth: true },
          { status: 401 }
        );
      }

      // 4. 获取全部信件的「有声信箱」时光轴总览
      if (pathname === "/api/mailbox" && request.method === "GET") {
        const [opensRes, playsRes] = await Promise.all([
          env.DB.prepare(
            `SELECT id, letter_id, opened_at, opened_date, opened_time, source, device_label
             FROM letter_opens
             ORDER BY id ASC`
          ).all<OpenRow>(),
          env.DB.prepare(
            `SELECT letter_id, play_count, last_played_at, last_played_date, last_played_time
             FROM letter_plays`
          ).all<PlayRow>(),
        ]);

        const opensByLetter = new Map<string, OpenRow[]>();
        for (const row of opensRes.results ?? []) {
          const list = opensByLetter.get(row.letter_id) ?? [];
          list.push(row);
          opensByLetter.set(row.letter_id, list);
        }

        const playsByLetter = new Map<string, PlayRow>();
        for (const row of playsRes.results ?? []) {
          playsByLetter.set(row.letter_id, row);
        }

        let openedLetters = 0;
        let totalOpens = 0;
        let totalPlays = 0;

        const letters = LETTERS.map((letter) => {
          const visits = formatVisitRows(opensByLetter.get(letter.id) ?? []);
          const play = playsByLetter.get(letter.id) ?? null;
          const stats = buildLetterStats(visits, play);

          if (stats.isOpened) openedLetters += 1;
          totalOpens += stats.openCount;
          totalPlays += stats.playCount;

          const sealedMystery = Boolean(
            letter.hideContentUntilOpened && !stats.isOpened
          );

          return {
            id: letter.id,
            numberLabel: letter.numberLabel,
            title: sealedMystery ? "" : letter.title,
            recipient: letter.recipient,
            sender: letter.sender,
            writtenDate: letter.writtenDate,
            sealText: letter.sealText,
            sealedMystery,
            stats,
          };
        });

        return jsonResponse({
          letters,
          summary: {
            totalLetters: LETTERS.length,
            openedLetters,
            totalOpens,
            totalPlays,
          },
        });
      }

      // 5. 单封信件路由：GET /api/letters/:id, POST /api/letters/:id/open, POST /api/letters/:id/play
      const letterMatch = /^\/api\/letters\/([^/]+)(?:\/(open|play))?$/.exec(
        pathname
      );
      if (letterMatch) {
        const letterId = decodeURIComponent(letterMatch[1]);
        const action = letterMatch[2];
        const letter = getLetterById(letterId);

        if (!letter) {
          return jsonResponse({ error: "没有找到这封信件" }, { status: 404 });
        }

        if (!action && request.method === "GET") {
          const [openRows, playRow] = await Promise.all([
            getLetterOpens(env.DB, letter.id),
            getLetterPlay(env.DB, letter.id),
          ]);
          const visits = formatVisitRows(openRows);
          const stats = buildLetterStats(visits, playRow);

          return jsonResponse({
            letter,
            stats,
            history: visits,
          });
        }

        if (action === "open" && request.method === "POST") {
          const body = (await request.json().catch(() => null)) as {
            source?: unknown;
          } | null;
          const rawSource =
            typeof body?.source === "string" ? body.source : "nfc";
          const source =
            rawSource === "nfc" || rawSource === "mailbox" || rawSource === "direct"
              ? rawSource
              : "nfc";

          const existingRows = await getLetterOpens(env.DB, letter.id);
          const isFirstOpen = existingRows.length === 0;
          const nowDate = new Date();
          const chinaNow = getChinaNow(nowDate);
          const deviceLabel = summarizeDevice(request.headers.get("User-Agent"));

          let recordedNewVisit = false;
          if (isFirstOpen) {
            await env.DB.prepare(
              `INSERT INTO letter_opens (letter_id, opened_at, opened_date, opened_time, source, device_label)
               VALUES (?, ?, ?, ?, ?, ?)`
            )
              .bind(
                letter.id,
                chinaNow.isoUtc,
                chinaNow.date,
                chinaNow.time,
                source,
                deviceLabel
              )
              .run();
            recordedNewVisit = true;
          } else {
            const lastRow = existingRows[existingRows.length - 1];
            const lastMs = Date.parse(lastRow.opened_at);
            const elapsed = Number.isFinite(lastMs)
              ? nowDate.getTime() - lastMs
              : REVISIT_DEDUP_MS + 1;

            if (elapsed >= REVISIT_DEDUP_MS) {
              await env.DB.prepare(
                `INSERT INTO letter_opens (letter_id, opened_at, opened_date, opened_time, source, device_label)
                 VALUES (?, ?, ?, ?, ?, ?)`
              )
                .bind(
                  letter.id,
                  chinaNow.isoUtc,
                  chinaNow.date,
                  chinaNow.time,
                  source,
                  deviceLabel
                )
                .run();
              recordedNewVisit = true;
            }
          }

          const [updatedRows, playRow] = await Promise.all([
            getLetterOpens(env.DB, letter.id),
            getLetterPlay(env.DB, letter.id),
          ]);
          const visits = formatVisitRows(updatedRows);
          const stats = buildLetterStats(visits, playRow);

          console.log(
            JSON.stringify({
              message: "letter_opened",
              letterId: letter.id,
              isFirstOpen,
              recordedNewVisit,
              source,
              chinaDate: chinaNow.date,
            })
          );

          return jsonResponse({
            isFirstOpen,
            recordedNewVisit,
            nowStamp: chinaNow,
            letter,
            stats,
            history: visits,
          });
        }

        if (action === "play" && request.method === "POST") {
          const chinaNow = getChinaNow();
          await env.DB.prepare(
            `INSERT INTO letter_plays (letter_id, play_count, last_played_at, last_played_date, last_played_time)
             VALUES (?, 1, ?, ?, ?)
             ON CONFLICT(letter_id) DO UPDATE SET
               play_count = play_count + 1,
               last_played_at = excluded.last_played_at,
               last_played_date = excluded.last_played_date,
               last_played_time = excluded.last_played_time`
          )
            .bind(letter.id, chinaNow.isoUtc, chinaNow.date, chinaNow.time)
            .run();

          const playRow = await getLetterPlay(env.DB, letter.id);
          return jsonResponse({
            playCount: playRow?.play_count ?? 1,
            lastPlayed: {
              date: chinaNow.date,
              time: chinaNow.time,
              displayDate: chinaNow.displayDate,
            },
          });
        }
      }

      return jsonResponse({ error: "Not found" }, { status: 404 });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error(
        JSON.stringify({
          message: "unhandled_worker_error",
          path: pathname,
          method: request.method,
          error: message,
        })
      );
      return jsonResponse(
        { error: "信箱打了个盹，请稍后再试一下" },
        { status: 500 }
      );
    }
  },
} satisfies ExportedHandler<Env>;
