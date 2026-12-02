import 'dotenv/config';
import { execFileSync, spawn } from 'child_process';
import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import JSZip from 'jszip';
import path from 'path';
import os from 'os';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { AI_HANDLERS, DEFAULT_SUBJECTS, type SubjectDef, aiConfig, cleanSubjects } from './src/core/ai-core.ts';
import {
  type SyncNote,
  type Tombstones,
  cleanSyncNotes,
  cleanTombstones,
  mergeSubjects,
  mergeSync,
  pruneTombstones,
  stampChanges,
} from './src/core/sync-core.ts';
import {
  type ReminderSettings,
  cleanReminderSettings,
  planReminders,
  remainingText,
  remindersDue,
} from './src/core/reminder-core.ts';

/**
 * Máy chủ Express cung cấp API gọi Gemini (gợi ý tiêu đề và tóm tắt ghi chú)
 * đồng thời tích hợp Vite dev middleware hoặc phục vụ bản build tĩnh.
 */

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

/** Thư mục dữ liệu; đặt MYNOTES_DATA_DIR để chạy thử với một bản sao dữ liệu khác. */
const DATA_DIR = process.env.MYNOTES_DATA_DIR ? path.resolve(process.env.MYNOTES_DATA_DIR) : path.join(process.cwd(), 'du-lieu');

function createGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({ apiKey });
}

/* ---------------- Môn học / nhóm do người dùng quản lý (du-lieu/mon-hoc.json) ---------------- */
const SUBJECTS_FILE = path.join(DATA_DIR, 'mon-hoc.json');
function readSubjects(): SubjectDef[] {
  try {
    return cleanSubjects(JSON.parse(fs.readFileSync(SUBJECTS_FILE, 'utf8'))) ?? DEFAULT_SUBJECTS;
  } catch {
    return DEFAULT_SUBJECTS;
  }
}

