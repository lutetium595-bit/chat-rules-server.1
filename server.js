const express = require("express");
const cookieParser = require("cookie-parser");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const app = express();
const PORT = Number(process.env.PORT || 3000);
const JWT_SECRET = process.env.JWT_SECRET || crypto.randomBytes(48).toString("hex");
const RESET_SECRET = process.env.ADMIN_RESET_SECRET || "";
const COOKIE_SECURE = String(process.env.COOKIE_SECURE).toLowerCase() === "true";

const DATA_DIR = path.join(__dirname, "data");
const DATA_FILE = path.join(DATA_DIR, "data.json");
fs.mkdirSync(DATA_DIR, { recursive: true });

const defaultData = {
  settings: {
    title: "채팅 규칙",
    subtitle: "즐겁고 편안한 채팅을 위해 아래 규칙을 지켜주세요."
  },
  rules: [
    { title: "서로 존중하기", text: "서로를 배려하고 존중하는 채팅을 해주세요." },
    { title: "과도한 도배 금지", text: "같은 내용의 반복, 과도한 이모티콘 및 도배는 자제해주세요." },
    { title: "분쟁·싸움 금지", text: "시청자 간의 싸움이나 분쟁을 유도하는 행동은 금지합니다." },
    { title: "개인정보 보호", text: "본인과 다른 사람의 개인정보를 공개하거나 요구하지 마세요." },
    { title: "방송과 관련 없는 홍보 금지", text: "허락 없는 광고, 홍보, 타 방송 홍보는 하지 말아주세요." },
    { title: "스트리머의 판단 존중", text: "규칙에 명시되지 않은 상황은 방송 진행을 위해 관리자의 판단에 따라 조치될 수 있습니다." }
  ],
  admin: null
};

function loadData() {
  if (!fs.existsSync(DATA_FILE)) {
    fs.writeFileSync(DATA_FILE, JSON.stringify(defaultData, null, 2), "utf8");
    return structuredClone(defaultData);
  }
  try {
    return JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));
  } catch {
    console.error("data.json을 읽을 수 없어 기본값을 사용합니다.");
    return structuredClone(defaultData);
  }
}
let db = loadData();

function saveData() {
  const temp = DATA_FILE + ".tmp";
  fs.writeFileSync(temp, JSON.stringify(db, null, 2), "utf8");
  fs.renameSync(temp, DATA_FILE);
}

function ensureAdmin() {
  if (!db.admin) {
    const username = process.env.ADMIN_USERNAME || "admin";
    const password = process.env.ADMIN_PASSWORD;
    if (!password) {
      console.error("ADMIN_PASSWORD가 없습니다. .env 또는 배포 환경변수에 최초 관리자 비밀번호를 설정하세요.");
      process.exit(1);
    }
    if (password.length < 10) {
      console.error("ADMIN_PASSWORD는 최소 10자 이상을 권장합니다.");
      process.exit(1);
    }
    db.admin = {
      username,
      passwordHash: bcrypt.hashSync(password, 12)
    };
    saveData();
    console.log(`최초 관리자 계정 생성: ${username}`);
  }
}
ensureAdmin();

app.disable("x-powered-by");
app.use(express.json({ limit: "100kb" }));
app.use(cookieParser());
app.use(express.static(path.join(__dirname, "public")));

function signToken(username) {
  return jwt.sign(
    { sub: username, role: "admin" },
    JWT_SECRET,
    { expiresIn: "2h", issuer: "chat-rules-server" }
  );
}

function auth(req, res, next) {
  const token = req.cookies.admin_token;
  if (!token) return res.status(401).json({ error: "로그인이 필요합니다." });
  try {
    const payload = jwt.verify(token, JWT_SECRET, { issuer: "chat-rules-server" });
    if (payload.role !== "admin" || payload.sub !== db.admin.username) throw new Error("invalid role");
    req.admin = payload;
    next();
  } catch {
    res.clearCookie("admin_token");
    return res.status(401).json({ error: "로그인이 만료되었습니다." });
  }
}

function cleanRule(rule) {
  if (!rule || typeof rule !== "object") return null;
  const title = String(rule.title || "").trim().slice(0, 100);
  const text = String(rule.text || "").trim().slice(0, 1000);
  if (!title) return null;
  return { title, text };
}

