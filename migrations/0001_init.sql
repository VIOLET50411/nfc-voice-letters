-- 拆信访问记录表：每次通过 NFC 扫描或再次打开都会留存一条时间足迹
CREATE TABLE IF NOT EXISTS letter_opens (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  letter_id TEXT NOT NULL,
  opened_at TEXT NOT NULL,          -- ISO UTC 时间戳
  opened_date TEXT NOT NULL,        -- 中国时区日期 YYYY-MM-DD（如 2026-12-18）
  opened_time TEXT NOT NULL,        -- 中国时区时刻 HH:MM（如 20:15）
  source TEXT NOT NULL DEFAULT 'nfc', -- 'nfc' | 'mailbox' | 'direct'
  device_label TEXT NOT NULL DEFAULT ''
);

CREATE INDEX IF NOT EXISTS idx_letter_opens_letter_id ON letter_opens(letter_id, id);

-- 语音播放记录表：记录收听次数与最后一次收听时间
CREATE TABLE IF NOT EXISTS letter_plays (
  letter_id TEXT PRIMARY KEY,
  play_count INTEGER NOT NULL DEFAULT 0,
  last_played_at TEXT,
  last_played_date TEXT,
  last_played_time TEXT
);
