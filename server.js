
const express = require("express");
const path = require("path");
const { MongoClient, ObjectId, Binary } = require("mongodb");
const crypto = require("crypto");
const { OAuth2Client } = require("google-auth-library");

const app = express();

// إعدادات الموقع — تم إصلاح الخطأ هنا
app.use(express.json({ limit: "15mb" }));


let client;
let dbPromise;

// الاتصال بقاعدة البيانات MongoDB
async function db() {
  if (!process.env.MONGODB_URI) {
    throw new Error("MONGODB_URI is not configured");
  }

  if (!dbPromise) {
    client = new MongoClient(process.env.MONGODB_URI);

    dbPromise = client.connect()
      .then(() => client.db("darsi"))
      .catch(error => {
        dbPromise = null;
        client = null;
        throw error;
      });
  }

  return dbPromise;
}


// تسجيل الدخول الموحد باستخدام Google
const googleOAuth = new OAuth2Client();
function parseCookies(req) {
  const out = {};
  String(req.headers.cookie || "").split(";").forEach(part => {
    const i = part.indexOf("=");
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  });
  return out;
}
function makeGoogleSession(payload) {
  const data = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = crypto.createHmac("sha256", process.env.GOOGLE_SESSION_SECRET).update(data).digest("base64url");
  return data + "." + sig;
}
function readGoogleSession(req) {
  try {
    const token = parseCookies(req).darsi_google_session || "";
    const [data, sig] = token.split(".");
    if (!data || !sig || !process.env.GOOGLE_SESSION_SECRET) return null;
    const expected = crypto.createHmac("sha256", process.env.GOOGLE_SESSION_SECRET).update(data).digest();
    const actual = Buffer.from(sig, "base64url");
    if (actual.length !== expected.length || !crypto.timingSafeEqual(actual, expected)) return null;
    const payload = JSON.parse(Buffer.from(data, "base64url").toString("utf8"));
    if (!payload.exp || payload.exp < Date.now()) return null;
    // إصدار الجلسة العام: رفعه يبطل كل جلسات الطلاب القديمة ويجبرهم على تسجيل الدخول مجدداً.
    if (payload.ver !== 2) return null;
    return payload;
  } catch (_) { return null; }
}
app.get("/api/auth/google/config", (req, res) => {
  res.set("Cache-Control", "no-store");
  res.json({ clientId: process.env.GOOGLE_CLIENT_ID || "", configured: !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_SESSION_SECRET) });
});
app.post("/api/auth/google", async (req, res) => {
  try {
    const clientId = process.env.GOOGLE_CLIENT_ID;
    if (!clientId || !process.env.GOOGLE_SESSION_SECRET) return res.status(503).json({ error: "تسجيل Google يحتاج إعداد مفاتيح الربط في إعدادات الاستضافة أولاً." });
    const credential = String((req.body || {}).credential || "");
    if (!credential || credential.length > 10000) return res.status(400).json({ error: "تعذر استلام بيانات حساب Google." });
    const ticket = await googleOAuth.verifyIdToken({ idToken: credential, audience: clientId });
    const g = ticket.getPayload();
    if (!g || !g.sub || !g.email || !g.email_verified) return res.status(401).json({ error: "تعذر التحقق من حساب Google." });
    const now = new Date();
    const account = {
      googleId: String(g.sub), email: String(g.email).toLowerCase(), name: String(g.name || g.given_name || "طالب").slice(0, 120),
      picture: String(g.picture || "").slice(0, 1000), updatedAt: now
    };
    await (await db()).collection("google_accounts").updateOne(
      { googleId: account.googleId },
      { $set: account, $setOnInsert: { createdAt: now } },
      { upsert: true }
    );
    const session = makeGoogleSession({ ver: 2, sub: account.googleId, email: account.email, exp: Date.now() + 30 * 24 * 60 * 60 * 1000 });
    res.setHeader("Set-Cookie", `darsi_google_session=${encodeURIComponent(session)}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${30 * 24 * 60 * 60}`);
    res.set("Cache-Control", "no-store").json({ ok: true, user: { email: account.email, name: account.name, picture: account.picture } });
  } catch (error) {
    console.error("Google sign-in failed:", error.message);
    res.status(401).json({ error: "فشل تسجيل الدخول بحساب Google. حاول مرة أخرى." });
  }
});
app.post("/api/auth/manual-register", async (req, res) => {
  try {
    if (!process.env.GOOGLE_SESSION_SECRET) return res.status(503).json({ error: "يلزم إعداد GOOGLE_SESSION_SECRET في إعدادات الاستضافة لتأمين جلسات الدخول." });
    const body = req.body || {};
    const name = String(body.name || "").trim().replace(/\s+/g, " ").slice(0, 100);
    const department = String(body.department || "").trim().replace(/\s+/g, " ").slice(0, 100);
    const stage = String(body.stage || "").trim().replace(/\s+/g, " ").slice(0, 80);
    if (!name || !department || !stage) return res.status(400).json({ error: "يرجى كتابة الاسم والقسم والمرحلة." });
    const id = crypto.randomUUID();
    const now = new Date();
    const account = { manualId: id, name, department, stage, createdAt: now, updatedAt: now };
    await (await db()).collection("manual_accounts").insertOne(account);
    const session = makeGoogleSession({ ver: 2, sub: id, provider: "manual", exp: Date.now() + 30 * 24 * 60 * 60 * 1000 });
    res.setHeader("Set-Cookie", `darsi_google_session=${encodeURIComponent(session)}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${30 * 24 * 60 * 60}`);
    res.set("Cache-Control", "no-store").json({ ok: true, user: { name, department, stage, provider: "manual" } });
  } catch (error) {
    console.error("Manual registration failed:", error.message);
    res.status(500).json({ error: "تعذر إنشاء الحساب حالياً. حاول مرة أخرى." });
  }
});
app.get("/api/auth/me", async (req, res) => {
  const session = readGoogleSession(req);
  if (!session) return res.status(401).json({ authenticated: false });
  try {
    if (session.provider === "manual") {
      const manual = await (await db()).collection("manual_accounts").findOne({ manualId: session.sub }, { projection: { name: 1, department: 1, stage: 1 } });
      if (!manual) return res.status(401).json({ authenticated: false });
      return res.set("Cache-Control", "no-store").json({ authenticated: true, user: { name: manual.name, profile: { name: manual.name, department: manual.department, stage: manual.stage }, provider: "manual" } });
    }
    const account = await (await db()).collection("google_accounts").findOne({ googleId: session.sub }, { projection: { email: 1, name: 1, picture: 1, studentProfile: 1 } });
    if (!account) return res.status(401).json({ authenticated: false });
    res.set("Cache-Control", "no-store").json({ authenticated: true, user: { email: account.email, name: account.name, picture: account.picture, profile: account.studentProfile || null } });
  } catch (error) { res.status(500).json({ error: "تعذر تحميل الحساب." }); }
});
app.post("/api/auth/profile", async (req, res) => {
  const session = readGoogleSession(req);
  if (!session) return res.status(401).json({ error: "سجّل الدخول بحساب Google أولاً." });
  const body = req.body || {};
  const name = String(body.name || "").trim().replace(/\s+/g, " ").slice(0, 100);
  const stage = String(body.stage || "").trim().replace(/\s+/g, " ").slice(0, 80);
  const department = String(body.department || "").trim().replace(/\s+/g, " ").slice(0, 100);
  if (!name || !stage || !department) return res.status(400).json({ error: "يرجى كتابة الاسم والمرحلة والقسم." });
  try {
    const profile = { name, stage, department, updatedAt: new Date() };
    const result = await (await db()).collection("google_accounts").updateOne({ googleId: session.sub }, { $set: { studentProfile: profile } });
    if (!result.matchedCount) return res.status(401).json({ error: "الحساب غير موجود، سجّل الدخول مجدداً." });
    res.set("Cache-Control", "no-store").json({ ok: true, profile });
  } catch (error) {
    console.error("Student profile save failed:", error.message);
    res.status(500).json({ error: "تعذر حفظ بياناتك حالياً. حاول مرة أخرى." });
  }
});
app.post("/api/auth/logout", (req, res) => {
  res.setHeader("Set-Cookie", "darsi_google_session=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0");
  res.json({ ok: true });
});