app.get("/api/rules", (req, res) => {
  res.json({
    settings: db.settings,
    rules: db.rules
  });
});

app.post("/api/login", async (req, res) => {
  const username = String(req.body.username || "").trim();
  const password = String(req.body.password || "");
  if (!username || !password) return res.status(400).json({ error: "아이디와 비밀번호를 입력하세요." });

  const okUser = username === db.admin.username;
  const okPassword = okUser && await bcrypt.compare(password, db.admin.passwordHash);

  if (!okPassword) {
    return res.status(401).json({ error: "아이디 또는 비밀번호가 올바르지 않습니다." });
  }

  const token = signToken(username);
  res.cookie("admin_token", token, {
    httpOnly: true,
    secure: COOKIE_SECURE,
    sameSite: "strict",
    maxAge: 2 * 60 * 60 * 1000,
    path: "/"
  });
  res.json({ ok: true });
});

app.post("/api/logout", (req, res) => {
  res.clearCookie("admin_token", { httpOnly: true, secure: COOKIE_SECURE, sameSite: "strict", path: "/" });
  res.json({ ok: true });
});

app.get("/api/me", auth, (req, res) => {
  res.json({ authenticated: true, username: db.admin.username });
});

app.put("/api/rules", auth, (req, res) => {
  const title = String(req.body?.settings?.title || "").trim().slice(0, 100);
  const subtitle = String(req.body?.settings?.subtitle || "").trim().slice(0, 300);
  const incoming = Array.isArray(req.body?.rules) ? req.body.rules : [];

  if (!title) return res.status(400).json({ error: "사이트 제목을 입력하세요." });
  if (incoming.length > 50) return res.status(400).json({ error: "규칙은 최대 50개까지 가능합니다." });

  const rules = incoming.map(cleanRule);
  if (rules.some(r => !r)) return res.status(400).json({ error: "규칙 제목을 확인하세요." });

  db.settings = { title, subtitle };
  db.rules = rules;
  saveData();
  res.json({ ok: true, settings: db.settings, rules: db.rules });
});

app.post("/api/password", auth, async (req, res) => {
  const current = String(req.body.currentPassword || "");
  const next = String(req.body.newPassword || "");

  if (next.length < 10) return res.status(400).json({ error: "새 비밀번호는 10자 이상이어야 합니다." });
  if (next.length > 200) return res.status(400).json({ error: "비밀번호가 너무 깁니다." });

  const ok = await bcrypt.compare(current, db.admin.passwordHash);
  if (!ok) return res.status(401).json({ error: "현재 비밀번호가 올바르지 않습니다." });

  db.admin.passwordHash = await bcrypt.hash(next, 12);
  saveData();

  res.clearCookie("admin_token", { httpOnly: true, secure: COOKIE_SECURE, sameSite: "strict", path: "/" });
  res.json({ ok: true, message: "비밀번호가 변경되었습니다. 다시 로그인하세요." });
});

/*
  비밀번호를 잊은 경우:
  - 운영자는 서버 환경변수 ADMIN_RESET_SECRET를 설정해 두세요.
  - 아래 API는 일반 방문자가 추측하기 어렵도록 별도 리셋 시크릿을 요구합니다.
  - 더 높은 보안이 필요하면 이메일 기반 1회용 reset token 방식으로 교체하세요.
*/
app.post("/api/reset-password", async (req, res) => {
  const resetSecret = String(req.body.resetSecret || "");
  const newPassword = String(req.body.newPassword || "");

  if (!RESET_SECRET || resetSecret.length < 20 || !crypto.timingSafeEqual(
    Buffer.from(resetSecret),
    Buffer.from(RESET_SECRET)
  )) {
    return res.status(403).json({ error: "비밀번호 초기화 권한이 없습니다." });
  }
  if (newPassword.length < 10) return res.status(400).json({ error: "새 비밀번호는 10자 이상이어야 합니다." });

  db.admin.passwordHash = await bcrypt.hash(newPassword, 12);
  saveData();
  res.json({ ok: true, message: "관리자 비밀번호가 초기화되었습니다." });
});

app.get("/{*splat}", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

initDb()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`Chat Rules server: http://localhost:${PORT}`);
    });
  })
  .catch(err => {
    console.error("DB 초기화 실패:", err);
    process.exit(1);
  });
