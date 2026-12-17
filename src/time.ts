/**
 * 将时间统一格式化为中国标准时间（Asia/Shanghai, UTC+8），
 * 确保即使 Cloudflare Worker 运行在 UTC 环境，盖在信纸上的拆信邮戳日期也完全准确。
 */
export interface ChinaTimestamp {
  isoUtc: string;
  date: string;       // YYYY-MM-DD，例如 2026-12-18
  time: string;       // HH:MM，例如 20:15
  displayDate: string; // 2026年12月18日
  stampDate: string;  // 2026.12.18
}

const DATE_PARTS_FORMATTER = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Shanghai",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

export function getChinaNow(now: Date = new Date()): ChinaTimestamp {
  const parts = DATE_PARTS_FORMATTER.formatToParts(now);
  const map: Record<string, string> = {};
  for (const part of parts) {
    map[part.type] = part.value;
  }

  const year = map.year ?? "2026";
  const month = map.month ?? "01";
  const day = map.day ?? "01";
  const hour = map.hour === "24" ? "00" : (map.hour ?? "00");
  const minute = map.minute ?? "00";

  return {
    isoUtc: now.toISOString(),
    date: `${year}-${month}-${day}`,
    time: `${hour}:${minute}`,
    displayDate: `${year}年${Number(month)}月${Number(day)}日`,
    stampDate: `${year}.${month}.${day}`,
  };
}

export function formatDisplayDate(dateStr: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!match) return dateStr;
  return `${match[1]}年${Number(match[2])}月${Number(match[3])}日`;
}

export function formatStampDate(dateStr: string): string {
  return dateStr.replace(/-/g, ".");
}

export function summarizeDevice(userAgent: string | null): string {
  if (!userAgent) return "手机浏览器";
  const ua = userAgent.toLowerCase();
  if (ua.includes("iphone")) return "iPhone";
  if (ua.includes("ipad")) return "iPad";
  if (ua.includes("micromessenger")) return "微信内置浏览器";
  if (ua.includes("huawei") || ua.includes("harmony")) return "华为手机";
  if (ua.includes("xiaomi") || ua.includes("redmi") || ua.includes("miui")) return "小米手机";
  if (ua.includes("oppo") || ua.includes("oneplus")) return "OPPO/一加手机";
  if (ua.includes("vivo")) return "vivo手机";
  if (ua.includes("android")) return "Android 手机";
  if (ua.includes("macintosh")) return "Mac";
  if (ua.includes("windows")) return "Windows";
  return "浏览器";
}