// فحص اتصال الموقع وقاعدة البيانات
app.get("/api/health", async (req, res) => {
  try {
    const database = await db();
    await database.command({ ping: 1 });

    res.json({
      ok: true,
      database: "darsi",
      connected: true
    });
  } catch (error) {
    console.error("Health check failed:", error.message);

    res.status(503).json({
      ok: false,
      connected: false
    });
  }
});

// ملفات الواجهة العامة.
const PUBLIC_DIR = path.resolve(__dirname, "public");
const HOME_PAGE = path.join(PUBLIC_DIR, "index.html");

// الصفحة الرئيسية: نرسل صفحة اختيار المختبرين صراحةً حتى لا يعتمد العرض
// على فهرسة المجلد أو إعدادات static الافتراضية.
function sendHomePage(req, res) {
  res.set({
    "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
    "Pragma": "no-cache",
    "Expires": "0",
    "X-Content-Type-Options": "nosniff"
  });
  res.sendFile(HOME_PAGE, { dotfiles: "deny" }, (err) => {
    if (err) {
      console.error("HOME_PAGE_SEND_ERROR:", err.message, "Path:", HOME_PAGE);
      if (!res.headersSent) {
        res.status(500).type("html").send(
          '<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>دَرسي</title><body style="font-family:Arial,sans-serif;padding:28px;line-height:2;background:#f4f7fb;color:#173b61"><h2>تعذر تحميل الصفحة الرئيسية</h2><p>ملف واجهة دَرسي غير موجود في مسار التشغيل الصحيح. يرجى مراجعة ملفات النشر.</p></body></html>'
        );
      }
    }
  });
}
app.get("/", sendHomePage);
app.get("/index.html", sendHomePage);