async function startServer() {
  const app = express();

  // Đồng bộ Wi-Fi với điện thoại: chỉ bật khi chạy bằng Mo-MY-NOTES.bat (MYNOTES_LAN_SYNC=1).
  // Khi bật, máy chủ nghe trên mạng Wi-Fi nhưng máy khác chỉ được gọi /api/sync (có mã ghép đôi);
  // mọi trang và API còn lại chỉ mở được từ chính máy tính này.
  const LAN_SYNC = process.env.MYNOTES_LAN_SYNC === '1';
  const isLocal = (req: express.Request) => {
    const ip = req.socket.remoteAddress ?? '';
    return ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1';
  };
  if (LAN_SYNC) {
    app.use((req, res, next) => {
      if (isLocal(req) || req.path === '/api/sync') return next();
      return res.status(403).json({ error: 'Chỉ mở được MY NOTES từ máy tính này.' });
    });
  }
  app.use(express.json({ limit: '4mb' }));

  // Lưu ghi chú vào một file trên máy để mọi trình duyệt mở ứng dụng đều thấy cùng dữ liệu
  const NOTES_FILE = path.join(DATA_DIR, 'ghi-chu.json');

  // Dữ liệu gốc: du-lieu-goc/ là bản chép từ ứng dụng trên máy (để mang dữ liệu lên Google AI Studio).
  // Mỗi bản dữ liệu gốc chỉ được chép sang du-lieu/ một lần, nhận biết bằng SHA-256 ghi trong du-lieu/.goc-da-chep;
  // sau đó người dùng sửa ghi chú bình thường, khởi động lại không bị chép đè.
  try {
    const seedDir = path.join(process.cwd(), 'du-lieu-goc');
    const dataDir = DATA_DIR;
    const names = ['ghi-chu.json', 'su-dung.json', 'mon-hoc.json'].filter((n) => fs.existsSync(path.join(seedDir, n)));
    if (names.length) {
      const hash = crypto.createHash('sha256');
      for (const n of names) hash.update(n).update(fs.readFileSync(path.join(seedDir, n)));
      const digest = hash.digest('hex');
      const marker = path.join(dataDir, '.goc-da-chep');
      const done = fs.existsSync(marker) ? fs.readFileSync(marker, 'utf8').trim() : '';
      if (done !== digest) {
        fs.mkdirSync(dataDir, { recursive: true });
        for (const n of names) {
          JSON.parse(fs.readFileSync(path.join(seedDir, n), 'utf8'));
          fs.copyFileSync(path.join(seedDir, n), path.join(dataDir, n));
        }
        fs.writeFileSync(marker, digest, 'utf8');
        console.log(`Đã chép dữ liệu gốc (${names.join(', ')}) sang du-lieu/`);
      }
    }
  } catch (error) {
    console.error('Không chép được dữ liệu gốc:', error);
  }

  // Nhật ký sử dụng: đếm theo ngày số lần mở ứng dụng, thêm, sửa, xóa ghi chú và gọi AI.
  // Lần chạy kiểm thử tự động gửi kèm header x-test-run nên không bị tính là sử dụng.
  const USAGE_FILE = path.join(DATA_DIR, 'su-dung.json');
  type UsageKind = 'mo' | 'them' | 'sua' | 'xoa' | 'ai';
  const readUsage = (): Record<string, Partial<Record<UsageKind, number>>> => {
    try {
      const parsed = JSON.parse(fs.readFileSync(USAGE_FILE, 'utf8'));
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  };
  const logUsage = (req: express.Request, counts: Partial<Record<UsageKind, number>>) => {
    if (req.headers['x-test-run']) return;
    try {
      const now = new Date();
      const day = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
      const usage = readUsage();
      const row = usage[day] ?? {};
      for (const [kind, n] of Object.entries(counts) as [UsageKind, number][]) {
        if (n > 0) row[kind] = (row[kind] ?? 0) + n;
      }
      usage[day] = row;
      fs.mkdirSync(path.dirname(USAGE_FILE), { recursive: true });
      fs.writeFileSync(USAGE_FILE, JSON.stringify(usage, null, 2), 'utf8');
    } catch (error) {
      console.error('Không ghi được nhật ký sử dụng:', error);
    }
  };

  app.get('/api/usage', (_req, res) => {
    res.json({ days: readUsage() });
  });

  app.use('/api/ai', (req, _res, next) => {
    if (req.method === 'POST') logUsage(req, { ai: 1 });
    next();
  });

  // Dấu xóa: id ghi chú đã xóa -> thời điểm xóa, để điện thoại xóa theo khi đồng bộ
  const DELETED_FILE = path.join(DATA_DIR, 'da-xoa.json');
  const readDeleted = (): Tombstones => {
    try {
      return cleanTombstones(JSON.parse(fs.readFileSync(DELETED_FILE, 'utf8')));
    } catch {
      return {};
    }
  };
  const readNotes = (): SyncNote[] => {
    try {
      const list = JSON.parse(fs.readFileSync(NOTES_FILE, 'utf8'));
      return Array.isArray(list) ? list : [];
    } catch {
      return [];
    }
  };
  const writeJson = (file: string, data: unknown) => {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const tmp = file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
    fs.renameSync(tmp, file);
  };

  // Phiên bản dữ liệu = thời điểm sửa file; dùng để phát hiện hai cửa sổ cùng ghi
  const notesVersion = (): string =>
    fs.existsSync(NOTES_FILE) ? String(Math.round(fs.statSync(NOTES_FILE).mtimeMs)) : '0';

  app.get('/api/notes', (req, res) => {
    logUsage(req, { mo: 1 });
    try {
      if (!fs.existsSync(NOTES_FILE)) return res.json({ notes: null, version: '0' });
      const notes = JSON.parse(fs.readFileSync(NOTES_FILE, 'utf8'));
      return res.json({ notes: Array.isArray(notes) ? notes : null, version: notesVersion() });
    } catch (error) {
      console.error('Không đọc được file ghi chú:', error);
      return res.json({ notes: null });
    }
  });

  app.put('/api/notes', (req, res) => {
    const notes = req.body?.notes;
    if (!Array.isArray(notes)) {
      return res.status(400).json({ error: 'Dữ liệu ghi chú không hợp lệ.' });
    }
    // Cửa sổ gửi lên đang giữ bản cũ hơn file trên máy: không ghi đè, trả về bản mới để nó tải lại
    const baseVersion = typeof req.body?.baseVersion === 'string' ? req.body.baseVersion : null;
    if (baseVersion !== null && fs.existsSync(NOTES_FILE) && baseVersion !== notesVersion()) {
      try {
        return res.status(409).json({
          error: 'Dữ liệu đã thay đổi ở cửa sổ khác.',
          notes: JSON.parse(fs.readFileSync(NOTES_FILE, 'utf8')),
          version: notesVersion(),
        });
      } catch {
        // File hỏng thì cho ghi đè bằng bản đang gửi lên
      }
    }
    try {
      // So với bản đang lưu để đếm số ghi chú thêm, sửa, xóa trong lần ghi này
      try {
        const before: { id: string }[] = fs.existsSync(NOTES_FILE) ? JSON.parse(fs.readFileSync(NOTES_FILE, 'utf8')) : [];
        const oldById = new Map(before.map((n) => [n.id, JSON.stringify(n)]));
        const newIds = new Set((notes as { id: string }[]).map((n) => n.id));
        let them = 0;
        let sua = 0;
        for (const n of notes as { id: string }[]) {
          const old = oldById.get(n.id);
          if (old === undefined) them += 1;
          else if (old !== JSON.stringify(n)) sua += 1;
        }
        const xoa = before.filter((n) => !newIds.has(n.id)).length;
        logUsage(req, { them, sua, xoa });
      } catch {
        // Không so được thì bỏ qua việc đếm, vẫn lưu ghi chú
      }
      // Ghi chú mới hoặc vừa sửa được đóng dấu capNhat; ghi chú bị xóa để lại dấu xóa (dùng khi đồng bộ)
      const stamped = stampChanges(readNotes(), notes as SyncNote[], readDeleted(), Date.now());
      writeJson(NOTES_FILE, stamped.notes);
      writeJson(DELETED_FILE, stamped.deleted);
      return res.json({ ok: true, count: notes.length, version: notesVersion() });
    } catch (error) {
      console.error('Không ghi được file ghi chú:', error);
      return res.status(500).json({ error: 'Không lưu được ghi chú vào máy.' });
    }
  });

  /* ---------------- Nhắc hạn nộp chạy ngầm (thông báo Windows) ---------------- */
  // Cài đặt (nhắc trước 1 tuần, 1 ngày, 1 giờ) và các lời nhắc đã hiện lưu ở du-lieu/nhac-han.json.
  // Máy chủ chạy trong cửa sổ thu nhỏ nên vẫn nhắc khi đã đóng cửa sổ MY NOTES; chỉ có trên Windows.
  const REMINDER_FILE = path.join(DATA_DIR, 'nhac-han.json');
  const TOAST_ON = process.platform === 'win32' && process.env.MYNOTES_NO_TOAST !== '1';
  const TOAST_APP_ID = 'ThcPhm.MyNotes';
  type ReminderFile = ReminderSettings & { sent: Record<string, number> };
  const readReminderFile = (): ReminderFile => {
    try {
      const raw = JSON.parse(fs.readFileSync(REMINDER_FILE, 'utf8'));
      const sent = raw?.sent && typeof raw.sent === 'object' ? raw.sent : {};
      return { ...cleanReminderSettings(raw), sent };
    } catch {
      return { ...cleanReminderSettings(null), sent: {} };
    }
  };

  app.get('/api/reminders', (_req, res) => {
    const { offsets } = readReminderFile();
    res.json({ offsets, background: TOAST_ON ? 'windows' : 'none' });
  });
  app.put('/api/reminders', (req, res) => {
    const next = cleanReminderSettings(req.body);
    const current = readReminderFile();
    writeJson(REMINDER_FILE, { offsets: next.offsets, sent: current.sent });
    res.json({ offsets: next.offsets, background: TOAST_ON ? 'windows' : 'none' });
  });

  // Bấm thông báo thì mở MY NOTES như icon trên máy (cửa sổ ứng dụng riêng), không mở tab trong trình duyệt mặc định.
  // Liên kết mynotes: được đăng ký trỏ tới Mo-MY-NOTES.bat; không đăng ký được thì mở địa chỉ web như cũ.
  let openLink = `http://localhost:${PORT}/`;
  const xmlEscape = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
  const showToast = (title: string, body: string) => {
    const xml =
      `<toast activationType="protocol" launch="${openLink}" scenario="reminder">` +
      `<visual><binding template="ToastGeneric"><text>${xmlEscape(title)}</text><text>${xmlEscape(body)}</text></binding></visual>` +
      `<actions><action content="Mở MY NOTES" activationType="protocol" arguments="${openLink}"/>` +
      `<action content="Đóng" activationType="system" arguments="dismiss"/></actions>` +
      `<audio src="ms-winsoundevent:Notification.Reminder"/></toast>`;
    const script = [
      '[Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime] | Out-Null',
      '[Windows.Data.Xml.Dom.XmlDocument, Windows.Data.Xml.Dom, ContentType = WindowsRuntime] | Out-Null',
      '$x = New-Object Windows.Data.Xml.Dom.XmlDocument',
      `$x.LoadXml('${xml.replace(/'/g, "''")}')`,
      `[Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier('${TOAST_APP_ID}').Show([Windows.UI.Notifications.ToastNotification]::new($x))`,
    ].join('\n');
    const child = spawn(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')],
      { windowsHide: true, stdio: 'ignore' }
    );
    child.on('error', (error) => console.error('Không hiện được thông báo nhắc hạn:', error.message));
  };

  const checkReminders = () => {
    try {
      const state = readReminderFile();
      const now = Date.now();
      const { show, markSent } = remindersDue(planReminders(readNotes(), state), now, state.sent);
      if (markSent.length === 0) return;
      // Máy tắt lâu mở lại có nhiều hạn cùng lúc: hiện tối đa 3 thông báo, phần còn lại gộp làm một
      show.slice(0, 3).forEach((r) => showToast(r.title, remainingText(r.due, now)));
      if (show.length > 3) showToast(`Còn ${show.length - 3} hạn nộp khác sắp tới`, 'Mở MY NOTES, trang Lịch và kế hoạch để xem.');
      const sent: Record<string, number> = {};
      // Giữ dấu đã hiện 30 ngày, đủ để không báo lại một hạn đã qua
      for (const [k, t] of Object.entries(state.sent)) if (now - t < 30 * 86400000) sent[k] = t;
      for (const k of markSent) sent[k] = now;
      writeJson(REMINDER_FILE, { offsets: state.offsets, sent });
    } catch (error) {
      console.error('Lỗi kiểm tra nhắc hạn:', error);
    }
  };

  if (TOAST_ON) {
    // Đăng ký tên và biểu tượng "MY NOTES" cho thông báo Windows (chỉ trong tài khoản người dùng hiện tại)
    const key = `HKCU\\Software\\Classes\\AppUserModelId\\${TOAST_APP_ID}`;
    const icon = path.join(process.cwd(), 'public', 'pwa-192x192.png');
    try {
      execFileSync('reg', ['add', key, '/v', 'DisplayName', '/t', 'REG_SZ', '/d', 'MY NOTES', '/f'], { stdio: 'ignore', windowsHide: true });
      if (fs.existsSync(icon)) {
        execFileSync('reg', ['add', key, '/v', 'IconUri', '/t', 'REG_SZ', '/d', icon, '/f'], { stdio: 'ignore', windowsHide: true });
      }
    } catch {
      // Không đăng ký được thì thông báo vẫn hiện, chỉ thiếu tên và biểu tượng
    }
    const launcher = path.join(process.cwd(), 'Mo-MY-NOTES.bat');
    if (fs.existsSync(launcher)) {
      const proto = 'HKCU\\Software\\Classes\\mynotes';
      try {
        execFileSync('reg', ['add', proto, '/ve', '/t', 'REG_SZ', '/d', 'URL:MY NOTES', '/f'], { stdio: 'ignore', windowsHide: true });
        execFileSync('reg', ['add', proto, '/v', 'URL Protocol', '/t', 'REG_SZ', '/d', '', '/f'], { stdio: 'ignore', windowsHide: true });
        execFileSync('reg', ['add', `${proto}\\shell\\open\\command`, '/ve', '/t', 'REG_SZ', '/d', `"${launcher}"`, '/f'], { stdio: 'ignore', windowsHide: true });
        openLink = 'mynotes:open';
      } catch {
        // Giữ liên kết web
      }
    }
    setTimeout(checkReminders, 10000);
    setInterval(checkReminders, 60000);
  }

  /* ---------------- Đồng bộ Wi-Fi với điện thoại ---------------- */
  // Mã ghép đôi lưu ở du-lieu/.ma-dong-bo; điện thoại gửi kèm trong header x-sync-token.
  const TOKEN_FILE = path.join(DATA_DIR, '.ma-dong-bo');
  const newPairCode = () => {
    const letters = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
    const pick = () => Array.from(crypto.randomBytes(4), (b) => letters[b % letters.length]).join('');
    return `${pick()}-${pick()}`;
  };
  const readPairCode = (): string => {
    try {
      const code = fs.readFileSync(TOKEN_FILE, 'utf8').trim();
      if (/^[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(code)) return code;
    } catch {
      // chưa có mã: tạo mới bên dưới
    }
    const code = newPairCode();
    fs.mkdirSync(path.dirname(TOKEN_FILE), { recursive: true });
    fs.writeFileSync(TOKEN_FILE, code, 'utf8');
    return code;
  };
  const sameCode = (a: string, b: string) => {
    const x = Buffer.from(a.toUpperCase());
    const y = Buffer.from(b);
    return x.length === y.length && crypto.timingSafeEqual(x, y);
  };
  // Nhập sai mã quá 10 lần trong 10 phút thì tạm khóa đồng bộ 10 phút
  let wrongTries: number[] = [];
  // Địa chỉ trong mạng: Wi-Fi trước, rồi Ethernet; bỏ card mạng ảo (VirtualBox, WSL, Hyper-V, VMware)
  // vì điện thoại không tới được các địa chỉ đó
  const lanAddresses = () => {
    const rows = Object.entries(os.networkInterfaces()).flatMap(([name, list]) =>
      (list ?? [])
        .filter((a) => a.family === 'IPv4' && !a.internal)
        .map((a) => ({ name, address: a.address, mac: a.mac.toLowerCase() })),
    );
    // nhận card ảo theo tên, hoặc theo đầu địa chỉ MAC của VirtualBox, VMware, Hyper-V
    const virtualMac = /^(0a:00:27|08:00:27|00:50:56|00:0c:29|00:05:69|00:15:5d)/;
    const real = rows.filter((r) => !/virtual|vethernet|vmware|hyper-v|wsl|loopback|bluetooth/i.test(r.name) && !virtualMac.test(r.mac));
    const rank = (n: string) => (/wi-?fi|wlan|wireless/i.test(n) ? 0 : /ethernet/i.test(n) ? 1 : 2);
    return (real.length ? real : rows)
      .sort((a, b) => rank(a.name) - rank(b.name))
      .map((r) => `http://${r.address}:${PORT}`);
  };

  // Thông tin để ghép đôi điện thoại: chỉ trả cho chính máy tính này
  app.get('/api/sync/pairing', (req, res) => {
    if (!LAN_SYNC || !isLocal(req)) return res.status(404).json({ error: 'Đồng bộ Wi-Fi chưa bật.' });
    return res.json({ code: readPairCode(), addresses: lanAddresses() });
  });
  app.post('/api/sync/pairing', (req, res) => {
    if (!LAN_SYNC || !isLocal(req)) return res.status(404).json({ error: 'Đồng bộ Wi-Fi chưa bật.' });
    const code = newPairCode();
    fs.writeFileSync(TOKEN_FILE, code, 'utf8');
    return res.json({ code, addresses: lanAddresses() });
  });

  // Ứng dụng điện thoại (Capacitor) gọi từ nguồn http://localhost hoặc capacitor://localhost; mã ghép đôi mới là lớp chặn chính
  app.use('/api/sync', (req, res, next) => {
    const origin = String(req.headers.origin ?? '');
    if (/^(https?|capacitor):\/\/localhost(:\d+)?$/.test(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, x-sync-token');
    }
    if (req.method === 'OPTIONS') return res.status(204).end();
    next();
  });
  app.post('/api/sync', (req, res) => {
    if (!LAN_SYNC) return res.status(404).json({ error: 'Đồng bộ Wi-Fi chưa bật trên máy tính.' });
    const now = Date.now();
    wrongTries = wrongTries.filter((t) => now - t < 10 * 60 * 1000);
    if (wrongTries.length >= 10) {
      return res.status(429).json({ error: 'Nhập sai mã nhiều lần. Đợi 10 phút rồi thử lại.' });
    }
    const token = String(req.headers['x-sync-token'] ?? '');
    if (!sameCode(token, readPairCode())) {
      wrongTries.push(now);
      return res.status(401).json({ error: 'Mã ghép đôi không đúng.' });
    }
    const phoneNotes = cleanSyncNotes(req.body?.notes);
    if (!phoneNotes) return res.status(400).json({ error: 'Dữ liệu ghi chú gửi lên không hợp lệ.' });
    try {
      const merged = mergeSync(
        { notes: readNotes(), deleted: readDeleted() },
        { notes: phoneNotes, deleted: cleanTombstones(req.body?.deleted) },
        now,
      );
      const phoneSubjects = cleanSubjects(req.body?.subjects);
      const subjects = phoneSubjects ? mergeSubjects(readSubjects(), phoneSubjects) : readSubjects();
      writeJson(NOTES_FILE, merged.notes);
      writeJson(DELETED_FILE, pruneTombstones(merged.deleted, now));
      writeJson(SUBJECTS_FILE, subjects);
      // Số lần dùng trên điện thoại kể từ lần đồng bộ trước được cộng vào nhật ký của máy tính
      const delta = req.body?.usage;
      if (delta && typeof delta === 'object' && !Array.isArray(delta)) {
        const usage = readUsage();
        for (const [day, row] of Object.entries(delta as Record<string, Record<string, unknown>>)) {
          if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !row || typeof row !== 'object') continue;
          const target = usage[day] ?? {};
          for (const kind of ['mo', 'them', 'sua', 'xoa', 'ai'] as UsageKind[]) {
            const n = Number(row[kind]);
            if (Number.isInteger(n) && n > 0 && n < 10000) target[kind] = (target[kind] ?? 0) + n;
          }
          usage[day] = target;
        }
        writeJson(USAGE_FILE, usage);
      }
      return res.json({ notes: merged.notes, deleted: merged.deleted, subjects, usage: readUsage(), at: now });
    } catch (error) {
      console.error('Lỗi đồng bộ:', error);
      return res.status(500).json({ error: 'Máy tính chưa lưu được dữ liệu đồng bộ.' });
    }
  });

  // Danh sách môn học / nhóm của người dùng
  app.get('/api/subjects', (_req, res) => {
    res.json({ subjects: readSubjects() });
  });
  app.put('/api/subjects', (req, res) => {
    const list = cleanSubjects(req.body?.subjects);
    if (!list) {
      return res.status(400).json({ error: 'Danh sách môn học không hợp lệ.' });
    }
    try {
      fs.mkdirSync(path.dirname(SUBJECTS_FILE), { recursive: true });
      fs.writeFileSync(SUBJECTS_FILE, JSON.stringify(list, null, 2), 'utf8');
      return res.json({ ok: true, subjects: list });
    } catch (error) {
      console.error('Lỗi lưu danh sách môn học:', error);
      return res.status(500).json({ error: 'Không lưu được danh sách môn học.' });
    }
  });

  app.get('/api/ai/config', (_req, res) => {
    res.json(aiConfig(readSubjects(), createGeminiClient() !== null));
  });

  // Các chức năng AI: xử lý chung ở src/core/ai-core.ts
  for (const [name, handler] of Object.entries(AI_HANDLERS)) {
    app.post(`/api/ai/${name}`, async (req, res) => {
      const result = await handler(req.body ?? {}, { ai: createGeminiClient(), subjects: readSubjects() });
      res.status(result.status).json(result.json);
    });
  }

  // Endpoint tải toàn bộ mã nguồn dự án dạng tệp ZIP (chỉ đóng gói tệp mã nguồn hợp lệ)


  app.get('/download-app.zip', async (_req, res) => {
    try {
      const projectRoot = path.resolve(__dirname);
      const allowedRootFiles = [
        'package.json',
        'tsconfig.json',
        'vite.config.ts',
        'index.html',
        'server.ts',
        'metadata.json',
        '.env.example',
        '.gitignore',
        'README.md',
        'Mo-MY-NOTES.bat',
        'Tao-Icon-Desktop.vbs',
        'my-notes.ico',
      ];

      const zip = new JSZip();

      const addSafeFile = (relativePath: string) => {
        const resolved = path.resolve(projectRoot, relativePath);
        if (!resolved.startsWith(projectRoot + path.sep)) {
          return;
        }
        if (fs.existsSync(resolved) && fs.statSync(resolved).isFile()) {
          const content = fs.readFileSync(resolved);
          zip.file(relativePath.replace(/\\/g, '/'), content);
        }
      };

      const addSafeDirectory = (relativeDir: string) => {
        const dirPath = path.resolve(projectRoot, relativeDir);
        if (
          !dirPath.startsWith(projectRoot + path.sep) ||
          !fs.existsSync(dirPath)
        ) {
          return;
        }
        const entries = fs.readdirSync(dirPath, { withFileTypes: true });
        for (const entry of entries) {
          if (
            entry.name.startsWith('.env') ||
            entry.name === 'node_modules' ||
            entry.name === 'dist'
          ) {
            continue;
          }
          const entryRelPath = path.join(relativeDir, entry.name);
          if (entry.isDirectory()) {
            addSafeDirectory(entryRelPath);
          } else if (entry.isFile()) {
            addSafeFile(entryRelPath);
          }
        }
      };

      for (const file of allowedRootFiles) {
        addSafeFile(file);
      }
      addSafeDirectory('src');
      const allowedPublicIcons = [
        'public/icon.svg',
        'public/pwa-192x192.png',
        'public/pwa-512x512.png',
        'public/pwa-maskable-512x512.png',
        'public/apple-touch-icon.png',
      ];
      for (const iconFile of allowedPublicIcons) {
        addSafeFile(iconFile);
      }

      const zipBuffer = await zip.generateAsync({
        type: 'nodebuffer',
        compression: 'DEFLATE',
        compressionOptions: { level: 6 },
      });

      res.setHeader('Content-Type', 'application/zip');
      res.setHeader(
        'Content-Disposition',
        'attachment; filename="my-notes-app.zip"'
      );
      res.setHeader('Cache-Control', 'no-store');
      return res.send(zipBuffer);
    } catch (error) {
      console.error('Lỗi tạo tệp ZIP mã nguồn:', error);
      return res
        .status(500)
        .json({ error: 'Không thể tạo tệp tải về, vui lòng thử lại sau.' });
    }
  });

  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://localhost:${PORT}`);
    if (LAN_SYNC) console.log(`Đồng bộ Wi-Fi đang bật. Địa chỉ cho điện thoại: ${lanAddresses().join(', ') || 'chưa có mạng'}`);
  });
}

startServer();