// تقديم ملفات الواجهة مع تعطيل فهرس المجلد التلقائي.
app.use(express.static(PUBLIC_DIR, { index: false, fallthrough: true }));

// صفحة الطالب الرئيسية مخصصة لمختبر الأحياء فقط.
app.get("/biology-lab.html", (req, res) => {
  res.set("Cache-Control", "no-store");
  res.sendFile(path.join(__dirname, "public", "biology-lab.html"));
});

// رابط بديل للمختبر في حال كان الزر يستخدم مساراً فرعياً.
app.get("/study/biology-lab", (req, res) => {
  res.redirect(302, "/biology-lab.html");
});

app.get("/organic-lab.html", (req, res) => {
  res.set("Cache-Control", "no-store");
  res.sendFile(path.join(__dirname, "public", "organic-lab.html"));
});
app.get("/study/organic-lab", (req, res) => {
  res.redirect(302, "/organic-lab.html");
});


// لوحات الإدارة
app.get("/admin", (req, res) => {
  res.redirect("/study-admin.html");
});
app.get("/site-editor", (req, res) => {
  res.redirect("/site-editor.html");
});

// جلب بيانات الطالب حسب الكود
app.get("/api/student", async (req, res) => {
  try {
    const code = String(req.query.code || "");

    if (!/^\d{4,12}$/.test(code)) {
      return res.sendStatus(404);
    }

    const student = await (await db())
      .collection("students")
      .findOne({ _id: code });

    res.set("Cache-Control", "no-store");

    if (!student) {
      return res.sendStatus(404);
    }

    res.json({
      n: student.n || "",
      g: student.g || "",
      x: student.x || {},
      ab: student.ab || []
    });

  } catch (error) {
    console.error("Student API error:", error.message);

    res.status(500).json({
      error: "حدث خطأ في الخادم"
    });
  }
});

// واجهة الإدارة
app.post("/api/admin", async (req, res) => {
  const body = req.body || {};

  // التحقق من رمز المدير
  if (
    !process.env.ADMIN_CODE ||
    String(body.pass || "") !== process.env.ADMIN_CODE
  ) {
    return res.sendStatus(401);
  }

  try {
    const collection = (await db()).collection("students");

    // التحقق من رمز المدير
    if (body.action === "check") {
      return res.json({ ok: true });
    }

    // إنشاء طالب جديد
    if (body.action === "create") {
      const name = String(body.n || "").trim();

      if (!name || name.length > 150) {
        return res.status(400).json({
          error: "اكتب اسم الطالب بصورة صحيحة"
        });
      }

      let code;
      let created = false;

      for (let attempt = 0; attempt < 10; attempt++) {
        code = String(
          crypto.randomInt(10000000, 100000000)
        );

        try {
          await collection.insertOne({
            _id: code,
            n: name,
            g: "",
            x: {},
            ab: [],
            createdAt: new Date()
          });

          created = true;
          break;

        } catch (error) {
          if (error.code !== 11000) {
            throw error;
          }
        }
      }

      if (!created) {
        throw new Error(
          "Could not generate a unique student code"
        );
      }

      return res.status(201).json({
        ok: true,
        student: {
          c: code,
          n: name
        }
      });
    }

    // عرض الطلاب
    if (body.action === "list") {
      const students = await collection
        .find({}, {
          projection: { n: 1 }
        })
        .sort({ n: 1 })
        .toArray();

      return res.json(
        students.map(student => ({
          c: student._id,
          n: student.n || ""
        }))
      );
    }

    // نشر درجات الطلاب
    if (body.action === "publish") {
      const items = Array.isArray(body.items)
        ? body.items
        : [];

      const operations = items
        .filter(item =>
          item &&
          /^\d{4,12}$/.test(String(item.c)) &&
          Number(item.e) >= 0 &&
          Number(item.e) <= 5 &&
          Array.isArray(item.m) &&
          item.m.every(row =>
            Array.isArray(row) &&
            row.length >= 2 &&
            Number.isFinite(Number(row[1]))
          )
        )
        .map(item => ({
          updateOne: {
            filter: {
              _id: String(item.c)
            },
            update: {
              $set: {
                n: String(item.n || ""),
                g: String(item.g || ""),
                ["x." + Number(item.e)]: item.m.map(
                  ([subject, value]) => [
                    String(subject),
                    Number(value)
                  ]
                )
              },
              $setOnInsert: {
                ab: [],
                createdAt: new Date()
              }
            },
            upsert: true
          }
        }));

      if (operations.length) {
        await collection.bulkWrite(operations);
      }

      return res.json({
        ok: true,
        n: operations.length
      });
    }

    // تسجيل غياب الطالب
    if (body.action === "absence") {
      const code = String(body.c || "");

      if (!/^\d{4,12}$/.test(code)) {
        return res.status(400).json({
          error: "كود غير صحيح"
        });
      }

      await collection.updateOne(
        { _id: code },
        {
          $addToSet: {
            ab: String(body.d || "")
          }
        }
      );

      return res.json({ ok: true });
    }

    // حذف طالب
    if (body.action === "delete") {
      const code = String(body.c || "");

      if (!/^\d{4,12}$/.test(code)) {
        return res.status(400).json({
          error: "كود غير صحيح"
        });
      }

      await collection.deleteOne({
        _id: code
      });

      return res.json({ ok: true });
    }

    return res.sendStatus(400);

  } catch (error) {
    console.error("Admin API error:", error.message);

    return res.status(500).json({
      error: "حدث خطأ أثناء تنفيذ العملية"
    });
  }
});

// إعدادات الموقع التي يتحكم بها محرر الموقع الشامل
const { DEFAULT_SITE_SETTINGS, sanitizeSiteSettings } = require("./site-settings");
app.get("/api/site-settings", async (req, res) => {
  try {
    const saved = await (await db()).collection("site_settings").findOne({ _id: "global" });
    const settings = sanitizeSiteSettings(saved && saved.settings ? saved.settings : DEFAULT_SITE_SETTINGS);
    res.set("Cache-Control", "no-store");
    return res.json(settings);
  } catch (error) {
    console.error("Site settings read error:", error.message);
    return res.status(503).json({ error: "تعذر تحميل إعدادات الموقع" });
  }
});

app.post("/api/site-settings", async (req, res) => {
  const b = req.body || {};
  if (!process.env.ADMIN_CODE || String(b.pass || "") !== process.env.ADMIN_CODE) {
    return res.sendStatus(401);
  }
  try {
    if (b.action === "get") {
      const saved = await (await db()).collection("site_settings").findOne({ _id: "global" });
      return res.json(sanitizeSiteSettings(saved && saved.settings ? saved.settings : DEFAULT_SITE_SETTINGS));
    }
    if (b.action === "save") {
      const settings = sanitizeSiteSettings(b.settings || {});
      await (await db()).collection("site_settings").updateOne(
        { _id: "global" },
        { $set: { settings, updatedAt: new Date() }, $setOnInsert: { createdAt: new Date() } },
        { upsert: true }
      );
      return res.json({ ok: true, settings });
    }
    return res.status(400).json({ error: "طلب غير معروف" });
  } catch (error) {
    console.error("Site settings save error:", error.message);
    return res.status(500).json({ error: "تعذر حفظ إعدادات الموقع" });
  }
});

// إدارة محتوى الأقسام (سيارات، عقارات، وظائف ...) — المسار الذي تطلبه لوحة /admin
const SECTIONS = ["cars", "realestate", "jobs", "shops", "medical", "tourism", "study"];

app.post("/api/content", async (req, res) => {
  const b = req.body || {};

  if (!process.env.ADMIN_CODE || String(b.pass || "") !== process.env.ADMIN_CODE) {
    return res.sendStatus(401);
  }

  const section = String(b.section || "");
  if (!SECTIONS.includes(section)) {
    return res.status(400).json({ error: "قسم غير صحيح" });
  }

  try {
    const col = (await db()).collection("content");

    if (b.action === "list") {
      const list = await col.find({ section }).sort({ updatedAt: -1 }).limit(500).toArray();
      return res.json(list.map(d => ({ ...d, _id: String(d._id) })));
    }

    if (b.action === "save") {
      const i = b.item || {};
      const title = String(i.title || "").trim().slice(0, 180);
      if (!title) return res.status(400).json({ error: "العنوان مطلوب" });

      const imgs = (Array.isArray(i.images) ? i.images : [])
        .map(String).filter(x => ObjectId.isValid(x)).slice(0, 8);
      const image = String(i.image || "").trim();
      const doc = {
        section,
        title,
        price: String(i.price || "").slice(0, 80),
        location: String(i.location || "").slice(0, 120),
        contact: String(i.contact || "").slice(0, 40),
        image: /^https?:\/\//i.test(image) ? image.slice(0, 500) : "",
        status: i.status === "draft" ? "draft" : "published",
        description: String(i.description || "").slice(0, 5000),
        images: imgs,
        updatedAt: new Date()
      };

      if (i._id) {
        if (!ObjectId.isValid(String(i._id))) return res.status(400).json({ error: "معرّف غير صحيح" });
        const oid = new ObjectId(String(i._id));
        const old = await col.findOne({ _id: oid, section });
        await col.updateOne({ _id: oid, section }, { $set: doc });
        // حذف الصور التي أُزيلت من المنشور
        const removed = ((old && old.images) || []).filter(x => !imgs.includes(x) && ObjectId.isValid(x));
        if (removed.length) {
          await (await db()).collection("images").deleteMany({ _id: { $in: removed.map(x => new ObjectId(x)) } });
        }
      } else {
        await col.insertOne({ ...doc, createdAt: new Date() });
      }
      return res.json({ ok: true });
    }

    if (b.action === "delete") {
      if (!ObjectId.isValid(String(b.id || ""))) return res.status(400).json({ error: "معرّف غير صحيح" });
      const oid = new ObjectId(String(b.id));
      const old = await col.findOne({ _id: oid, section });
      await col.deleteOne({ _id: oid, section });
      const gone = ((old && old.images) || []).filter(x => ObjectId.isValid(x));
      if (gone.length) {
        await (await db()).collection("images").deleteMany({ _id: { $in: gone.map(x => new ObjectId(x)) } });
      }
      return res.json({ ok: true });
    }

    return res.sendStatus(400);
  } catch (error) {
    console.error("Content API error:", error.message);
    return res.status(500).json({ error: "حدث خطأ أثناء تنفيذ العملية" });
  }
});

// عرض المنشورات المنشورة للزوار (للقراءة فقط، المسودات لا تظهر)
app.get("/api/posts", async (req, res) => {
  const section = String(req.query.section || "");
  if (!SECTIONS.includes(section)) return res.sendStatus(404);

  try {
    const list = await (await db())
      .collection("content")
      .find({ section, status: "published" })
      .sort({ updatedAt: -1 })
      .limit(200)
      .toArray();

    res.set("Cache-Control", "no-store");
    res.json(list.map(d => ({
      id: String(d._id),
      title: d.title || "",
      price: d.price || "",
      location: d.location || "",
      contact: d.contact || "",
      image: d.image || "",
      images: (d.images || []).map(x => "/api/img/" + x),
      description: d.description || "",
      date: d.updatedAt || d.createdAt || null
    })));
  } catch (error) {
    console.error("Posts API error:", error.message);
    res.status(500).json({ error: "حدث خطأ في الخادم" });
  }
});

// رفع صورة من المعرض (المدير فقط). تصل مضغوطة من الصفحة بصيغة data URL
app.post("/api/upload", async (req, res) => {
  const b = req.body || {};
  if (!process.env.ADMIN_CODE || String(b.pass || "") !== process.env.ADMIN_CODE) {
    return res.sendStatus(401);
  }

  const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(String(b.data || ""));
  if (!m) return res.status(400).json({ error: "صيغة الصورة غير مدعومة" });

  const buf = Buffer.from(m[2], "base64");
  if (buf.length > 1500000) return res.status(413).json({ error: "الصورة كبيرة جداً" });

  try {
    const r = await (await db()).collection("images").insertOne({
      type: m[1],
      data: new Binary(buf),
      createdAt: new Date()
    });
    res.json({ ok: true, id: String(r.insertedId) });
  } catch (error) {
    console.error("Upload error:", error.message);
    res.status(500).json({ error: "تعذر حفظ الصورة" });
  }
});

// عرض الصورة للجميع
app.get("/api/img/:id", async (req, res) => {
  if (!ObjectId.isValid(req.params.id)) return res.sendStatus(404);
  try {
    const d = await (await db()).collection("images").findOne({ _id: new ObjectId(req.params.id) });
    if (!d) return res.sendStatus(404);
    res.set({
      "Content-Type": d.type,
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff"
    });
    res.send(Buffer.from(d.data.buffer));
  } catch (error) {
    res.sendStatus(500);
  }
});


// المنصة الدراسية (الطلاب، الملازم، المحاضرات، الامتحانات)
require("./study-api")(app, db, express);
require("./community-api")(app, db, express);
require("./groups-api")(app, db, express);
require("./private-messages-api")(app, db, express);

// إحصائيات الزوار والمشاهدات
require("./analytics")(app, db);

// تشغيل الخادم
const PORT = process.env.PORT || 3000;

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Server running on port ${PORT}`);
});
 
