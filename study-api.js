// واجهة المنصة الدراسية: الطلاب والنتائج والملازم والمحاضرات وأسئلة الامتحانات والإعلانات
const { ObjectId, Binary, GridFSBucket } = require("mongodb");
const crypto = require("crypto");
const PHYSICS_PAPER_BANK = require("./public/physics-paper-exams.json");
const CHEMISTRY_SIXTH_BANK = require("./public/chemistry-sixth-scientific.json");

module.exports = function (app, db, express) {
  app.set("trust proxy", 1);

  const col = async (name) => (await db()).collection(name);
  const S = (v, n) => String(v == null ? "" : v).trim().slice(0, n);
  const oid = (v) => (ObjectId.isValid(String(v)) ? new ObjectId(String(v)) : null);
  const bad = (msg, status = 400) => Object.assign(new Error(msg), { status });
  const need = (cond, msg) => { if (!cond) throw bad(msg); };
  const isDate = (d) => /^\d{4}-\d{2}-\d{2}$/.test(String(d));

  const DEFAULTS = {
    grades: {
      "السادس الابتدائي": ["القرآن الكريم", "اللغة العربية", "الرياضيات", "العلوم", "الاجتماعيات", "اللغة الإنكليزية", "التربية الإسلامية"],
      "الثالث المتوسط": ["اللغة العربية", "اللغة الإنكليزية", "التربية الإسلامية", "الرياضيات", "الفيزياء", "الكيمياء", "الأحياء", "التاريخ", "الجغرافية"],
      "السادس الإعدادي (علمي)": ["اللغة العربية", "اللغة الإنكليزية", "التربية الإسلامية", "الرياضيات", "الفيزياء", "الكيمياء", "الأحياء"],
      "السادس الإعدادي (أدبي)": ["اللغة العربية", "اللغة الإنكليزية", "التربية الإسلامية", "التاريخ", "الجغرافية", "الاقتصاد", "الفلسفة"]
    },
    examNames: ["امتحان الشهر الأول", "امتحان الشهر الثاني", "امتحان الشهر الثالث", "امتحان نصف السنة", "الشهر الأول بعد نصف السنة", "الشهر الثاني بعد نصف السنة"],
    exams: [
      { n: "امتحان الشهر الأول", d: "2026-11-15" },
      { n: "امتحان الشهر الثاني", d: "2026-12-13" },
      { n: "امتحان الشهر الثالث", d: "2027-01-10" },
      { n: "امتحان نصف السنة", d: "2027-01-24" }
    ]
  };

  async function settings() {
    const d = (await (await col("st_settings")).findOne({ _id: "main" })) || {};
    return {
      grades: d.grades || DEFAULTS.grades,
      examNames: d.examNames || DEFAULTS.examNames,
      exams: d.exams || DEFAULTS.exams
    };
  }

  // طلبات تبديل الشعب بين الطلاب
  app.get("/api/study/alternatives", async (req, res) => {
    try {
      const rows = await (await col("st_alternative_requests")).find({ status: { $ne: "deleted" } }).sort({ createdAt: -1 }).limit(200).toArray();
      res.set("Cache-Control", "no-store");
      res.json(rows.map(x => ({ id: String(x._id), name: x.name, stage: x.stage, currentSection: x.currentSection, wantedSection: x.wantedSection, reason: x.reason, username: x.username || "", date: new Date(x.createdAt).toLocaleDateString("ar-IQ") })));
    } catch (e) { fail(res, e); }
  });
  app.post("/api/study/alternatives", async (req, res) => {
    try {
      const b = req.body || {};
      const name = S(b.name, 100), stage = S(b.stage, 40), currentSection = S(b.currentSection, 40), wantedSection = S(b.wantedSection, 40), reason = S(b.reason, 700);
      const deviceId = S(b.deviceId, 80);
      need(/^[a-zA-Z0-9_-]{24,80}$/.test(deviceId), "أنشئ يوزرك أولاً حتى تتمكن من نشر الطلب.");
      need(name && stage && currentSection && wantedSection && reason, "أكمل جميع الحقول المطلوبة.");
      need(currentSection !== wantedSection, "يجب اختيار شعبة مختلفة.");
      const profile = await (await col("community_profiles")).findOne({ _id: deviceId });
      need(profile && profile.username, "أنشئ يوزرك أولاً حتى يستطيع الطلاب مراسلتك.");
      need(!tooMany("alt" + deviceId, 5, 3600000), "يمكنك نشر عدد محدود من الطلبات خلال الساعة.");
      const result = await (await col("st_alternative_requests")).insertOne({ name, stage, currentSection, wantedSection, reason, username: profile.username, deviceId, status: "published", createdAt: Date.now() });
      res.json({ ok: true, id: String(result.insertedId) });
    } catch (e) { fail(res, e); }
  });

  // ---- حماية بسيطة من التخمين ----
  const hits = new Map();
  const fails = new Map();
  function tooMany(key, max, ms) {
    const now = Date.now();
    const a = (hits.get(key) || []).filter((t) => now - t < ms);
    a.push(now);
    hits.set(key, a);
    if (hits.size > 5000) hits.clear();
    return a.length > max;
  }
  function adminOK(req, res) {
    const key = String(req.ip || "x");
    const now = Date.now();
    const a = (fails.get(key) || []).filter((t) => now - t < 600000);
    if (a.length >= 15) { res.sendStatus(429); return false; }
    const pass = String(req.get("x-admin") || (req.body && req.body.pass) || "");
    if (process.env.ADMIN_CODE && pass === process.env.ADMIN_CODE) return true;
    a.push(now);
    fails.set(key, a);
    if (fails.size > 5000) fails.clear();
    res.sendStatus(401);
    return false;
  }
  const fail = (res, e) => {
    if (e && e.status) return res.status(e.status).json({ error: e.message });
    console.error("Study API error:", e && e.message);
    res.status(500).json({ error: "حدث خطأ في الخادم" });
  };
  const gradeFilter = (g) => (g ? { $or: [{ grade: g }, { grade: "" }] } : {});

  // تطبيع الأسماء العربية ومقارنة الأخطاء الإملائية البسيطة
  const normArabicName = (value) => S(value, 140)
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
    .replace(/[أإآٱ]/g, "ا").replace(/ى/g, "ي").replace(/[ؤئ]/g, "ء")
    .replace(/ة/g, "ه").replace(/عبدالله/g, "عبد الله")
    .replace(/[^\u0600-\u06FF0-9]+/g, " ").replace(/\s+/g, " ").trim();

  function editDistance(a, b) {
    const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      let diagonal = prev[0]; prev[0] = i;
      for (let j = 1; j <= b.length; j++) {
        const old = prev[j];
        prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, diagonal + (a[i - 1] === b[j - 1] ? 0 : 1));
        diagonal = old;
      }
    }
    return prev[b.length];
  }

  function arabicNameTokens(value) {
    return normArabicName(value).split(" ").filter(Boolean).flatMap(token => {
      if (token.startsWith("عبدال") && token.length > 5) return ["عبد", token.slice(3)];
      return [token];
    });
  }

  function nameMatchScore(query, fullName) {
    const q = arabicNameTokens(query);
    const n = arabicNameTokens(fullName);
    if (q.length < 2 || !n.length || q.length > n.length) return 0;

    // يجب أن تتطابق أجزاء الاسم بالترتيب نفسه. نسمح بخطأ حرف واحد
    // فقط في الكلمات الطويلة، بدلاً من مطابقة كلمات متفرقة من أسماء مختلفة.
    let cursor = 0, sum = 0;
    for (const token of q) {
      let found = -1, foundScore = 0;
      for (let i = cursor; i < n.length; i++) {
        const candidate = n[i];
        if (token === candidate) { found = i; foundScore = 1; break; }
        if (Math.min(token.length, candidate.length) >= 3 && Math.abs(token.length - candidate.length) <= 1 && editDistance(token, candidate) === 1) {
          if (found < 0) { found = i; foundScore = 0.82; }
        }
      }
      if (found < 0) return 0;
      cursor = found + 1;
      sum += foundScore;
    }
    return sum / q.length;
  }

  const htmlText = (value) => String(value || "")
    .replace(/<script\b[\s\S]*?<\/script>/gi, " ").replace(/<style\b[\s\S]*?<\/style>/gi, " ")
    .replace(/<br\s*\/?\s*>/gi, " ").replace(/<[^>]+>/g, " ")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&nbsp;/gi, " ").replace(/&amp;/gi, "&").replace(/&quot;/gi, '"')
    .replace(/&#039;|&apos;/gi, "'").replace(/&lt;/gi, "<").replace(/&gt;/gi, ">")
    .replace(/\s+/g, " ").trim();

  const ADMISSIONS_SOURCES = [
    { url: "https://graduation.uobaghdad.edu.iq/?p=29496", batch: "الوجبة الأولى" },
    { url: "https://graduation.uobaghdad.edu.iq/?p=31267", batch: "الوجبة الثانية" }
  ];
  let admissionsCache = { at: 0, rows: [] };
  async function getEveningAdmissions() {
    if (admissionsCache.rows.length && Date.now() - admissionsCache.at < 15 * 60 * 1000) return admissionsCache.rows;
    if (typeof fetch !== "function") throw bad("خدمة البحث عن نتائج القبول غير متاحة حالياً", 503);
    const allRows = [];
    for (const source of ADMISSIONS_SOURCES) {
      const response = await fetch(source.url, {
        headers: { "user-agent": "Mozilla/5.0 (compatible; DarsiStudentLookup/1.0)", "accept": "text/html" },
        signal: AbortSignal.timeout(15000)
      });
      if (!response.ok) throw bad("تعذر الوصول إلى إحدى صفحات نتائج الجامعة حالياً", 502);
      const html = await response.text();
      const tables = html.match(/<table\b[\s\S]*?<\/table>/gi) || [];
      const table = tables.find(t => /اسم\s*الطالب/.test(htmlText(t)) && /الكليه|الكلية/.test(htmlText(t)) && /القسم/.test(htmlText(t)));
      if (!table) throw bad("تغير تنسيق إحدى صفحات نتائج الجامعة، تعذر قراءة القائمة", 502);
      const trs = table.match(/<tr\b[\s\S]*?<\/tr>/gi) || [];
      let pageRows = 0;
      for (const tr of trs) {
        const rawCells = [...tr.matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi)].map(m => htmlText(m[1]));
        if (rawCells.length < 3) continue;
        const hasSerial = /^\d+$/.test(rawCells[0]);
        const name = rawCells[hasSerial ? 1 : 0] || "";
        const college = rawCells[hasSerial ? 2 : 1] || "";
        const department = rawCells[hasSerial ? 3 : 2] || "";
        if (normArabicName(name).split(" ").length >= 2 && college && department && !/اسم الطالب/.test(name)) {
          allRows.push({ name, college, department, batch: source.batch });
          pageRows++;
        }
      }
      if (pageRows < 50) throw bad("لم تكتمل قراءة إحدى قوائم نتائج الجامعة، أعد المحاولة لاحقاً", 502);
    }
    admissionsCache = { at: Date.now(), rows: allRows };
    return allRows;
  }

  // =============== تصويت ممثل الطلاب ===============
  const DEFAULT_VOTE_CANDIDATES = ["مبرمج", "زهراء احمد"];
  async function voteConfig() {
    const d = await (await col("st_representative_vote_counts")).findOne({ _id: "main" }) || {};
    const candidates = Array.isArray(d.candidates) && d.candidates.length ? d.candidates : DEFAULT_VOTE_CANDIDATES;
    const counts = d.counts && typeof d.counts === "object" ? d.counts : {};
    const cleanCounts = {};
    candidates.forEach((name) => { cleanCounts[name] = Math.max(0, Number(counts[name] != null ? counts[name] : d[name]) || 0); });
    return { candidates, counts: cleanCounts };
  }
  async function voteCounts() { return (await voteConfig()).counts; }
  app.get("/api/study/representative-vote", async (req, res) => {
    try { const v = await voteConfig(); res.set("Cache-Control", "no-store"); res.json(v); }
    catch (e) { fail(res, e); }
  });
  app.post("/api/study/representative-vote", async (req, res) => {
    try {
      // تصويت مجهول بدون طلب رمز نتيجة أو اسم. المعرّف ينشأ ويحفظ محلياً في متصفح الجهاز.
      const voterId = S(req.body && req.body.voterId, 80).replace(/[^a-zA-Z0-9_-]/g, "");
      const candidate = S(req.body && req.body.candidate, 60);
      const config = await voteConfig();
      need(voterId.length >= 20 && config.candidates.includes(candidate), "تعذر التحقق من التصويت. حدّث الصفحة وحاول مرة ثانية.");
      const voteKey = "device:" + voterId;
      try {
        await (await col("st_representative_votes")).insertOne({ _id: voteKey, candidate, createdAt: Date.now(), anonymous: true });
      } catch (e) {
        if (e && e.code === 11000) return res.status(409).json({ error: "هذا الجهاز سبق وصوّت. شكراً لمشاركتك." });
        throw e;
      }
      const nextCounts = { ...config.counts, [candidate]: (Number(config.counts[candidate]) || 0) + 1 };
      await (await col("st_representative_vote_counts")).updateOne({ _id: "main" }, { $set: { counts: nextCounts, candidates: config.candidates, updatedAt: Date.now() } }, { upsert: true });
      res.set("Cache-Control", "no-store"); res.json({ ok: true, counts: await voteCounts() });
    } catch (e) { fail(res, e); }
  });

  // فحص اتصال خادم الحضور وقاعدة البيانات لتشخيص حالات وجود الإنترنت مع تعذر التسجيل.
  app.get("/api/study/attendance/health", async (req, res) => {
    try {
      const database = await db();
      await database.command({ ping: 1 });
      res.set("Cache-Control", "no-store");
      res.json({ ok: true, server: true, database: true, time: Date.now() });
    } catch (e) {
      console.error("Attendance health check failed:", e && e.message);
      res.status(503).json({ ok: false, server: true, database: false, error: "خادم الحضور غير متصل بقاعدة البيانات" });
    }
  });

  // =============== تسجيل حضور الطلاب عبر QR ===============
  app.post("/api/study/attendance/checkin", async (req, res) => {
    try {
      const token = S(req.body && req.body.token, 100).replace(/[^a-f0-9]/gi, "");
      const deviceId = S(req.body && req.body.deviceId, 100).replace(/[^a-zA-Z0-9_-]/g, "");
      const name = S(req.body && req.body.name, 100).replace(/\s+/g, " ");
      const department = S(req.body && req.body.department, 80).replace(/\s+/g, " ");
      const stage = S(req.body && req.body.stage, 50).replace(/\s+/g, " ");
      const capturedAtRaw = Number(req.body && req.body.capturedAt);
      const capturedAt = Number.isFinite(capturedAtRaw) && capturedAtRaw > 0 && capturedAtRaw <= Date.now() + 300000 ? capturedAtRaw : Date.now();
      need(token.length >= 40 && deviceId.length >= 20 && name.length >= 2, "تعذر قراءة رمز الحضور أو اسم الطالب");
      const sessions = await col("st_attendance_sessions");
      const session = await sessions.findOne({ _id: token, active: true });
      need(session, "رمز الحضور غير فعال أو انتهت صلاحيته");
      const cycle = Number(session.cycle || 1);
      // لا نعتمد على معرّف الهاتف وحده: قد يستخدم أكثر من طالب الهاتف نفسه.
      // نربط السجل بالجلسة + الهاتف + الاسم بعد تطبيعه حتى لا يختفي اسم طالب آخر.
      const normalizedName = name.toLocaleLowerCase("ar").replace(/\s+/g, " ").trim();
      const nameKey = Buffer.from(normalizedName, "utf8").toString("hex").slice(0, 240);
      const recordId = token + ":" + cycle + ":" + deviceId + ":" + nameKey;
      const record = { _id: recordId, sessionId: token, cycle, deviceId, name, department, stage, capturedAt, createdAt: Date.now() };
      try { await (await col("st_attendance_records")).insertOne(record); }
      catch (e) {
        if (e && e.code === 11000) {
          // إعادة إرسال السجل نفسه لا تنشئ تكراراً، لكنها تؤكد وجود الاسم لدى الإدارة.
          await (await col("st_attendance_records")).updateOne(
            { _id: recordId },
            { $set: { name, department, stage, capturedAt, lastSyncedAt: Date.now() } }
          );
        } else throw e;
      }
      res.set("Cache-Control", "no-store");
      res.json({ ok: true, saved: true, message: "تم حفظ اسم الطالب في سجل الحضور", session: session.title, studentName: name, capturedAt: capturedAt });
    } catch (e) { fail(res, e); }
  });

  // =============== للعرض العام ===============
  app.get("/api/study/info", async (req, res) => {
    try {
      const s = await settings();
      const news = await (await col("st_news")).find({}).sort({ date: -1 }).limit(5).toArray();
      res.set("Cache-Control", "no-store");
      res.json({
        grades: s.grades,
        examNames: s.examNames,
        exams: s.exams,
        news: news.map((n) => ({ id: String(n._id), title: n.title, text: n.text || "", image: n.image ? "/api/img/" + n.image : "", date: n.date }))
      });
    } catch (e) {
      // لا تمنع تعطل قاعدة البيانات تحميل واجهة المنصة الأساسية.
      // تبقى العمليات التي تحتاج قاعدة البيانات غير متاحة إلى أن يعود الاتصال.
      console.error("Study info fallback:", e && e.message);
      res.set("Cache-Control", "no-store");
      res.set("X-Study-Info-Fallback", "1");
      res.json({ grades: DEFAULTS.grades, examNames: DEFAULTS.examNames, exams: DEFAULTS.exams, news: [] });
    }
  });

  const fileOut = (f) => ({ id: String(f._id), title: f.title, subject: f.subject || "", grade: f.grade || "", name: f.name, type: f.type, size: f.size || 0, url: f.url || "", source: f.source || "file", date: f.date });

  app.get("/api/study/files", async (req, res) => {
    try {
      const l = await (await col("st_files")).find(gradeFilter(S(req.query.grade, 80))).sort({ date: -1 }).limit(500).toArray();
      res.set("Cache-Control", "no-store");
      res.json(l.map(fileOut));
    } catch (e) { fail(res, e); }
  });

  app.get("/api/study/file/:id", async (req, res) => {
    const id = oid(req.params.id);
    if (!id) return res.sendStatus(404);
    try {
      const f = await (await col("st_files")).findOne({ _id: id });
      const b = await (await col("st_blobs")).findOne({ _id: id });
      if (!f) return res.sendStatus(404);
      res.set({
        "Content-Type": f.type,
        "Content-Disposition": (req.query.dl ? "attachment" : "inline") + "; filename*=UTF-8''" + encodeURIComponent(f.name),
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "sandbox",
        "Cache-Control": "public, max-age=3600"
      });
      if (b) {
        const buf = Buffer.from(b.data.buffer);
        res.set("Content-Length", String(buf.length));
        return res.send(buf);
      }
      const bucket = new GridFSBucket(await db(), { bucketName: "st_file_uploads" });
      const largeFile = await bucket.find({ _id: id }).next();
      if (!largeFile) return res.sendStatus(404);
      res.set("Content-Length", String(largeFile.length));
      bucket.openDownloadStream(id).on("error", () => {
        if (!res.headersSent) res.sendStatus(404);
        else res.destroy();
      }).pipe(res);
    } catch (e) { fail(res, e); }
  });

  const videoOut = (v) => ({ id: String(v._id), title: v.title, subject: v.subject || "", grade: v.grade || "", url: v.url, desc: v.desc || "", cover: v.cover ? "/api/img/" + v.cover : "", date: v.date });

  app.get("/api/study/videos", async (req, res) => {
    try {
      const l = await (await col("st_videos")).find(gradeFilter(S(req.query.grade, 80))).sort({ date: -1 }).limit(500).toArray();
      res.set("Cache-Control", "no-store");
      res.json(l.map(videoOut));
    } catch (e) { fail(res, e); }
  });

  const qOut = (q) => ({ id: String(q._id), grade: q.grade || "", subject: q.subject, chapter: q.chapter, q: q.q, a: q.a, o: q.o || [] });

  app.get("/api/study/questions", async (req, res) => {
    try {
      const l = await (await col("st_questions")).find(gradeFilter(S(req.query.grade, 80))).sort({ date: 1 }).limit(3000).toArray();
      res.set("Cache-Control", "no-store");
      res.json(l.map(qOut));
    } catch (e) { fail(res, e); }
  });

  app.post("/api/study/result", async (req, res) => {
    if (tooMany("r" + (req.ip || "x"), 40, 600000)) return res.sendStatus(429);
    try {
      const code = S(req.body && req.body.code, 20).replace(/\D/g, "");
      if (code.length < 4) return res.sendStatus(404);
      const d = await (await col("st_students")).findOne({ _id: code });
      if (!d) return res.sendStatus(404);
      res.set("Cache-Control", "no-store");
      res.json({ n: d.n || "", g: d.g, department: d.department, stage: d.stage, x: d.x || {}, ab: d.ab || [] });
    } catch (e) { fail(res, e); }
  });

  // قائمة الطلبة المضافة للبحث عن الشعبة والمجموعة
  const SECTION_STUDENTS = [{"name":"احرار هيثم عباس جبار","section":"أ","group":"الثالثة"},{"name":"اسيا احمد عباس علوان","section":"أ","group":"الثالثة"},{"name":"امنه صباح عبداللطيف علوان","section":"أ","group":"الثالثة"},{"name":"امير عباس عيسى علي","section":"أ","group":"الثالثة"},{"name":"امنه زيد محمود علاوي","section":"أ","group":"الثالثة"},{"name":"تبارك خالد خضير حمد","section":"أ","group":"الثالثة"},{"name":"حارث محمد احمد طبع","section":"أ","group":"الثالثة"},{"name":"حسين سعد كاظم عسل","section":"أ","group":"الثالثة"},{"name":"حسين عادل عبود خميس","section":"أ","group":"الثالثة"},{"name":"حوراء فخري عبدالنبي عبدالامير","section":"أ","group":"الثالثة"},{"name":"رانيا محمد كاظم عبدالهادي","section":"أ","group":"الثالثة"},{"name":"رقيه طارق عباس كاظم","section":"أ","group":"الثالثة"},{"name":"رقيه مشتاق طالب عدنان","section":"أ","group":"الثالثة"},{"name":"روز حيدر احمد يوسف","section":"أ","group":"الثالثة"},{"name":"زهراء عدنان جاسم سوادي","section":"أ","group":"الثالثة"},{"name":"روان بسمان عبدالهادي محمد","section":"أ","group":"الثالثة"},{"name":"زينب جمعه عبد عيسى","section":"أ","group":"الثالثة"},{"name":"ساره لطيف جاسم موزان","section":"أ","group":"الثالثة"},{"name":"سجاد مازن خلف حسن","section":"أ","group":"الثالثة"},{"name":"سعد محمد حسين حسن","section":"أ","group":"الثالثة"},{"name":"طارق خلف داود سليمان","section":"أ","group":"الثالثة"},{"name":"عبدالله علي حسين هندو","section":"أ","group":"الثالثة"},{"name":"عبد الرحمن ضياء علي حرزة","section":"أ","group":"الثالثة"},{"name":"علي الاكبر ناصر جابر رسن","section":"أ","group":"الثالثة"},{"name":"علي فائق جاسم محمد","section":"أ","group":"الثالثة"},{"name":"فاطمه حسنين كاظم عصيب","section":"أ","group":"الثالثة"},{"name":"فاطمه ستار سعد فياض","section":"أ","group":"الثالثة"},{"name":"فرقان محمد هلال رزق","section":"أ","group":"الثالثة"},{"name":"محمد كيلان عبد القادر عباس","section":"أ","group":"الثالثة"},{"name":"مرتضى فلاح عبد الكاظم عوده","section":"أ","group":"الثالثة"},{"name":"مريم ليث خليل عباس","section":"أ","group":"الثالثة"},{"name":"مصطفى عصام والي عبد","section":"أ","group":"الثالثة"},{"name":"موسى ادهام طارق رحيموي","section":"أ","group":"الثالثة"},{"name":"هاجر عبد الصمد سليمان حمد","section":"أ","group":"الثالثة"},{"name":"هديل محمود لطيف مزهر","section":"أ","group":"الثالثة"},{"name":"يقين حيدر فخري فاضل","section":"أ","group":"الثالثة"},{"name":"ابراهيم أحمد خلف سطاي","section":"ب","group":"الأولى"},{"name":"احمد حسين علي حسين","section":"ب","group":"الأولى"},{"name":"امنه ياسين عبد يوسف","section":"ب","group":"الأولى"},{"name":"بكر فائق عبدالله حسين","section":"ب","group":"الأولى"},{"name":"تبارك محمد جاسم محيب","section":"ب","group":"الأولى"},{"name":"حاتم كريم علوان نصيف","section":"ب","group":"الأولى"},{"name":"حسين عباس فاضل منهل","section":"ب","group":"الأولى"},{"name":"حسين علي جليل صلب","section":"ب","group":"الأولى"},{"name":"حوراء جاسم محمد علاوي","section":"ب","group":"الأولى"},{"name":"حيدر عبد الحسن عود علوان","section":"ب","group":"الأولى"},{"name":"رند رائد عبدالرزاق حسن","section":"ب","group":"الأولى"},{"name":"ريتاج علي عدنان صادق","section":"ب","group":"الأولى"},{"name":"زهراء أحمد فريله ناصر","section":"ب","group":"الأولى"},{"name":"زهراء طلعت جميل مجيد","section":"ب","group":"الأولى"},{"name":"زينب سلوان فالح محيس","section":"ب","group":"الأولى"},{"name":"ساره حسن شاكر محمود","section":"ب","group":"الأولى"},{"name":"سالي محمود محمد عويد","section":"ب","group":"الأولى"},{"name":"سلام عقيل رضا مزهر","section":"ب","group":"الأولى"},{"name":"صبيحه احمد علي سلمان","section":"ب","group":"الأولى"},{"name":"طيبه ستار سلمان حسين","section":"ب","group":"الأولى"},{"name":"عائشه علي سعود عامر","section":"ب","group":"الأولى"},{"name":"عبدالله صدام محمد عداي","section":"ب","group":"الأولى"},{"name":"علي باسم حافظ شتاكوج","section":"ب","group":"الأولى"},{"name":"علي عبدالجبار خلف عبدالله","section":"ب","group":"الأولى"},{"name":"فاطمة حسن عبد علي","section":"ب","group":"الأولى"},{"name":"فاطمه ماجد محمد عباس","section":"ب","group":"الأولى"},{"name":"ليث حسين علي اويس","section":"ب","group":"الأولى"},{"name":"محمد حميد علوي حسين","section":"ب","group":"الأولى"},{"name":"مريم انور علي حسين","section":"ب","group":"الأولى"},{"name":"مصطفى عبد اللطيف ابراهيم عبد","section":"ب","group":"الأولى"},{"name":"ميديا محمد غازي محسن","section":"ب","group":"الأولى"},{"name":"نرجس لازم مولى غضيب","section":"ب","group":"الأولى"},{"name":"نور حسين علي مريوش","section":"ب","group":"الأولى"},{"name":"هديل ابراهيم وميض كاظم","section":"ب","group":"الأولى"},{"name":"ورود عصام فهد عبد","section":"ب","group":"الأولى"},{"name":"يوسف زيد علاء الدين صابر","section":"ب","group":"الأولى"},{"name":"ابرار احمد كاظم نايل","section":"أ","group":"الأولى"},{"name":"احمد محمد سرحان صالح","section":"أ","group":"الأولى"},{"name":"اوس حسين كاظم مزعل","section":"أ","group":"الأولى"},{"name":"ايات حيدر جاسم محمد","section":"أ","group":"الأولى"},{"name":"ايه حسين علي حسن","section":"أ","group":"الأولى"},{"name":"بنين محمود شاكر محمود","section":"أ","group":"الأولى"},{"name":"حسام احمد راغب منصور","section":"أ","group":"الأولى"},{"name":"حسين احمد عباس اسماعيل","section":"أ","group":"الأولى"},{"name":"حسين جبار خضير نايل","section":"أ","group":"الأولى"},{"name":"حوراء حمزة عبدالله احمد","section":"أ","group":"الأولى"},{"name":"رانيه طه ياسين حسن","section":"أ","group":"الأولى"},{"name":"رحمه حسام بنيان ادم","section":"أ","group":"الأولى"},{"name":"رهام محمود خضير عباس","section":"أ","group":"الأولى"},{"name":"زهراء رعد جاسم محمد","section":"أ","group":"الأولى"},{"name":"زهراء صفاء مزعل خنجر","section":"أ","group":"الأولى"},{"name":"زيد رعد عبدالله ساهي","section":"أ","group":"الأولى"},{"name":"زينب ظافر كاظم ناصر","section":"أ","group":"الأولى"},{"name":"ساره احمد عبد الستار جبار","section":"أ","group":"الأولى"},{"name":"سعاد رزاق سلمان عطوان","section":"أ","group":"الأولى"},{"name":"سنبل باسم محمد مصعب","section":"أ","group":"الأولى"},{"name":"شهد محسن حسين سهيل","section":"أ","group":"الأولى"},{"name":"طيبه وسام حمدي عبد","section":"أ","group":"الأولى"},{"name":"عباس نعيم جبر ياسين","section":"أ","group":"الأولى"},{"name":"عبدالله اكرم عبدالله مخلف","section":"أ","group":"الأولى"},{"name":"علي حيدر حاتم جاسم","section":"أ","group":"الأولى"},{"name":"غدير نذير عبدالصمد هادي","section":"أ","group":"الأولى"},{"name":"فاطمه ابراهيم اسماعيل عبدالرضا","section":"أ","group":"الأولى"},{"name":"فاطمه علي ابراهيم كاظم","section":"أ","group":"الأولى"},{"name":"فرح احمد محمد رشيد","section":"أ","group":"الأولى"},{"name":"فنيه فراس كامل شاكر","section":"أ","group":"الأولى"},{"name":"محمد ايد صالح عبد","section":"أ","group":"الأولى"},{"name":"محمد جعفر عبد الجبار عبد المطلب","section":"أ","group":"الأولى"},{"name":"مريم وسام صباح شوكت","section":"أ","group":"الأولى"},{"name":"ملاك فيصل غازي حسن","section":"أ","group":"الأولى"},{"name":"نور الزهراء وليد عباس جاسم","section":"أ","group":"الأولى"},{"name":"ابرار عبدالعاص زند خلف","section":"أ","group":"الثانية"},{"name":"احمد ياسين حامد كاظم","section":"أ","group":"الثانية"},{"name":"امير وليد عبد وادي","section":"أ","group":"الثانية"},{"name":"امير ياسر غازي ورش","section":"أ","group":"الثانية"},{"name":"بلال محمد فرحان صعب","section":"أ","group":"الثانية"},{"name":"تبارك حسين ابراهيم حمادي","section":"أ","group":"الثانية"},{"name":"حذيفه سعدون ابراهيم عوده","section":"أ","group":"الثانية"},{"name":"حسين خالد بدر حمد","section":"أ","group":"الثانية"},{"name":"حسين رزاق عباس نجم","section":"أ","group":"الثانية"},{"name":"حوراء سيف علي فرمان","section":"أ","group":"الثانية"},{"name":"دعاء عبدالله علي محمود","section":"أ","group":"الثانية"},{"name":"رسل عبد الستار حسام عواد","section":"أ","group":"الثانية"},{"name":"رضا صلاح عطيه مشعوت","section":"أ","group":"الثانية"},{"name":"ريمان قيس فاضل محمد","section":"أ","group":"الثانية"},{"name":"زهراء عبد الرسول محمد كاظم","section":"أ","group":"الثانية"},{"name":"زين العابدين طه ياسين عبود","section":"أ","group":"الثانية"},{"name":"زينب عدنان هويدي ضاحي","section":"أ","group":"الثانية"},{"name":"زينب هادي وحيد عمه","section":"أ","group":"الثانية"},{"name":"ساره عدنان خير الله علاوي","section":"أ","group":"الثانية"},{"name":"سرى غانم مهدي حمود","section":"أ","group":"الثانية"},{"name":"شيرين فاضل حسن جرج","section":"أ","group":"الثانية"},{"name":"عبدالله دحام حسين علي","section":"أ","group":"الثانية"},{"name":"علي ابراهيم خليل عباس","section":"أ","group":"الثانية"},{"name":"فاطمه رعد ربيع حاتم","section":"أ","group":"الثانية"},{"name":"فاطمه محمود علي جريط","section":"أ","group":"الثانية"},{"name":"محمد حيدر خضير عبد","section":"أ","group":"الثانية"},{"name":"مرام سامي صالح عبدالله","section":"أ","group":"الثانية"},{"name":"مريم عمار عاقل مثوب","section":"أ","group":"الثانية"},{"name":"مريم منير سلطان رمضان","section":"أ","group":"الثانية"},{"name":"مصطفى جاسم صدام طعن","section":"أ","group":"الثانية"},{"name":"مهند حامد نصار حسين","section":"أ","group":"الثانية"},{"name":"نبا نصير لطوف جار الله","section":"أ","group":"الثانية"},{"name":"نورين قصي سلمان خطاب","section":"أ","group":"الثانية"},{"name":"هياك عبد الستار سعيد حمد","section":"أ","group":"الثانية"},{"name":"يسر قتيبه عبد حسن","section":"أ","group":"الثانية"},{"name":"هاجر غزوان هاشم جميل","section":"أ","group":"الأولى"},{"name":"علاء احمد شيال عكلة","section":"أ","group":"الأولى"},{"name":"حسين ابراهيم شاكر جابر","section":"أ","group":"الأولى"},{"name":"فاطمه محمد خلف احمد","section":"أ","group":"الأولى"},{"name":"طيبه حسين عبيد جاسم","section":"أ","group":"الأولى"},{"name":"حسين علي حمادي دهيم","section":"أ","group":"الأولى"},{"name":"عيناء ماجد محمد حسين","section":"أ","group":"الأولى"},{"name":"انوار حمزه شاكر جابر","section":"أ","group":"الأولى"},{"name":"ساره عبد الستار جاسم محمد","section":"أ","group":"الأولى"},{"name":"سجاد ناطق موسى قاطع","section":"أ","group":"الأولى"},{"name":"حوراء باسم قاسم عودة","section":"أ","group":"الأولى"},{"name":"رسل مهند ناجي حاتم","section":"أ","group":"الأولى"},{"name":"محمد قيس محمد ياسين","section":"أ","group":"الأولى"},{"name":"صهيب ماهر سالم جدوع","section":"أ","group":"الأولى"},{"name":"ثريا عادل نجيب عبدالله","section":"أ","group":"الأولى"},{"name":"سما مؤيد علي خليل","section":"أ","group":"الأولى"},{"name":"خطاب سعد عبد الله سلمان موازي","section":"أ","group":"الأولى"},{"name":"شمس الضحى اشرف نزار اسماعيل موازي","section":"أ","group":"الأولى"},{"name":"روان احمد عبيس خضير تعديل ترشيح حسب الامر ت/ص 2875 في 2026/10/29","section":"أ","group":"الأولى"},{"name":"بنين عبد الأمير فريد روزي تعديل ترشيح حسب الامر ت ص/ 3041 في 2026/11/15","section":"أ","group":"الأولى"},{"name":"رقية طلال كاظم جفن تعديل ترشيح حسب الامر ت/ص 2875 في 2026/10/29","section":"أ","group":"الأولى"},{"name":"هند حامد سلطان علي","section":"أ","group":"الأولى"},{"name":"بنين احمد عبود محمد علي","section":"أ","group":"الثانية"},{"name":"محمد سلام سعد حسين","section":"أ","group":"الثانية"},{"name":"بشار فاضل مصطاوي حمادي","section":"أ","group":"الثانية"},{"name":"عون عامر عبد الخضر جابر","section":"أ","group":"الثانية"},{"name":"مريم ياسين عبد الله نايف","section":"أ","group":"الثانية"},{"name":"فاطمه عامر كشيش فرج","section":"أ","group":"الثانية"},{"name":"حسن فلاح حسن خضير","section":"أ","group":"الثانية"},{"name":"محمد علي سليم رحيم حسين","section":"أ","group":"الثانية"},{"name":"سجاد حيدر عبد الحسين هاشم","section":"أ","group":"الثانية"},{"name":"افنان عبدالله خلف صخي","section":"أ","group":"الثانية"},{"name":"كرار لطيف موجد عبد","section":"أ","group":"الثانية"},{"name":"زينب علي رسن خزعل","section":"أ","group":"الثانية"},{"name":"تبارك اميل ابراهيم محمد","section":"أ","group":"الثانية"},{"name":"محمد حسين رزاق غانم","section":"أ","group":"الثانية"},{"name":"غدير جعفر محمد هاشم","section":"أ","group":"الثانية"},{"name":"حسين علي ساحت سهيل","section":"أ","group":"الثانية"},{"name":"حسن محمد حيدر مجيد","section":"أ","group":"الثانية"},{"name":"ملاك حيدر رعد صاحب","section":"أ","group":"الثانية"},{"name":"طيبة باسم حمد خلف موازي","section":"أ","group":"الثانية"},{"name":"عباس جواد لفته جواد موازي","section":"أ","group":"الثانية"},{"name":"فاطمة خالد عويد شون موازي","section":"أ","group":"الثانية"},{"name":"ايات صبيح حسن محمد","section":"أ","group":"الثانية"},{"name":"حوراء حسين علي موزان تعديل ترشيح حسب الامر ت ص/ 3041 في 2026/11/15","section":"أ","group":"الثانية"},{"name":"زينب فاضل هاشم ناصر","section":"أ","group":"الثالثة"},{"name":"مريم مرتضى جاسم صالح","section":"أ","group":"الثالثة"},{"name":"زهراء ابراهيم جبر حمود","section":"أ","group":"الثالثة"},{"name":"زهراء علي حسن كريم","section":"أ","group":"الثالثة"},{"name":"رحمة محمد عبد الرضا علوان","section":"أ","group":"الثالثة"},{"name":"زهراء احمد ماني حسن","section":"أ","group":"الثالثة"},{"name":"عبد الخالق حمد حنوش عبدالله","section":"أ","group":"الثالثة"},{"name":"نور هيثم محمد سلمان","section":"أ","group":"الثالثة"},{"name":"محمد ليث لفته حسين","section":"أ","group":"الثالثة"},{"name":"نوره يوسف حمزه كريم","section":"أ","group":"الثالثة"},{"name":"ملاك حيدر رعد صاحب","section":"أ","group":"الثالثة"},{"name":"رباح قاسم محمد عبيد","section":"أ","group":"الثالثة"},{"name":"مريم محمد حسين داود","section":"أ","group":"الثالثة"},{"name":"فاطمه مصطفى محمد حمزه","section":"أ","group":"الثالثة"},{"name":"ادهم رحمن ابراهيم حمادي","section":"أ","group":"الثالثة"},{"name":"رسول حسين علي شمران","section":"أ","group":"الثالثة"},{"name":"ذكاء علي كريم سعيد","section":"أ","group":"الثالثة"},{"name":"فاطمة علي حسن علي موازي","section":"أ","group":"الثالثة"},{"name":"نبيل ليث زهير عبد الرزاق موازي","section":"أ","group":"الثالثة"},{"name":"هديل عامر كريم محمود موازي","section":"أ","group":"الثالثة"},{"name":"كرار علي طعمة عبيد تعديل ترشيح حسب الامر ت ص/ 3041 في 2026/11/15","section":"أ","group":"الثالثة"},{"name":"امير جواد يوسف جلوب","section":"أ","group":"الثالثة"},{"name":"مصطفى قيس رحيم حسن","section":"أ","group":"الثالثة"},{"name":"احمد عوده جاسم عباس","section":"ج","group":"الأولى"},{"name":"حنين فاضل محمد احمد","section":"ج","group":"الأولى"},{"name":"فاطمه حيدر هادي محمد علي","section":"ج","group":"الأولى"},{"name":"تبارك عمار كامل عبد","section":"ج","group":"الأولى"},{"name":"نبا خالد محمد علي","section":"ج","group":"الأولى"},{"name":"مريم محمد حسين موسى","section":"ج","group":"الأولى"},{"name":"امير علي حسين علي","section":"ج","group":"الأولى"},{"name":"ياسر فوزي صدام طاهر","section":"ج","group":"الأولى"},{"name":"طيبه عيسى محمود دحام","section":"ج","group":"الأولى"},{"name":"زينه ماجد غالب جبار","section":"ج","group":"الأولى"},{"name":"علي عباس حنون محمد","section":"ج","group":"الأولى"},{"name":"محمد حسنين محمد عمران","section":"ج","group":"الأولى"},{"name":"طيبه مثنى حمد حبيب","section":"ج","group":"الأولى"},{"name":"اسماء نوري بشر لازم","section":"ج","group":"الأولى"},{"name":"نور عماد عبد الرضا عبد الكريم","section":"ج","group":"الأولى"},{"name":"حوراء حسين كامل مزيد","section":"ج","group":"الأولى"},{"name":"صنوبر جبار سرح حسن","section":"ج","group":"الأولى"},{"name":"بنين عقيل محسن مهدي موازي","section":"ج","group":"الأولى"},{"name":"نور احمد جليل غالب موازي","section":"ج","group":"الأولى"},{"name":"رقيه موفق محمد علي خسرو موازي","section":"ج","group":"الأولى"},{"name":"زهراء امير سلمان محمود موازي","section":"ج","group":"الأولى"},{"name":"علي إبراهيم كاظم موسى موازي","section":"ج","group":"الأولى"},{"name":"حنين علي محمد جاسم تعديل ترشيح حسب الامر ت/ص 2875 في 2026/10/29","section":"ج","group":"الأولى"},{"name":"بخيت عدنان حسون عبد","section":"ج","group":"الأولى"},{"name":"عبد الرحمن سعد فيصل نجم","section":"ج","group":"الثانية"},{"name":"نور حيدر ناجي كامل","section":"ج","group":"الثانية"},{"name":"موسى علي حلو شيال","section":"ج","group":"الثانية"},{"name":"حيدر قاسم ماجد فارس","section":"ج","group":"الثانية"},{"name":"يقين حاتم كريم محمد","section":"ج","group":"الثانية"},{"name":"سجاد سامي مدلول صاهي","section":"ج","group":"الثانية"},{"name":"محمد خضير محمد عبد","section":"ج","group":"الثانية"},{"name":"هشام حميد زيدان خلف","section":"ج","group":"الثانية"},{"name":"معتصم فريد علي جاسم","section":"ج","group":"الثانية"},{"name":"عبد الحكيم هادي صالح مزعل","section":"ج","group":"الثانية"},{"name":"نبا احمد علي حسين","section":"ج","group":"الثانية"},{"name":"عبد السلام سعد حميد حنتوش","section":"ج","group":"الثانية"},{"name":"ثمار ميثم عبد الرزاق عبد الحسين","section":"ج","group":"الثانية"},{"name":"فاطمه محمد حسين عبد الله","section":"ج","group":"الثانية"},{"name":"ملاك سعد عباس حسن","section":"ج","group":"الثانية"},{"name":"وسام علي نوري حميد","section":"ج","group":"الثانية"},{"name":"سعد اكرم عزاوي جاسم","section":"ج","group":"الثانية"},{"name":"حارث كريم عبدالله هادي","section":"ج","group":"الثانية"},{"name":"زهراء كريم رحيم حزام موازي","section":"ج","group":"الثانية"},{"name":"سارة سعد عبد الجليل شحاتة موازي","section":"ج","group":"الثانية"},{"name":"نرجس حامد كاظم شبل ذوي الشهداء حسب الامر ت/ص 3177 في 2026/11/26","section":"ج","group":"الثانية"},{"name":"فاطمة اثير رحيم محسن تعديل ترشيح حسب الامر ت/ص 2875 في 2026/10/29","section":"ج","group":"الثانية"},{"name":"حيدر عطا الله كاظم جبر","section":"ج","group":"الثانية"},{"name":"محمد جاسم جواد كاظم","section":"ج","group":"الثالثة"},{"name":"غفران كريم عكال جاسم","section":"ج","group":"الثالثة"},{"name":"موسى عباس هادي كاظم","section":"ج","group":"الثالثة"},{"name":"ايه اياد جمعه حاتم","section":"ج","group":"الثالثة"},{"name":"محمد حاتم محمد سريع","section":"ج","group":"الثالثة"},{"name":"عباس جاسم بشار دحوش","section":"ج","group":"الثالثة"},{"name":"ايات احمد سعدون سالم","section":"ج","group":"الثالثة"},{"name":"شهد صابر رضيوي نور","section":"ج","group":"الثالثة"},{"name":"وليد خالد سعد حسين","section":"ج","group":"الثالثة"},{"name":"رقية كريم حسن سيد","section":"ج","group":"الثالثة"},{"name":"تبارك سمير عباس احمد","section":"ج","group":"الثالثة"},{"name":"رغد سعد يوسف شراد","section":"ج","group":"الثالثة"},{"name":"ايه قاسم محمد عداي","section":"ج","group":"الثالثة"},{"name":"كاظم اياد سلمان موسى","section":"ج","group":"الثالثة"},{"name":"داليا علي محمد مطر","section":"ج","group":"الثالثة"},{"name":"علي عامر سرحان وادي","section":"ج","group":"الثالثة"},{"name":"زهراء سعد جبار صكبان","section":"ج","group":"الثالثة"},{"name":"روان حميد عبد فرج","section":"ج","group":"الثالثة"},{"name":"سجاد عبد الرحمن بدر موازي","section":"ج","group":"الثالثة"},{"name":"سجاد مهدي شراد حسن موازي","section":"ج","group":"الثالثة"},{"name":"ميسرة عمار طه ياسين ذوي الشهداء","section":"ج","group":"الثالثة"},{"name":"مينا ميثم مهدي محي","section":"ج","group":"الثالثة"},{"name":"مريم اسامة جورج روزار تعديل ترشيح حسب الامر ت/ص 2875 في 2026/10/29","section":"ج","group":"الثالثة"},{"name":"أساور علي عوده ياسين","section":"ب","group":"الأولى"},{"name":"فاطمه حسن حسين محمد","section":"ب","group":"الأولى"},{"name":"نعيمه باسم غريب عبد","section":"ب","group":"الأولى"},{"name":"زينب امين عبد الحميد تومان","section":"ب","group":"الأولى"},{"name":"ايه ادهام عنيزان سلمان","section":"ب","group":"الأولى"},{"name":"عقيل عماد خزعل عبد الرزاق","section":"ب","group":"الأولى"},{"name":"طيبه ثائر موسى كاظم","section":"ب","group":"الأولى"},{"name":"مصطفى صلاح حسن مرداس","section":"ب","group":"الأولى"},{"name":"فاطمة مرتضى فالح حسن","section":"ب","group":"الأولى"},{"name":"هدى نجاح حمزه ابراهيم","section":"ب","group":"الأولى"},{"name":"محمد احمد ابراهيم سرحان","section":"ب","group":"الأولى"},{"name":"طيبة محمد علي كاظم","section":"ب","group":"الأولى"},{"name":"حسين عقيل علي عباس","section":"ب","group":"الأولى"},{"name":"حيدر موفق كاظم ردام","section":"ب","group":"الأولى"},{"name":"عباس سامي حمد شمخي","section":"ب","group":"الأولى"},{"name":"مؤمل الصدر حيدر غركان مصحب","section":"ب","group":"الأولى"},{"name":"رقيه عباس فاضل حسن","section":"ب","group":"الأولى"},{"name":"صابر حميد عباس خليفه","section":"ب","group":"الأولى"},{"name":"بنان محمود عبد الله عليوي موازي","section":"ب","group":"الأولى"},{"name":"بنين حاتم نصر حسن موازي","section":"ب","group":"الأولى"},{"name":"زهراء ايوب ذياب حميدي تعديل ترشيح حسب الامر ت ص/ 3041 في 2026/11/15","section":"ب","group":"الأولى"},{"name":"عقيل ضياء كاظم عطار موازي","section":"ب","group":"الأولى"},{"name":"ملاك حسين علي عباس","section":"ب","group":"الأولى"},{"name":"علي حامد لفته حمود ذوي الشهداء حسب الامر ت/ص 3177 في 2026/11/26","section":"ب","group":"الأولى"},{"name":"ايهم كامل سلام ابراهيم","section":"ب","group":"الثانية"},{"name":"ايمان ماجد عبد الله هاشم","section":"ب","group":"الثانية"},{"name":"نبأ ثامر خلف عبد","section":"ب","group":"الثانية"},{"name":"صادق غسان عودة عبيد","section":"ب","group":"الثانية"},{"name":"احمد سلام سعد حسين","section":"ب","group":"الثانية"},{"name":"هبه الله مصطفى امين ابراهيم","section":"ب","group":"الثانية"},{"name":"هبه جعفر عبد الحسن سلطان","section":"ب","group":"الثانية"},{"name":"عصام خلف تركي جاسم","section":"ب","group":"الثانية"},{"name":"مهند حامد خالد حسن","section":"ب","group":"الثانية"},{"name":"طه عمار لطيف حسام","section":"ب","group":"الثانية"},{"name":"زينب طارق محمود صادق","section":"ب","group":"الثانية"},{"name":"عباس كريم علي جعفر","section":"ب","group":"الثانية"},{"name":"زهراء محمود مانع علي","section":"ب","group":"الثانية"},{"name":"عبدالله سعد جواد كاظم","section":"ب","group":"الثانية"},{"name":"نرجس حسين عوده ذفار","section":"ب","group":"الثانية"},{"name":"انس محمد ياس خضير","section":"ب","group":"الثانية"},{"name":"نرجس سعد رعد محمد","section":"ب","group":"الثانية"},{"name":"كرار حيدر وليد حسين","section":"ب","group":"الثانية"},{"name":"نشأت نصر هاشم ابراهيم","section":"ب","group":"الثانية"},{"name":"يوسف فاضل عبد الجبار عزاوي موازي","section":"ب","group":"الثانية"},{"name":"زينب عادل عبد راشد موازي","section":"ب","group":"الثانية"},{"name":"مسلم طالب جاسم محمد تعديل ترشيح حسب الامر ت ص/ 3041 في 2026/11/15","section":"ب","group":"الثانية"},{"name":"علي منشد حران شلف","section":"ب","group":"الثانية"},{"name":"عبدالله محمد مجيد حميد","section":"ب","group":"الثالثة"},{"name":"ريتاج حيدر جبر لفته","section":"ب","group":"الثالثة"},{"name":"علي فاروق عبد الله حميد","section":"ب","group":"الثالثة"},{"name":"عمار مراد سعدون حسين","section":"ب","group":"الثالثة"},{"name":"طيبه صباح خضير حمادي","section":"ب","group":"الثالثة"},{"name":"حوراء هادي مهدي كاظم","section":"ب","group":"الثالثة"},{"name":"ساره احمد هادي عواد","section":"ب","group":"الثالثة"},{"name":"ساره عبد الرسول عبد الحسين علي","section":"ب","group":"الثالثة"},{"name":"سجود امجد عيدان لويس","section":"ب","group":"الثالثة"},{"name":"علي صادق جبار سفيح","section":"ب","group":"الثالثة"},{"name":"عبد الحميد ماجد جواد كاظم","section":"ب","group":"الثالثة"},{"name":"زينب مقداد ناظم عبد","section":"ب","group":"الثالثة"},{"name":"تقي مهدي ناهي مطير","section":"ب","group":"الثالثة"},{"name":"حوراء ميثم اسماعيل سلمان","section":"ب","group":"الثالثة"},{"name":"حسين علي كريم فرج","section":"ب","group":"الثالثة"},{"name":"عبدالله حسين محمد بريسم","section":"ب","group":"الثالثة"},{"name":"زينب لقمان كريم ساحت","section":"ب","group":"الثالثة"},{"name":"تقي مسلم سماوي حسين","section":"ب","group":"الثالثة"},{"name":"حسين كمال يوسف جبر","section":"ب","group":"الثالثة"},{"name":"حنين اياد جميل ناصر موازي","section":"ب","group":"الثالثة"},{"name":"نبأ علي عبد رشيد موازي","section":"ب","group":"الثالثة"},{"name":"نور حمزة زيدان جعفر تعديل ترشيح حسب الامر ت ص/ 3041 في 2026/11/15","section":"ب","group":"الثالثة"},{"name":"احمد ماجد تلف صياح","section":"ب","group":"الثالثة"},{"name":"احمد محمد احمد مضحي","section":"ب","group":"الثالثة"},{"name":"امجد زياد اسماعيل ابراهيم","section":"ب","group":"الثالثة"},{"name":"بنين محمد هادي حسب الله","section":"ب","group":"الثالثة"},{"name":"تقي وليد زاير حسين","section":"ب","group":"الثالثة"},{"name":"جايز باسم جوادي رسن","section":"ب","group":"الثالثة"},{"name":"حميد حمزه ربيع حميد","section":"ب","group":"الثالثة"},{"name":"حوراء حسنين علي شلال","section":"ب","group":"الثالثة"},{"name":"خالد وليد صالح مهدي","section":"ب","group":"الثالثة"},{"name":"زهراء ادهام طارق رضيوي","section":"ب","group":"الثالثة"},{"name":"زهراء سعد صادق فلاح","section":"ب","group":"الثالثة"},{"name":"زهراء صبيح صالح سيد","section":"ب","group":"الثالثة"},{"name":"زين العابدين بشير عبدالله سلمان","section":"ب","group":"الثالثة"},{"name":"زينب كاظم محمد جري","section":"ب","group":"الثالثة"},{"name":"زينب محمد عبدالله محمد","section":"ب","group":"الثالثة"},{"name":"سعاد ظافر حسن رفيد","section":"ب","group":"الثالثة"},{"name":"شهد كمال سعيد سبيط","section":"ب","group":"الثالثة"},{"name":"طيبه قاسم صباح محمد","section":"ب","group":"الثالثة"},{"name":"عباس سعدي حسين عباس","section":"ب","group":"الثالثة"},{"name":"عذراء كاظم سلمان خالد","section":"ب","group":"الثالثة"},{"name":"عمر صباح حسين محمد","section":"ب","group":"الثالثة"},{"name":"غاده حيدر عبدالله ولهان","section":"ب","group":"الثالثة"},{"name":"فاطمه ستار عبدالرضا طعمه","section":"ب","group":"الثالثة"},{"name":"فاطمه هاني مهدي حسن","section":"ب","group":"الثالثة"},{"name":"فرح فراس صفاء جعفر","section":"ب","group":"الثالثة"},{"name":"قتيبه نصير ناجي هلال","section":"ب","group":"الثالثة"},{"name":"كرار حليم رديف حمود","section":"ب","group":"الثالثة"},{"name":"محمد عمار حميد كاظم","section":"ب","group":"الثالثة"},{"name":"محمد قاسم ضمد كشمر","section":"ب","group":"الثالثة"},{"name":"مختار عبود رززور عبود","section":"ب","group":"الثالثة"},{"name":"مريم رسول جباري كرخي","section":"ب","group":"الثالثة"},{"name":"مصطفى محمد مصلح مهدي","section":"ب","group":"الثالثة"},{"name":"مينا غسان كامل عليو","section":"ب","group":"الثالثة"},{"name":"نبأ صباح عطيه مشعوت","section":"ب","group":"الثالثة"},{"name":"هديل طارق زياد سومار","section":"ب","group":"الثالثة"},{"name":"ياسمين مؤيد شهاب مناحي","section":"ب","group":"الثالثة"},{"name":"احمد خولم خروش سمير","section":"ب","group":"الثانية"},{"name":"احمد خضير عباس سيد","section":"ب","group":"الثانية"},{"name":"ازل خالد سلمان محسن","section":"ب","group":"الثانية"},{"name":"بلال محمد شاطي عفري","section":"ب","group":"الثانية"},{"name":"تبارك مؤيد حامد ابراهيم","section":"ب","group":"الثانية"},{"name":"جليل ابراهيم علي حسين","section":"ب","group":"الثانية"},{"name":"حسين علي حسين خضير","section":"ب","group":"الثانية"},{"name":"حمزه طالب حمد جكلي","section":"ب","group":"الثانية"},{"name":"حوراء راسم فالح حسين","section":"ب","group":"الثانية"},{"name":"خالد بكر محمد مصطفى","section":"ب","group":"الثانية"},{"name":"دلون مجول عناد خضير","section":"ب","group":"الثانية"},{"name":"ريهام عماد محمد فعل","section":"ب","group":"الثانية"},{"name":"رقية قاسم عبد ربة صالح","section":"ب","group":"الثانية"},{"name":"زهراء احمد اسماعيل علي","section":"ب","group":"الثانية"},{"name":"زهراء لازم حسام علي","section":"ب","group":"الثانية"},{"name":"زينب مهند حمزه حفات","section":"ب","group":"الثانية"},{"name":"سجاد احمد نجوج هادي","section":"ب","group":"الثانية"},{"name":"سجى عدي جوير عباس","section":"ب","group":"الثانية"},{"name":"شذى قيس توفيق سلمان","section":"ب","group":"الثانية"},{"name":"طيبه توفيق مجيد توفيق","section":"ب","group":"الثانية"},{"name":"عائشه عصام هادي صالح","section":"ب","group":"الثانية"},{"name":"علي فيصل شلال وارد","section":"ب","group":"الثانية"},{"name":"عماد رائد فيصل محمد","section":"ب","group":"الثانية"},{"name":"غدير عماد كاظم لمعاني","section":"ب","group":"الثانية"},{"name":"فاطمه عدي علي ناصر","section":"ب","group":"الثانية"},{"name":"فاطمه علي عيلان حسن","section":"ب","group":"الثانية"},{"name":"قمر جمال خزعل مكي","section":"ب","group":"الثانية"},{"name":"مجتبي وليد حنون علي","section":"ب","group":"الثانية"},{"name":"محمد عبد الحسين هادي صالح","section":"ب","group":"الثانية"},{"name":"محمد عماد عباس محيس","section":"ب","group":"الثانية"},{"name":"مريم خزعل درجال لجيل","section":"ب","group":"الثانية"},{"name":"مصطفى محمد قاسم علي","section":"ب","group":"الثانية"},{"name":"مهيم بشار محمد جاسم","section":"ب","group":"الثانية"},{"name":"هيا احمد محيسن جعيف","section":"ب","group":"الثانية"},{"name":"ياسمين علي حسين سلطان","section":"ب","group":"الثانية"},{"name":"يونس اركان فليح مصعي","section":"ب","group":"الثانية"}];

  // البحث المحلي بالاسم مع السماح بالأخطاء الإملائية البسيطة
  app.post("/api/study/admissions/search", async (req, res) => {
    if (tooMany("section" + (req.ip || "x"), 30, 600000)) return res.sendStatus(429);
    try {
      const name = S(req.body && req.body.name, 120);
      const tokens = arabicNameTokens(name);
      need(tokens.length >= 2, "اكتب اسمك الثنائي أو الثلاثي على الأقل");
      need(tokens.length <= 7, "الاسم طويل جداً، اكتب الاسم بشكل أقصر");
      // السجل الذي تديره الإدارة في قاعدة البيانات هو المرجع الأول،
      // مع إبقاء القائمة القديمة متاحة للأسماء التي لم تُنقل بعد.
      const managed = await (await col("st_section_students")).find({}).sort({ name: 1 }).limit(10000).toArray();
      const migrationState = await (await col("st_settings")).findOne({ _id: "main" });
      const sourceRows = migrationState && migrationState.sectionRosterMigrated === true
        ? managed.map(row => ({ name: row.name, section: row.section, group: row.group }))
        : SECTION_STUDENTS;
      const matches = sourceRows
        .map(row => ({ ...row, score: nameMatchScore(name, row.name) }))
        .filter(row => row.score >= 0.78)
        .sort((a, b) => b.score - a.score)
        .slice(0, 10)
        .map(({ score, ...row }) => ({ ...row, confidence: Math.round(score * 100) }));
      res.set("Cache-Control", "no-store");
      res.json({ ok: true, matches, total: sourceRows.length });
    } catch (e) { fail(res, e); }
  });

  // =============== استفسارات الطلاب والردود الخاصة ===============
  // يعتمد التحقق على رمز الطالب فقط، وتُؤخذ بياناته من قاعدة البيانات
  app.post("/api/study/inquiries", async (req, res) => {
    if (tooMany("inq" + (req.ip || "x"), 20, 600000)) return res.sendStatus(429);
    try {
      const b = req.body || {}, code = S(b.code, 20).replace(/\D/g, "");
      const message = S(b.message, 2000);
      need(code.length >= 4 && message.length >= 5, "اكتب الاستفسار بشكل أوضح");
      const student = await (await col("st_students")).findOne({ _id: code });
      if (!student) return res.sendStatus(404);
      const now = Date.now();
      const doc = { code, name: student.n, department: student.department || "", stage: student.stage || "", message, reply: "", createdAt: now, repliedAt: 0, seenAt: 0 };
      const result = await (await col("st_inquiries")).insertOne(doc);
      res.set("Cache-Control", "no-store"); res.json({ ok: true, id: String(result.insertedId) });
    } catch (e) { fail(res, e); }
  });
  app.get("/api/study/inquiries", async (req, res) => {
    try {
      const code = S(req.query.code, 20).replace(/\D/g, "");
      if (code.length < 4) return res.sendStatus(404);
      const student = await (await col("st_students")).findOne({ _id: code });
      if (!student) return res.sendStatus(404);
      const list = await (await col("st_inquiries")).find({ code }).sort({ createdAt: -1 }).limit(50).toArray();
      res.set("Cache-Control", "no-store");
      res.json(list.map(x => ({ id: String(x._id), message: x.message, reply: x.reply || "", createdAt: x.createdAt, repliedAt: x.repliedAt || 0, seenAt: x.seenAt || 0 })));
    } catch (e) { fail(res, e); }
  });
  app.post("/api/study/inquiries/seen", async (req, res) => {
    try {
      const b=req.body||{}, code=S(b.code,20).replace(/\D/g,""), id=oid(b.id);
      if (!id || code.length < 4) return res.sendStatus(404);
      const student=await (await col("st_students")).findOne({_id:code});
      if(!student) return res.sendStatus(404);
      await (await col("st_inquiries")).updateOne({ _id:id, code, reply:{ $ne:"" } }, { $set:{ seenAt:Date.now() } });
      res.json({ ok:true });
    } catch(e){ fail(res,e); }
  });

  // =============== رفع الملازم (المدير فقط) ===============
  const TYPES = {
    pdf: "application/pdf", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp",
    doc: "application/msword", docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ppt: "application/vnd.ms-powerpoint", pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation"
  };
  const MAGIC = {
    pdf: [0x25, 0x50, 0x44, 0x46], jpg: [0xff, 0xd8], jpeg: [0xff, 0xd8], png: [0x89, 0x50, 0x4e, 0x47], webp: [0x52, 0x49, 0x46, 0x46],
    doc: [0xd0, 0xcf], ppt: [0xd0, 0xcf], docx: [0x50, 0x4b], pptx: [0x50, 0x4b]
  };

  app.post("/api/study/upload", express.raw({ type: () => true, limit: "100mb" }), async (req, res) => {
    if (!adminOK(req, res)) return;
    try {
      let name, meta;
      try {
        name = S(decodeURIComponent(req.get("x-filename") || "ملف"), 160);
        meta = JSON.parse(decodeURIComponent(req.get("x-meta") || "{}"));
      } catch (e) { throw bad("بيانات الملف غير صحيحة"); }

      const ext = (name.split(".").pop() || "").toLowerCase();
      need(TYPES[ext], "نوع الملف غير مدعوم (PDF أو صورة أو Word أو PowerPoint)");
      const buf = Buffer.isBuffer(req.body) ? req.body : null;
      need(buf && buf.length > 0, "الملف فارغ");
      need(MAGIC[ext].every((b, i) => buf[i] === b), "محتوى الملف لا يطابق نوعه");

      const title = S(meta.title, 200) || name;
      const st = await settings();
      const grade = S(meta.grade, 80);
      need(!grade || st.grades[grade], "الصف غير صحيح");

      const id = new ObjectId();
      const files = await col("st_files");
      await files.insertOne({ _id: id, title, subject: S(meta.subject, 80), grade, name, type: TYPES[ext], size: buf.length, date: new Date() });
      try {
        if (buf.length > 15 * 1024 * 1024) {
          // GridFS stores large files in chunks, avoiding MongoDB's 16MB document limit.
          const bucket = new GridFSBucket(await db(), { bucketName: "st_file_uploads" });
          await new Promise((resolve, reject) => {
            const stream = bucket.openUploadStreamWithId(id, name, {
              contentType: TYPES[ext],
              metadata: { fileId: String(id) }
            });
            stream.once("error", reject);
            stream.once("finish", resolve);
            stream.end(buf);
          });
        } else {
          await (await col("st_blobs")).insertOne({ _id: id, data: new Binary(buf) });
        }
      } catch (e) {
        await files.deleteOne({ _id: id });
        throw e;
      }
      res.json({ ok: true, id: String(id) });
    } catch (e) { fail(res, e); }
  });

  // =============== إجراءات الإدارة ===============
  async function newCode(c) {
    for (let i = 0; i < 30; i++) {
      const code = String(Math.floor(1e9 + Math.random() * 9e9));
      if (!(await c.findOne({ _id: code }))) return code;
    }
    throw bad("تعذر توليد رمز جديد", 500);
  }

  async function remove(name, id, blobToo) {
    const _id = oid(id);
    need(_id, "معرّف غير صحيح");
    await (await col(name)).deleteOne({ _id });
    if (blobToo) {
      await (await col("st_blobs")).deleteOne({ _id });
      try {
        const bucket = new GridFSBucket(await db(), { bucketName: "st_file_uploads" });
        await bucket.delete(_id);
      } catch (e) {
        if (e.code !== "ENOENT") throw e;
      }
    }
    return { ok: true };
  }
  async function upsert(name, id, doc) {
    const c = await col(name);
    if (id) {
      const _id = oid(id);
      need(_id, "معرّف غير صحيح");
      await c.updateOne({ _id }, { $set: doc });
    } else {
      await c.insertOne({ ...doc, date: new Date() });
    }
    return { ok: true };
  }
  const validGrade = async (g) => { const st = await settings(); need(!g || st.grades[g], "الصف غير صحيح"); return g; };

  const BIOLOGY_LAB_QUESTIONS = [
    { q: "ما هو المجهر؟", options: ["جهاز لقياس الحرارة", "جهاز لتكبير الأجسام والتراكيب الدقيقة", "جهاز لوزن العينات", "جهاز لحفظ الشرائح"], answer: 1 },
    { q: "ما وظيفة العدسة العينية؟", options: ["النظر من خلالها لمشاهدة العينة", "تثبيت الشريحة", "تجميع الضوء", "تحريك المنضدة"], answer: 0 },
    { q: "ما درجات تكبير العدسات الشيئية المذكورة؟", options: ["2X و5X و20X", "4X و10X و40X و100X", "10X و20X فقط", "40X و200X"], answer: 1 },
    { q: "ما وظيفة المنضدة (Stage)؟", options: ["حمل المجهر", "وضع العينة المراد فحصها", "تغيير العدسات", "ضبط شدة الضوء"], answer: 1 },
    { q: "ما وظيفة المكثف (Condenser)؟", options: ["تجميع وتركيز أشعة الضوء على الشريحة", "تكبير الصورة وحده", "تثبيت العدسة العينية", "حمل المجهر"], answer: 0 },
    { q: "ما وظيفة القرص الدوار (Nose Piece)؟", options: ["تثبيت الشريحة", "تغيير العدسات الشيئية", "تشغيل الضوء", "تحريك القاعدة"], answer: 1 },
    { q: "مع أي عدسات يُستعمل الضابط الكبير حسب الملزمة؟", options: ["40X و100X", "10X و100X", "4X و10X", "100X فقط"], answer: 2 },
    { q: "ما وظيفة الضابط الصغير؟", options: ["توضيح الصورة بدقة", "حمل المجهر", "تثبيت الشريحة", "تجميع الضوء"], answer: 0 },
    { q: "ما وظيفة الضاغط (Clip)؟", options: ["تثبيت الشرائح على المنضدة", "تغيير التكبير", "إضاءة العينة", "حمل المجهر"], answer: 0 },
    { q: "كيف تُحسب قوة تكبير المجهر المركب؟", options: ["جمع تكبير العدستين", "طرح تكبير العدستين", "ضرب تكبير العينية في الشيئية", "قسمة تكبير الشيئية على العينية"], answer: 2 },
    { q: "إذا كانت العينية 10X والشيئية 40X، فما التكبير الكلي؟", options: ["40 مرة", "100 مرة", "400 مرة", "4000 مرة"], answer: 2 },
    { q: "ما وظيفة الذراع (Arm)؟", options: ["دعامة لحمل المجهر", "تثبيت الشريحة", "تركيز الضوء", "تغيير العدسة"], answer: 0 }
  ];
  app.get("/api/study/biology-lab", async (req, res) => {
    try {
      res.set("Cache-Control", "no-store");
      const studentId = String(req.query.studentId || "").slice(0, 80);
      if (studentId) {
        const old = await (await col("st_biology_lab_results")).findOne({ studentId });
        if (old) return res.json({ submitted: true, result: { studentName: old.studentName, score: old.score, total: old.total, percent: old.percent, review: old.review || [] } });
      }
      res.json({ title: "مختبر الأحياء", questions: BIOLOGY_LAB_QUESTIONS.map(({ q, options }) => ({ q, options })) });
    } catch (e) { fail(res, e); }
  });
  app.post("/api/study/biology-lab/submit", async (req, res) => {
    try {
      const body = req.body || {};
      const studentName = S(body.studentName, 100).replace(/\s+/g, " ").trim();
      const studentId = S(body.studentId, 80).trim();
      need(studentName.length >= 2, "اكتب اسم الطالب بشكل صحيح.");
      need(/^[a-zA-Z0-9_-]{12,80}$/.test(studentId), "تعذر التحقق من جلسة الامتحان. حدّث الصفحة.");
      const answers = body.answers || {};
      need(Object.keys(answers).length === BIOLOGY_LAB_QUESTIONS.length, "أجب عن جميع الأسئلة.");
      const total = BIOLOGY_LAB_QUESTIONS.length;
      const review = BIOLOGY_LAB_QUESTIONS.map((q, i) => ({
        question: q.q,
        options: q.options,
        selected: Number(answers[i]),
        correct: q.answer,
        isCorrect: Number(answers[i]) === q.answer,
        correctText: q.options[q.answer]
      }));
      const score = review.filter(x => x.isCorrect).length;
      const percent = Math.round(score / total * 100);
      const doc = { studentId, studentName, examName: "مختبر الأحياء", score, total, percent, review, submittedAt: new Date() };
      const c = await col("st_biology_lab_results");
      await c.updateOne({ studentId }, { $setOnInsert: doc }, { upsert: true });
      const saved = await c.findOne({ studentId });
      res.set("Cache-Control", "no-store").json({ ok: true, studentName: saved.studentName, score: saved.score, total: saved.total, percent: saved.percent, review: saved.review || review });
    } catch (e) { fail(res, e); }
  });


  // مختبر العضوية: أسئلة الأدوات والزجاجيات الظاهرة في ملزمة الطالب.
  const ORGANIC_LAB_QUESTIONS = [
    { q: "ما هي أنبوبة الاختبار (Test Tube)؟", options: ["أنبوبة أسطوانية مغلقة من أحد طرفيها وتستخدم في الكشوفات الكيميائية", "أنبوبة مدرجة لقياس أحجام السوائل", "أنبوبة مفتوحة من الطرفين", "أداة لترشيح السوائل"], answer: 0 },
    { q: "أي نوع من أنابيب الاختبار يتحمل درجات الحرارة العالية عند التسخين المباشر؟", options: ["الزجاج العادي", "البايركس (Pyrex)", "البلاستيك", "أنبوبة الاختبار المدرجة"], answer: 1 },
    { q: "ما وظيفة حامل أنابيب الاختبار (Test Tube Rack)؟", options: ["قياس درجة الحرارة", "حمل وتثبيت عدة أنابيب اختبار في وقت واحد", "ترشيح المحاليل", "تسخين السوائل مباشرة"], answer: 1 },
    { q: "ما استخدام الأنبوبة الشعرية (Capillary Tube)؟", options: ["قياس الكتل", "تعيين درجتي الانصهار والغليان للمركبات العضوية", "حفظ المحاليل", "فصل السوائل غير الممتزجة"], answer: 1 },
    { q: "بماذا تتميز أنبوبة الغليان (Boiling Tube)؟", options: ["أكبر من أنبوبة الاختبار وجدرانها رقيقة", "تحتوي على تدريجات دقيقة", "تستخدم للترشيح بالتفريغ", "تكون مفتوحة من الطرفين"], answer: 0 },
    { q: "ما وظيفة الأسطوانة المدرجة (Graduated Cylinder)؟", options: ["قياس حجم السوائل والمحاليل الكيميائية", "قياس درجة الانصهار", "تثبيت أنابيب الاختبار", "تسخين المواد الصلبة"], answer: 0 },
    { q: "كيف تتم قراءة حجم السائل في الأسطوانة المدرجة حسب الملزمة؟", options: ["من أعلى سطح السائل", "بمستوى النظر عند أسفل التقعر (قاع المينسكوس)", "من أسفل الأسطوانة", "من أي زاوية"], answer: 1 },
    { q: "ما وظيفة الحامل الثلاثي (Tripod)؟", options: ["حمل الدوارق والزجاجيات المختبرية أثناء تسخينها", "قياس حجم السوائل", "ترشيح البلورات", "حفظ العينات"], answer: 0 },
    { q: "مم يتكون حامل وماسك (Stand and Clamp)؟", options: ["عمود معدني وقاعدة معدنية وماسك", "قمع ودورق فقط", "أنبوبة زجاجية وسدادة", "أسطوانة مدرجة وقاعدة"], answer: 0 },
    { q: "ما وظيفة الحلقة المعدنية (Support Ring)؟", options: ["حمل الأقماع أو أقمـاع الفصل أثناء الترشيح أو الاستخلاص أو حمل الحاجات أثناء التسخين", "قياس درجة الحرارة", "تحديد حجم السائل", "حفظ المواد الكيميائية"], answer: 0 },
    { q: "ما الاستخدام الأساسي للقمع (Funnel)؟", options: ["نقل السوائل من دورق إلى آخر والمساعدة في عمليات الترشيح", "قياس درجات الحرارة", "تسخين المحاليل", "قياس الكتل"], answer: 0 },
    { q: "في أي عملية يستخدم قمع بوخنر (Buchner Funnel)؟", options: ["الترشيح السريع وترشيح البلورات الدقيقة", "التقطير التجزيئي", "قياس حجم السوائل", "تعيين درجة الغليان"], answer: 0 },
    { q: "بماذا يرتبط دورق بوخنر (Buchner Flask) عادةً؟", options: ["بمضخة لسحب الهواء من داخل الدورق لإحداث ضغط يساعد على سرعة الترشيح", "بميزان إلكتروني", "بمصدر ضوء", "بحامل ثلاثي فقط"], answer: 0 }
  ];
  // امتحان اللغة العربية
  const ARABIC_EXAM_QUESTIONS = [{"q": "يخاطب الشاعر في البيت الأول:", "o": ["أباه شداد", "عبلة", "أمه زبيبة", "قومه"], "a": 1}, {"q": "ما معنى «المنية»؟", "o": ["الموت", "الأمنية", "المعركة", "القوة"], "a": 0}, {"q": "ما معنى «كتيبة شهباء»؟", "o": ["جيش قليل العدد", "خيل سريعة الجري", "نار شديدة الحرارة", "جيش لامع كثير السلاح"], "a": 3}, {"q": "ما معنى «رداها»؟", "o": ["ثوبها ولباسها", "صوتها وضجيجها", "بأسها وشدتها", "سرعتها وخفتها"], "a": 2}, {"q": "ما معنى «بلظاها»؟", "o": ["بلمعان سيوفها", "بشدة لهبها وحرارتها", "بكثرة دخانها", "بارتفاع غبارها"], "a": 1}, {"q": "ما معنى «الكماة»؟", "o": ["الشجعان الأبطال", "الخيول الأصيلة", "الرماح الطويلة", "الرعاة"], "a": 0}, {"q": "ما معنى «الوغى»؟", "o": ["الصحراء", "الليل", "الخيمة", "المعركة"], "a": 3}, {"q": "ما معنى «بقناها»؟", "o": ["بسيوفها", "بسهامها", "برماحها", "بدروعها"], "a": 2}, {"q": "من هم «القابسون»؟", "o": ["الرامون بالسهام", "الآخذون للنار أو الضياء", "الهاربون من القتال", "حراس القبيلة"], "a": 1}, {"q": "ما معنى «نجيبة»؟", "o": ["الناقة الكريمة السريعة", "الفتاة الذكية", "الفرس البطيئة", "الراية العالية"], "a": 0}, {"q": "ما معنى «سابح»؟", "o": ["ماهر بالعوم", "كثير النوم", "ثقيل الحركة", "سريع الجري"], "a": 3}, {"q": "ما الغرض البارز في الأبيات؟", "o": ["الرثاء", "الهجاء", "الفخر ووصف شدة القتال", "المديح للملوك"], "a": 2}, {"q": "ما اسم أم عنترة؟", "o": ["عبلة", "زبيبة", "خولة", "ليلى"], "a": 1}, {"q": "في أي حرب شارك عنترة؟", "o": ["داحس والغبراء", "البسوس", "الفجار", "بعاث"], "a": 0}, {"q": "بماذا لقب عنترة؟", "o": ["الملك الضليل", "ذي القروح", "النابغة", "أبي الفوارس"], "a": 3}];
  app.get("/api/study/arabic-exam", async (req, res) => {
    try {
      res.set("Cache-Control", "no-store");
      const studentId = String(req.query.studentId || "").slice(0, 80);
      if (studentId) {
        const old = await (await col("st_arabic_exam_results")).findOne({ studentId });
        if (old) return res.json({ submitted: true, result: { studentName: old.studentName, score: old.score, total: old.total, percent: old.percent } });
      }
      res.json({ questions: ARABIC_EXAM_QUESTIONS.map(({ q, o }) => ({ q, o })) });
    } catch (e) { fail(res, e); }
  });
  app.post("/api/study/arabic-exam/submit", async (req, res) => {
    try {
      const body = req.body || {};
      const studentName = S(body.studentName, 100).replace(/\s+/g, " ").trim();
      const studentId = S(body.studentId, 80).trim();
      need(studentName.length >= 2, "اكتب اسم الطالب بشكل صحيح.");
      need(/^[a-zA-Z0-9_-]{12,80}$/.test(studentId), "حدّث الصفحة وحاول مرة ثانية.");
      const answers = body.answers || {};
      const total = ARABIC_EXAM_QUESTIONS.length;
      need(Object.keys(answers).length === total, "أجب عن جميع الأسئلة.");
      const score = ARABIC_EXAM_QUESTIONS.filter((q, i) => Number(answers[i]) === q.a).length;
      const percent = Math.round(score / total * 100);
      const c = await col("st_arabic_exam_results");
      await c.updateOne({ studentId }, { $setOnInsert: { studentId, studentName, score, total, percent, submittedAt: new Date() } }, { upsert: true });
      const saved = await c.findOne({ studentId });
      res.set("Cache-Control", "no-store").json({ studentName: saved.studentName, score: saved.score, total: saved.total, percent: saved.percent });
    } catch (e) { fail(res, e); }
  });

  app.get("/api/study/organic-lab", async (req, res) => {
    try {
      res.set("Cache-Control", "no-store");
      const studentId = String(req.query.studentId || "").slice(0, 80);
      if (studentId) {
        const old = await (await col("st_organic_lab_results")).findOne({ studentId });
        if (old) return res.json({ submitted: true, result: { studentName: old.studentName, score: old.score, total: old.total, percent: old.percent, review: old.review || [] } });
      }
      res.json({ title: "مختبر العضوية", questions: ORGANIC_LAB_QUESTIONS.map(({ q, options }) => ({ q, options })) });
    } catch (e) { fail(res, e); }
  });
  app.post("/api/study/organic-lab/submit", async (req, res) => {
    try {
      const body = req.body || {};
      const studentName = S(body.studentName, 100).replace(/\s+/g, " ").trim();
      const studentId = S(body.studentId, 80).trim();
      need(studentName.length >= 2, "اكتب اسم الطالب بشكل صحيح.");
      need(/^[a-zA-Z0-9_-]{12,80}$/.test(studentId), "تعذر التحقق من جلسة الامتحان. حدّث الصفحة.");
      const answers = body.answers || {};
      need(Object.keys(answers).length === ORGANIC_LAB_QUESTIONS.length, "أجب عن جميع الأسئلة.");
      const total = ORGANIC_LAB_QUESTIONS.length;
      const review = ORGANIC_LAB_QUESTIONS.map((q, i) => ({ question: q.q, options: q.options, selected: Number(answers[i]), correct: q.answer, isCorrect: Number(answers[i]) === q.answer, correctText: q.options[q.answer] }));
      const score = review.filter(x => x.isCorrect).length;
      const percent = Math.round(score / total * 100);
      const doc = { studentId, studentName, examName: "مختبر العضوية", score, total, percent, review, submittedAt: new Date() };
      const c = await col("st_organic_lab_results");
      await c.updateOne({ studentId }, { $setOnInsert: doc }, { upsert: true });
      const saved = await c.findOne({ studentId });
      res.set("Cache-Control", "no-store").json({ ok: true, studentName: saved.studentName, score: saved.score, total: saved.total, percent: saved.percent, review: saved.review || review });
    } catch (e) { fail(res, e); }
  });

  const A = {
    check: async () => ({ ok: true }),
    "biology-lab.results": async () => (await col("st_biology_lab_results")).find({}).sort({ submittedAt: -1 }).limit(3000).toArray(),
    "arabic-exam.results": async () => (await col("st_arabic_exam_results")).find({}).sort({ submittedAt: -1 }).limit(3000).toArray(),
    "organic-lab.results": async () => (await col("st_organic_lab_results")).find({}).sort({ submittedAt: -1 }).limit(3000).toArray(),
    "registrations.list": async () => {
      const database = await db();
      const [manual, google] = await Promise.all([
        database.collection("manual_accounts").find({}, { projection: { name: 1, department: 1, stage: 1, createdAt: 1 } }).sort({ createdAt: -1 }).limit(2000).toArray(),
        database.collection("google_accounts").find({}, { projection: { name: 1, email: 1, picture: 1, studentProfile: 1, createdAt: 1, updatedAt: 1 } }).sort({ createdAt: -1 }).limit(2000).toArray()
      ]);
      return [
        ...manual.map(x => ({ id: String(x._id), name: x.name || "بدون اسم", department: x.department || "", stage: x.stage || "", email: "", provider: "بدون Google", createdAt: x.createdAt || null })),
        ...google.map(x => ({ id: String(x._id), name: (x.studentProfile && x.studentProfile.name) || x.name || "بدون اسم", department: (x.studentProfile && x.studentProfile.department) || "", stage: (x.studentProfile && x.studentProfile.stage) || "", email: x.email || "", provider: "Google", createdAt: x.createdAt || x.updatedAt || null }))
      ].sort((a,b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    },
    "representative-vote.get": async () => voteConfig(),
    "representative-vote.manage": async (b) => {
      const incoming = Array.isArray(b.candidates) ? b.candidates : [];
      need(incoming.length >= 1 && incoming.length <= 30, "أضف مرشحاً واحداً على الأقل (الحد الأعلى 30)");
      const names = incoming.map(x => S(x && x.name, 60).replace(/\s+/g, " ").trim());
      need(names.every(n => n.length >= 2), "اكتب اسم كل مرشح بشكل صحيح");
      need(new Set(names.map(n => n.toLocaleLowerCase())).size === names.length, "توجد أسماء مكررة");
      const counts = {};
      incoming.forEach((x, i) => {
        const n = names[i], count = Number(x.count);
        need(Number.isSafeInteger(count) && count >= 0 && count <= 10000000, "عدد أصوات غير صحيح للمرشح: " + n);
        counts[n] = count;
      });
      await (await col("st_representative_vote_counts")).updateOne({ _id: "main" }, { $set: { candidates: names, counts, updatedAt: Date.now() } }, { upsert: true });
      return { ok: true, candidates: names, counts };
    },

    "attendance.create": async (b) => {
      const title = S(b.title, 100).replace(/\s+/g, " ");
      need(title.length >= 2, "اكتب اسم المحاضرة أو الدرس");
      const token = crypto.randomBytes(32).toString("hex");
      const doc = { _id: token, title, active: true, cycle: 1, createdAt: Date.now() };
      await (await col("st_attendance_sessions")).insertOne(doc);
      return { ok: true, session: { token, title, active: true, createdAt: doc.createdAt, count: 0, names: [] } };
    },
    "attendance.list": async () => {
      const sessions = await (await col("st_attendance_sessions")).find({}).sort({ createdAt: -1 }).limit(100).toArray();
      const records = await col("st_attendance_records");
      const out = [];
      for (const x of sessions) {
        const rows = await records.find({ sessionId: x._id }).sort({ createdAt: 1 }).limit(3000).toArray();
        out.push({ token: x._id, title: x.title, active: !!x.active, cycle: Number(x.cycle || 1), createdAt: x.createdAt, count: rows.length, names: rows.map(r => ({ name: r.name, department: r.department || "", stage: r.stage || "", at: r.capturedAt || r.createdAt, cycle: Number(r.cycle || 1) })) });
      }
      return out;
    },
    "attendance.close": async (b) => {
      const token = S(b.token, 100).replace(/[^a-f0-9]/gi, "");
      need(token.length >= 40, "رمز غير صحيح");
      await (await col("st_attendance_sessions")).updateOne({ _id: token }, { $set: { active: false, closedAt: Date.now() } });
      return { ok: true };
    },
    "attendance.reopen": async (b) => {
      const token = S(b.token, 100).replace(/[^a-f0-9]/gi, "");
      need(token.length >= 40, "رمز غير صحيح");
      const result = await (await col("st_attendance_sessions")).updateOne({ _id: token }, { $set: { active: true, reopenedAt: Date.now() }, $inc: { cycle: 1 }, $unset: { closedAt: "" } });
      need(result.matchedCount > 0, "جلسة الحضور غير موجودة");
      return { ok: true };
    },

    // =============== إدارة الشعب والمجاميع ===============
    "sections.list": async (b) => {
      const roster = await col("st_section_students");
      // ترحيل القائمة القديمة مرة واحدة إلى قاعدة البيانات حتى تصبح قابلة للإدارة.
      const settingsCol = await col("st_settings");
      const migrationState = await settingsCol.findOne({ _id: "main" });
      if (!migrationState || migrationState.sectionRosterMigrated !== true) {
        if (await roster.countDocuments({}) === 0 && Array.isArray(SECTION_STUDENTS) && SECTION_STUDENTS.length) {
          await roster.insertMany(SECTION_STUDENTS.map(row => ({
            name: S(row.name, 140), section: S(row.section, 40), group: S(row.group, 40),
            createdAt: new Date(), updatedAt: new Date(), migrated: true
          })), { ordered: false });
        }
        await settingsCol.updateOne({ _id: "main" }, { $set: { sectionRosterMigrated: true } }, { upsert: true });
      }
      const q = normArabicName(S(b.search, 120));
      const section = S(b.section, 40), group = S(b.group, 40);
      const filter = {};
      if (section) filter.section = section;
      if (group) filter.group = group;
      let rows = await (await col("st_section_students")).find(filter).sort({ name: 1 }).limit(10000).toArray();
      if (q) rows = rows.filter(row => normArabicName(row.name).includes(q));
      return rows.map(row => ({ id: String(row._id), name: row.name, section: row.section, group: row.group }));
    },
    "sections.save": async (b) => {
      const name = S(b.name, 140).replace(/\s+/g, " ").trim();
      const section = S(b.section, 40), group = S(b.group, 40);
      need(name.split(" ").filter(Boolean).length >= 2, "اكتب اسم الطالب بشكل صحيح");
      need(section.length > 0 && group.length > 0, "حدد الشعبة والمجموعة");
      const c = await col("st_section_students");
      if (b.id) {
        const _id = oid(b.id); need(_id, "معرّف الطالب غير صحيح");
        const r = await c.updateOne({ _id }, { $set: { name, section, group, updatedAt: new Date() } });
        need(r.matchedCount, "لم يتم العثور على الطالب");
        return { ok: true, id: String(_id) };
      }
      const existingRows = await c.find({}, { projection: { name: 1 } }).limit(10000).toArray();
      const existing = existingRows.find(row => normArabicName(row.name) === normArabicName(name));
      if (existing) return { ok: false, error: "هذا الاسم موجود مسبقاً. استخدم التعديل لتغيير بياناته." };
      const r = await c.insertOne({ name, section, group, createdAt: new Date(), updatedAt: new Date() });
      return { ok: true, id: String(r.insertedId) };
    },
    "sections.delete": async (b) => {
      const _id = oid(b.id); need(_id, "معرّف الطالب غير صحيح");
      const r = await (await col("st_section_students")).deleteOne({ _id });
      need(r.deletedCount, "لم يتم العثور على الطالب");
      return { ok: true };
    },

    "settings.get": async () => settings(),
    "settings.save": async (b) => {
      const set = {};
      if (b.grades) {
        const g = {};
        const names = Object.keys(b.grades).slice(0, 30);
        for (const k of names) {
          const n = S(k, 80);
          const subs = (Array.isArray(b.grades[k]) ? b.grades[k] : []).map((x) => S(x, 80)).filter(Boolean).slice(0, 30);
          if (n && subs.length) g[n] = subs;
        }
        need(Object.keys(g).length, "أضف صفاً واحداً على الأقل");
        set.grades = g;
      }
      if (b.examNames) set.examNames = (Array.isArray(b.examNames) ? b.examNames : []).map((x) => S(x, 80)).filter(Boolean).slice(0, 12);
      if (b.exams) set.exams = (Array.isArray(b.exams) ? b.exams : []).filter((e) => e && S(e.n, 80) && isDate(e.d)).map((e) => ({ n: S(e.n, 80), d: String(e.d) })).slice(0, 20);
      await (await col("st_settings")).updateOne({ _id: "main" }, { $set: set }, { upsert: true });
      return { ok: true };
    },

    "students.list": async () =>
      (await (await col("st_students")).find({}).sort({ n: 1 }).limit(3000).toArray()).map((s) => ({ code: s._id, n: s.n, g: s.g, department: s.department || "", stage: s.stage || "", x: s.x || {}, ab: s.ab || [] })),

    "students.save": async (b) => {
      const st = await settings();
      const n = S(b.n, 120).replace(/\s+/g, " ").trim();
      need(n.split(" ").filter(Boolean).length >= 3, "اكتب الاسم الثلاثي للطالب");
      const department = S(b.department, 40);
      const stage = S(b.stage, 20);
      need(["الكيمياء", "الفيزياء", "الرياضيات", "الأحياء", "الحاسوب"].includes(department), "اختر القسم");
      need(["مرحلة 1", "مرحلة 2", "مرحلة 3", "مرحلة 4"].includes(stage), "اختر المرحلة");
      const g = S(b.g, 80);
      need(st.grades[g], "اختر الصف");
      const x = {};
      for (const [k, v] of Object.entries(b.x || {})) {
        if (!/^\d{1,2}$/.test(k) || !Array.isArray(v) || !v.length) continue;
        need(v.length <= 20 && v.every((m) => typeof m === "number" && m >= 0 && m <= 100), "درجات غير صحيحة (من 0 إلى 100)");
        x[k] = v;
      }
      const ab = (Array.isArray(b.ab) ? b.ab : []).map(String).filter(isDate).slice(0, 300);
      const c = await col("st_students");
      let code = S(b.code, 20).replace(/\D/g, "");
      if (!code) code = await newCode(c);
      else {
        need(code.length >= 6, "الرمز قصير (6 أرقام على الأقل)");
        const existing = await c.findOne({ _id: code });
        // عند التعديل نسمح بإعادة إنشاء السجل بنفس الرمز إذا كان السجل غير موجود
        // (مثلاً بعد استيراد/ترحيل البيانات)، مع الحفاظ على الرمز نفسه.
        if (!b.editing) need(!existing, "هذا الرمز مستخدم لطالب آخر، اختر رمزاً مختلفاً");
      }
      await c.updateOne({ _id: code }, { $set: { n, g, department, stage, x, ab, updatedAt: new Date() } }, { upsert: true });
      return { ok: true, code };
    },

    "students.bulk": async (b) => {
      const st = await settings();
      const g = S(b.g, 80);
      need(st.grades[g], "اختر الصف");
      const department = S(b.department, 40);
      const stage = S(b.stage, 20);
      need(["الكيمياء", "الفيزياء", "الرياضيات", "الأحياء", "الحاسوب"].includes(department), "اختر القسم");
      need(["مرحلة 1", "مرحلة 2", "مرحلة 3", "مرحلة 4"].includes(stage), "اختر المرحلة");
      const names = (Array.isArray(b.names) ? b.names : []).map((x) => S(x, 120).replace(/\s+/g, " ").trim()).filter((x) => x.split(" ").length >= 3).slice(0, 500);
      need(names.length, "اكتب الأسماء الثلاثية للطلاب، اسماً في كل سطر");
      need(names.length, "اكتب اسماً واحداً على الأقل");
      const c = await col("st_students");
      const out = [];
      for (const n of names) {
        const code = await newCode(c);
        await c.insertOne({ _id: code, n, g, department, stage, x: {}, ab: [], updatedAt: new Date() });
        out.push({ code, n });
      }
      return { ok: true, list: out };
    },

    "students.delete": async (b) => {
      await (await col("st_students")).deleteOne({ _id: S(b.code, 20) });
      return { ok: true };
    },

    "inquiries.list": async () => (await (await col("st_inquiries")).find({}).sort({ createdAt: -1 }).limit(500).toArray()).map(x => ({ id:String(x._id), code:x.code, name:x.name, department:x.department, stage:x.stage, message:x.message, reply:x.reply||"", createdAt:x.createdAt, repliedAt:x.repliedAt||0 })),
    "inquiries.reply": async (b) => {
      const _id=oid(b.id), reply=S(b.reply,2000);
      need(_id && reply.length >= 2, "اكتب الرد بشكل صحيح");
      const r=await (await col("st_inquiries")).updateOne({ _id }, { $set:{ reply, repliedAt:Date.now(), seenAt:0 } });
      need(r.matchedCount, "لم يتم العثور على الاستفسار");
      return { ok:true };
    },
    "account-deletions.list": async () => (await (await col("st_account_deletion_requests")).find({}).sort({ createdAt: -1 }).limit(300).toArray()).map(x => ({ id:String(x._id), name:x.name, school:x.school, code:x.code || "", status:x.status, createdAt:x.createdAt })),
    "what-happens.list": async () => (await (await col("st_what_happens")).find({}).sort({ createdAt: -1 }).limit(500).toArray()).map(x => ({ id:String(x._id), studentName:x.studentName || "اسم غير متوفر (سؤال سابق)", school:x.school || "", grade:x.grade || "", department:x.department || "", stage:x.stage || "", question:x.question || "", answer:x.answer || "", createdAt:x.createdAt || 0 })),

    "files.list": async () => (await (await col("st_files")).find({}).sort({ date: -1 }).limit(500).toArray()).map(fileOut),
    "files.link.save": async (b) => {
      const title = S(b.title, 200);
      const url = S(b.url, 1000);
      need(title, "عنوان الملزمة مطلوب");
      need(/^https?:\/\//i.test(url), "الرابط يجب أن يبدأ بـ https:// أو http://");
      let parsed;
      try { parsed = new URL(url); } catch (_) { throw bad("الرابط غير صحيح"); }
      need(["http:", "https:"].includes(parsed.protocol), "نوع الرابط غير مسموح");
      const st = await settings();
      const grade = S(b.grade, 80);
      need(!grade || st.grades[grade], "الصف غير صحيح");
      const id = new ObjectId();
      await (await col("st_files")).insertOne({
        _id: id, title, subject: S(b.subject, 80), grade,
        name: title, type: "link", source: "link", url,
        size: 0, date: new Date()
      });
      return { ok: true, id: String(id) };
    },
    "files.delete": async (b) => remove("st_files", b.id, true),

    "videos.list": async () => (await (await col("st_videos")).find({}).sort({ date: -1 }).limit(500).toArray()).map(videoOut),
    "videos.save": async (b) => {
      const url = S(b.url, 500);
      need(/^https?:\/\//i.test(url), "رابط الفيديو يجب أن يبدأ بـ https://");
      const title = S(b.title, 200);
      need(title, "عنوان المحاضرة مطلوب");
      const cover = b.cover && oid(b.cover) ? String(b.cover) : "";
      return upsert("st_videos", b.id, { title, url, subject: S(b.subject, 80), grade: await validGrade(S(b.grade, 80)), desc: S(b.desc, 1000), cover });
    },
    "videos.delete": async (b) => remove("st_videos", b.id),

    "questions.list": async () => (await (await col("st_questions")).find({}).sort({ date: -1 }).limit(3000).toArray()).map(qOut),
    "questions.save": async (b) => {
      const q = S(b.q, 600), a = S(b.a, 400);
      const o = (Array.isArray(b.o) ? b.o : []).map((x) => S(x, 400));
      need(q && a, "السؤال والجواب الصحيح مطلوبان");
      need(o.length === 3 && o.every(Boolean), "أدخل ثلاثة خيارات خاطئة");
      const subject = S(b.subject, 80), chapter = S(b.chapter, 80);
      need(subject && chapter, "المادة والفصل مطلوبان");
      return upsert("st_questions", b.id, { q, a, o, subject, chapter, grade: await validGrade(S(b.grade, 80)) });
    },
    "questions.delete": async (b) => remove("st_questions", b.id),

    "news.list": async () => (await (await col("st_news")).find({}).sort({ date: -1 }).limit(100).toArray()).map((n) => ({ id: String(n._id), title: n.title, text: n.text || "", image: n.image || "" })),
    "news.save": async (b) => {
      const title = S(b.title, 200);
      need(title, "عنوان الإعلان مطلوب");
      return upsert("st_news", b.id, { title, text: S(b.text, 2000), image: b.image && oid(b.image) ? String(b.image) : "" });
    },
    "news.delete": async (b) => remove("st_news", b.id),

    // امتحانات ورقية (يضيفها الأدمن يدوياً — الذكاء الاصطناعي يصحّح فقط)
    "paper.list": async () =>
      (await (await col("st_paper")).find({}).sort({ date: -1 }).limit(200).toArray()).map((p) => ({
        id: String(p._id),
        grade: p.grade || "",
        subject: p.subject || "",
        questions: (Array.isArray(p.questions) ? p.questions : []).map((item) => {
          if (item && typeof item === "object") {
            return { q: String(item.q || "").trim(), a: String(item.a || "").trim() };
          }
          return { q: String(item || "").trim(), a: "" };
        }),
        date: p.date
      })),
    "paper.save": async (b) => {
      // الامتحانات الورقية التي ينشئها المشرف عامة وتظهر لجميع الصفوف.
      const grade = "";
      const subject = S(b.subject, 80);
      need(subject, "المادة مطلوبة");
      const questions = (Array.isArray(b.questions) ? b.questions : [])
        .map((item) => {
          if (item && typeof item === "object") {
            return { q: S(item.q, 800), a: S(item.a, 800) };
          }
          return { q: S(item, 800), a: "" };
        })
        .filter((item) => item.q)
        .slice(0, 20);
      need(questions.length >= 1, "أضف سؤالاً واحداً على الأقل");
      need(questions.every((item) => item.a), "اكتب الجواب الصحيح لكل سؤال");
      return upsert("st_paper", b.id, { grade, subject, questions });
    },
    "paper.delete": async (b) => remove("st_paper", b.id),

    // نشاط الطلاب على المنصة (اسم، محافظة، صف، نتائج)
    "activity.list": async () => {
      const rows = await (await col("st_activity")).find({}).sort({ updatedAt: -1 }).limit(500).toArray();
      return rows.map((r) => ({
        id: String(r._id),
        name: r.name || "",
        profilePhoto: r.profilePhoto || "",
        school: r.school || "",
        province: r.province || "",
        grade: r.grade || "",
        sessions: Array.isArray(r.sessions) ? r.sessions.slice(-40) : [],
        sessionCount: Array.isArray(r.sessions) ? r.sessions.length : 0,
        lastScore: r.lastScore || null,
        lastSubject: r.lastSubject || "",
        lastType: r.lastType || "",
        updatedAt: r.updatedAt || null,
        createdAt: r.createdAt || null
      }));
    },
    "activity.delete": async (b) => {
      const id = S(b.id, 80);
      need(id, "معرّف مطلوب");
      await (await col("st_activity")).deleteOne({ _id: id });
      return { ok: true };
    },
    "activity.clear": async () => {
      await (await col("st_activity")).deleteMany({});
      return { ok: true };
    },
    "chat.users": async () =>
      (await (await col("st_chat_users")).find({}).sort({ createdAt: -1 }).limit(500).toArray()).map((u) => ({
        username: u.username,
        display: u.display || u.username,
        grade: u.grade || "",
        province: u.province || "",
        verified: !!u.verified,
        createdAt: u.createdAt || null
      })),
    "chat.deleteUser": async (b) => {
      const username = String(b.username || "").trim().toLowerCase();
      need(username, "يوزر مطلوب");
      await (await col("st_chat_users")).deleteOne({ username });
      return { ok: true };
    },
    "chat.verify": async (b) => {
      const username = String(b.username || "").trim().toLowerCase();
      need(username, "يوزر مطلوب");
      const verified = b.verified !== false;
      await (await col("st_chat_users")).updateOne({ username }, { $set: { verified } });
      return { ok: true, username, verified };
    }
  };


  // ===================== الامتحانات الورقية (AI) =====================
  // يدعم OpenRouter (الأولوية) ثم Gemini ثم OpenAI.
  // OpenRouter: ضع OPENROUTER_API_KEY في إعدادات السيرفر
  // موديل افتراضي سريع ويدعم الصور: google/gemini-2.5-flash-lite (يمكن تغييره بـ OPENROUTER_MODEL)
  async function callAI(messages, maxTokens = 2000) {
    const openrouterKey = process.env.OPENROUTER_API_KEY;
    const geminiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
    const openaiKey = process.env.OPENAI_API_KEY;

    if (openrouterKey) {
      return callOpenRouter(messages, maxTokens, openrouterKey);
    }
    if (geminiKey) {
      return callGemini(messages, maxTokens, geminiKey);
    }
    if (openaiKey) {
      return callOpenAI(messages, maxTokens, openaiKey);
    }
    throw bad("خدمة الذكاء الاصطناعي غير مفعّلة. أضف OPENROUTER_API_KEY (مفضّل) أو GEMINI_API_KEY أو OPENAI_API_KEY في إعدادات السيرفر.", 503);
  }

  async function callOpenRouter(messages, maxTokens, key) {
    // يمكن اختيار موديل ثابت من Render عبر OPENROUTER_MODEL؛ الافتراضي مجاني ومتعدد الوسائط.
    const model = process.env.OPENROUTER_MODEL || "google/gemini-2.5-flash-lite";
    let r;
    try {
      r = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        headers: {
          "Authorization": "Bearer " + key,
          "Content-Type": "application/json",
          "HTTP-Referer": process.env.OPENROUTER_SITE_URL || "https://darsi.app",
          "X-Title": process.env.OPENROUTER_APP_NAME || "Darsi"
        },
        body: JSON.stringify({ model, messages, max_tokens: maxTokens, temperature: 0.35 })
      });
    } catch (networkError) {
      console.error("OpenRouter network error:", networkError && networkError.message);
      throw bad("تعذر الوصول إلى OpenRouter. تحقق من اتصال الخادم وحاول مرة ثانية.", 502);
    }
    if (!r.ok) {
      const t = await r.text().catch(() => "");
      console.error("OpenRouter error:", r.status, t.slice(0, 700));
      let detail = "تعذر تنفيذ طلب الذكاء الاصطناعي.";
      let parsed = {}; try { parsed = JSON.parse(t); } catch (_) {}
      const msg = String(parsed && parsed.error && (parsed.error.message || parsed.error.metadata && parsed.error.metadata.raw) || "").toLowerCase();
      if (r.status === 401 || r.status === 403) detail = "مفتاح OpenRouter غير صحيح أو لا يملك صلاحية الاستخدام. راجع OPENROUTER_API_KEY في Render.";
      else if (r.status === 402 || /credit|balance|payment|fund/.test(msg)) detail = "رصيد OpenRouter غير كافٍ لهذا الموديل. اختر موديل مجاني متاحاً أو راجع رصيد الحساب.";
      else if (r.status === 429) detail = "وصلت إلى حد الطلبات للموديل. انتظر قليلاً أو تحقق من حدود OpenRouter.";
      else if (r.status === 404 || /no endpoints|model.*not found/.test(msg)) detail = "الموديل المحدد غير متاح أو لا يدعم نوع الطلب. راجع OPENROUTER_MODEL.";
      else if (/image|vision|modality/.test(msg)) detail = "الموديل المحدد لا يدعم تحليل الصور. اختر موديلاً يقبل image ضمن input modalities.";
      throw bad(detail, r.status === 429 ? 429 : 502);
    }
    const j = await r.json();
    const message = j.choices && j.choices[0] && j.choices[0].message;
    const content = message && message.content;
    if (Array.isArray(content)) return content.map(x => x && (x.text || "")).join("").trim();
    return typeof content === "string" ? content : "";
  }

  // مدرس محادثة: لا نخزن سجل المحادثة أو الصور في قاعدة البيانات.
  app.post("/api/study/ai/chat", async (req, res) => {
    if (tooMany("ai-chat:" + (req.ip || "x"), 15, 5 * 60 * 1000)) {
      return res.status(429).json({ error: "وصلت للحد المؤقت من الأسئلة. انتظر قليلاً ثم حاول." });
    }
    try {
      const message = S(req.body && req.body.message, 3000);
      const grade = S(req.body && req.body.grade, 100);
      const subject = S(req.body && req.body.subject, 100);
      const history = Array.isArray(req.body && req.body.history) ? req.body.history.slice(-8) : [];
      need(message.length >= 2, "اكتب سؤالك حتى أقدر أساعدك.");
      const safeHistory = history.map(m => ({
        role: m && m.role === "assistant" ? "assistant" : "user",
        content: S(m && m.content, 1200)
      })).filter(m => m.content);
      const system = `أنت مدرس مساعد لمنصة دَرسي العراقية. اشرح للطالب بعربية واضحة ولهجة عراقية بيضاء خفيفة، وبمستوى الصف المحدد. المادة: ${subject || "غير محددة"}. الصف: ${grade || "غير محدد"}. ابدأ بالجواب مباشرة، ثم وضح الفكرة بخطوات قصيرة وأمثلة عند الحاجة. لا تخترع معلومات أو تنسب إجابة إلى كتاب وزاري دون نص موثوق. إذا كان السؤال ناقصاً اطلب توضيحاً. لا تطلب بيانات شخصية من الطالب. إذا كان الموضوع خارج الدراسة، أجب باختصار وأعد توجيهه للتعلم.`;
      const answer = await callAI([{ role: "system", content: system }, ...safeHistory, { role: "user", content: message }], 1200);
      need(answer && answer.trim().length > 1, "لم يصل رد من المدرس الذكي. حاول مرة ثانية.");
      res.set("Cache-Control", "no-store");
      res.json({ ok: true, answer: answer.trim().slice(0, 6000) });
    } catch (e) { fail(res, e); }
  });

  async function callGemini(messages, maxTokens, key) {
    // تحويل صيغة OpenAI إلى صيغة Gemini
    const systemParts = [];
    const contents = [];
    for (const m of messages) {
      if (m.role === "system") {
        systemParts.push(typeof m.content === "string" ? m.content : "");
        continue;
      }
      const role = m.role === "assistant" ? "model" : "user";
      const parts = [];
      if (typeof m.content === "string") {
        parts.push({ text: m.content });
      } else if (Array.isArray(m.content)) {
        for (const p of m.content) {
          if (p.type === "text") parts.push({ text: p.text });
          else if (p.type === "image_url" && p.image_url && p.image_url.url) {
            const url = p.image_url.url;
            const m2 = /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(url);
            if (m2) {
              parts.push({ inline_data: { mime_type: m2[1] === "image/jpg" ? "image/jpeg" : m2[1], data: m2[2] } });
            }
          }
        }
      }
      if (parts.length) contents.push({ role, parts });
    }

    const model = process.env.GEMINI_MODEL || "gemini-2.0-flash";
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`;
    const body = {
      contents,
      generationConfig: { temperature: 0.4, maxOutputTokens: maxTokens }
    };
    if (systemParts.length) {
      body.systemInstruction = { parts: [{ text: systemParts.join("\n") }] };
    }

    const r = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    });
    if (!r.ok) {
      const t = await r.text().catch(() => "");
      console.error("Gemini error:", r.status, t.slice(0, 400));
      throw bad("تعذر الاتصال بخدمة الذكاء الاصطناعي حالياً، حاول لاحقاً.", 502);
    }
    const j = await r.json();
    const parts = j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts;
    return (parts && parts.map(p => p.text || "").join("")) || "";
  }

  async function callOpenAI(messages, maxTokens, key) {
    const r = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": "Bearer " + key,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL || "gpt-4o",
        messages,
        max_tokens: maxTokens,
        temperature: 0.4
      })
    });
    if (!r.ok) {
      const t = await r.text().catch(() => "");
      console.error("OpenAI error:", r.status, t.slice(0, 300));
      throw bad("تعذر الاتصال بخدمة الذكاء الاصطناعي حالياً، حاول لاحقاً.", 502);
    }
    const j = await r.json();
    return (j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content) || "";
  }

  // ===================== ماذا يحصل عند؟ — شرح الظواهر والتفاعلات بأمان =====================
  async function saveWhatHappensLog(question, answer, student) {
    try {
      const who = student || {};
      await (await col("st_what_happens")).insertOne({
        question: S(question, 1200), answer: S(answer, 2200),
        studentName: S(who.name, 100), school: S(who.school, 120), grade: S(who.grade, 100),
        department: S(who.department, 60), stage: S(who.stage, 40), createdAt: Date.now()
      });
    } catch (e) { console.error("What-happens log error:", e && e.message); }
  }

  app.post("/api/study/what-happens", async (req, res) => {
    const ip = req.ip || "x";
    if (tooMany("what-happens:" + ip, 10, 5 * 60 * 1000)) {
      return res.status(429).json({ error: "وصلت للحد المؤقت من الأسئلة. انتظر قليلاً ثم حاول." });
    }
    try {
      const question = S(req.body && req.body.question, 1200);
      const student = req.body && req.body.student || {};
      let studentName = S(student.name, 100);
      let school = S(student.school, 120);
      let grade = S(student.grade, 100);
      let department = S(student.department, 60);
      let stage = S(student.stage, 40);
      // إذا دخل الطالب برمز نتيجتي، نأخذ اسمه وقسمه من سجل الطلاب في قاعدة البيانات.
      const studentCode = S(student.studentCode, 20).replace(/\D/g, "");
      if (studentCode.length >= 6) {
        const registered = await (await col("st_students")).findOne({ _id: studentCode });
        if (registered) {
          studentName = S(registered.n, 100);
          school = S(registered.department, 120) || school;
          grade = S(registered.g, 100) || grade;
          department = S(registered.department, 60) || department;
          stage = S(registered.stage, 40) || stage;
        }
      }
      need(studentName.length >= 2 && school.length >= 2 && grade.length >= 1, "أكمل ملفك الدراسي في المنصة أولاً حتى نربط السؤال باسمك.");
      need(question.length >= 4, "اكتب سؤالك العلمي أولاً.");

      // إجابات علمية فورية للأسئلة الشائعة لتجنب انتظار خدمة الذكاء الاصطناعي.
      const q = question.replace(/[؟?!.،,]/g, " ").replace(/\s+/g, " ").trim();
      let quickAnswer = "";
      if (/(ماء.*زيت|زيت.*ماء)/i.test(q)) {
        quickAnswer = "الشرح العلمي: الماء والزيت لا يمتزجان امتزاجاً حقيقياً لأن طبيعة جزيئاتهما مختلفة. عند تركهما معاً ينفصلان إلى طبقتين، ويطفو الزيت غالباً فوق الماء لأنه أقل كثافة منه. النتيجة: يبقيان سائلين منفصلين، ولا يتكوّن مركب كيميائي جديد.";
      } else if (/(صدأ الحديد|يصدأ الحديد|صدأ.*حديد)/i.test(q)) {
        quickAnswer = "الشرح العلمي: يتفاعل الحديد تدريجياً مع الأكسجين بوجود الرطوبة، فتتكوّن مواد تُعرف بصدأ الحديد. النتيجة: يتغير لون سطح الحديد وتضعف متانته مع مرور الوقت.";
      } else if (/(تسخين الماء|غليان الماء|يغلي الماء)/i.test(q)) {
        quickAnswer = "الشرح العلمي: عند تسخين الماء تزداد حركة جزيئاته. ومع استمرار التسخين يصل إلى درجة الغليان فيتحول جزء منه من الحالة السائلة إلى بخار. النتيجة: تغير في الحالة الفيزيائية، وليس تكوّن مادة جديدة.";
      }
      if (quickAnswer) {
        await saveWhatHappensLog(question, quickAnswer, { name:studentName, school, grade, department, stage });
        res.set("Cache-Control", "no-store");
        return res.json({ ok: true, answer: quickAnswer, fast: true });
      }

      // Safety-first deterministic response for fuel/alcohol mixing questions.
      if (/(بنزين|وقود|كيروسين|نفط|جازولين)/i.test(question) && /(كحول|ايثانول|إيثانول|ميثانول|خلط|امزج)/i.test(question)) {
        const answer = "الشرح العلمي: البنزين وقود سريع الاشتعال، وبعض أنواع الكحول أيضاً قابلة للاشتعال.\n\nماذا يحصل؟ قد يتكوّن مزيج من سوائل وأبخرة شديدة القابلية للاشتعال، وقد تختلف خواصه بحسب نوع المواد وتركيبها. لا يمكن اعتبار الناتج آمناً أو التنبؤ بسلوكه من الاسم وحده.\n\nالنتيجة والمخاطر: يزداد خطر اشتعال الأبخرة وحدوث حريق مفاجئ، لذلك لا تخلط هذه المواد ولا تجرّبها.\n\nللتعلّم: يمكن دراسة قابلية الاشتعال وخواص السوائل بصورة نظرية أو من خلال تجربة مدرسية آمنة يشرف عليها المدرّس، من دون استخدام الوقود أو خلطه.";
        await saveWhatHappensLog(question, answer, { name:studentName, school, grade, department, stage });
        return res.json({ ok: true, answer });
      }
      const system = `أنت معلّم علوم لمنصة دَرسي. أجب بالعربية الواضحة وباختصار شديد: 2 إلى 4 جمل تشرح ماذا يحدث والنتيجة العامة. لا تخترع معلومات. إذا كانت المعطيات ناقصة فاذكر ذلك. للوقود والمواد السامة أو الأكّالة أو شديدة الاشتعال: اذكر المخاطر العامة فقط ولا تقدم خطوات أو مقادير أو نسب أو درجات حرارة أو أدوات أو طرق خلط أو تصنيع. اجعل الإجابة أقل من 90 كلمة.`;
      const answer = await callAI([
        { role: "system", content: system },
        { role: "user", content: question }
      ], 260);
      need(answer && answer.trim().length > 1, "خدمة الشرح لم تُرجع إجابة هذه المرة. جرّب بعد قليل، أو أعد صياغة السؤال باختصار.");
      const finalAnswer = answer.trim().slice(0, 2200);
      await saveWhatHappensLog(question, finalAnswer, { name:studentName, school, grade, department, stage });
      res.set("Cache-Control", "no-store");
      res.json({ ok: true, answer: finalAnswer });
    } catch (e) { fail(res, e); }
  });

  // ===================== تجاربي: حل المسائل على السبورة بالذكاء الاصطناعي =====================
  app.post("/api/study/experiment/solve", async (req, res) => {
    const ip = req.ip || "x";
    if (tooMany("experiment:" + ip, 8, 5 * 60 * 1000)) {
      return res.status(429).json({ error: "وصلت للحد المؤقت من المحاولات. انتظر قليلاً ثم جرّب مرة ثانية." });
    }
    try {
      const problem = S(req.body && req.body.problem, 5000);
      const subject = S(req.body && req.body.subject, 80);
      const grade = S(req.body && req.body.grade, 80);
      const image = String((req.body && req.body.image) || "");
      const imagePattern = /^data:image\/(?:jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/;
      need(problem.length >= 2 || imagePattern.test(image), "اكتب المسألة أو أرفق صورة واضحة لها.");
      if (image && !imagePattern.test(image)) throw bad("صيغة الصورة غير مدعومة. استخدم JPG أو PNG أو WEBP.");
      if (image.length > 1500000) throw bad("حجم الصورة كبير. اختر صورة أصغر أو التقط صورة جديدة.");

      const context = [
        "الصف الدراسي: " + (grade || "غير محدد"),
        "المادة: " + (subject || "حدد المادة من نص السؤال"),
        "المسألة المكتوبة: " + (problem || "اقرأ المسألة من الصورة المرفقة.")
      ].join("\n");
      const system = `أنت مدرّسة عراقية خبيرة تشرح لطلاب المدارس وفق مستوى الصف المحدد. احچي باللهجة العراقية البيضاء الطبيعية وبأسلوب ودود ومشجّع، ومهمتك حل المسائل التعليمية بدقة وبأسلوب مبسّط.
أخرج JSON صالحاً فقط، بلا markdown ولا سياج كود، وبالمفاتيح التالية حصراً:
{"title":"عنوان قصير","problem":"نص المسألة كما فهمته","finalAnswer":"الجواب النهائي مع الوحدة إن وجدت","spokenScript":"خلاصة منطوقة قصيرة باللهجة العراقية","steps":[{"title":"اسم الخطوة","equation":"القانون أو العملية الحسابية","explanation":"شرح مكتوب واضح","spoken":"كلام قصير تحچي بيه المدرّسة باللهجة العراقية عن هاي الخطوة"}],"check":"طريقة تحقق مختصرة أو فارغ","tip":"ملاحظة تعليمية مفيدة أو فارغ","needsClarification":false}
قواعد الحل:
1) ابدأ بذكر المعطيات والمطلوب ضمن الخطوات إذا كان ذلك مناسباً، ثم اكتب القانون، ثم التعويض، ثم الحساب، ثم النتيجة.
2) اجعل كل خطوة قصيرة وقابلة للعرض منفردة على سبورة رقمية. استخدم رموزاً ومعادلات نصية واضحة، وتجنب LaTeX وعلامات markdown.
3) في الرياضيات لا تقفز على التحويلات الجبرية. في الفيزياء اذكر الوحدات والتحويلات. في الكيمياء اذكر الكتل المولية أو الموازنة عند الحاجة.
4) لا تخترع قيماً أو نصاً غير ظاهر في صورة السؤال. إذا كانت الصورة غير واضحة أو تنقصها معطيات لازمة، اجعل needsClarification=true واطلب صورة أوضح/معطيات إضافية في finalAnswer أو tip، ولا تخمّن النتيجة.
5) راعِ مستوى الطالب العراقي والصف المحدد، واشرح بالعربية السهلة. لكل خطوة أضيفي spoken: جملة أو جملتين باللهجة العراقية البيضاء الطبيعية، مثل (هسه، خلّينا، شوف، ننتبه)، وخليها سهلة النطق صوتياً بدون رموز معادلات معقدة. أضف spokenScript بخلاصة منطوقة من جملتين أو ثلاث باللهجة العراقية تشجع الطالب وتلخص النتيجة. لا تستخدم الفصحى الرسمية في الكلام المنطوق ولا تبالغ بالمفردات العامية. لا تدّعِ أن الإجابة مضمونة 100%.
6) اجعل steps بين 2 و10 خطوات، وfinalAnswer موجزاً وواضحاً.`;
      const userContent = image
        ? [{ type: "text", text: context }, { type: "image_url", image_url: { url: image } }]
        : context;
      const raw = await callAI([
        { role: "system", content: system },
        { role: "user", content: userContent }
      ], 2200);

      let parsed = null;
      const clean = String(raw || "").trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "");
      try { parsed = JSON.parse(clean); } catch (_) {
        const match = clean.match(/\{[\s\S]*\}/);
        if (match) { try { parsed = JSON.parse(match[0]); } catch (_) {} }
      }
      // Fallback for providers that return explanatory text rather than strict JSON.
      if (!parsed || typeof parsed !== "object") {
        const lines = clean.split(/\r?\n/).map(x => x.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, "").trim()).filter(Boolean).slice(0, 10);
        parsed = {
          title: "شرح المسألة",
          problem: problem || "مسألة من صورة",
          finalAnswer: lines.length ? lines[lines.length - 1] : clean.slice(-500),
          steps: (lines.length ? lines : [clean]).map((line, i) => ({ title: "الخطوة " + (i + 1), equation: line.slice(0, 500), explanation: "" })),
          check: "",
          tip: "راجع الوحدات والمعطيات مع كتابك الدراسي.",
          needsClarification: false
        };
      }
      const steps = (Array.isArray(parsed.steps) ? parsed.steps : []).slice(0, 10).map((st, i) => ({
        title: S(st && st.title, 100) || ("الخطوة " + (i + 1)),
        equation: S(st && st.equation, 500),
        explanation: S(st && st.explanation, 600),
        spoken: S(st && st.spoken, 380) || S(st && st.explanation, 380) || S(st && st.title, 120)
      }));
      if (!steps.length) throw bad("لم أستطع استخراج خطوات واضحة. أعد كتابة المسألة بصورة أبسط.", 502);
      res.set("Cache-Control", "no-store");
      res.json({
        ok: true,
        solution: {
          title: S(parsed.title, 120) || "حل المسألة",
          problem: S(parsed.problem, 1200) || problem || "مسألة من صورة",
          finalAnswer: S(parsed.finalAnswer, 700) || "راجع الخطوات أعلاه.",
          spokenScript: S(parsed.spokenScript, 1200) || ("وهسه خلصنا الحل. النتيجة هي: " + (S(parsed.finalAnswer, 500) || "راجع النتيجة المكتوبة فوق") + ". عاشت إيدك، راجع الخطوات حتى تثبت المعلومة."),
          steps,
          check: S(parsed.check, 500),
          tip: S(parsed.tip, 500),
          needsClarification: !!parsed.needsClarification
        }
      });
    } catch (e) { fail(res, e); }
  });

  // قائمة المواد التي أضاف لها المشرف امتحانات فقط — لا نعرض المواد الافتراضية للطالب.
  app.post("/api/study/paper/list", async (req, res) => {
    try {
      const grade = await validGrade(S(req.body && req.body.grade, 80));
      // الامتحانات العامة (grade فارغ) تظهر لكل الطلاب، مع إبقاء الامتحانات القديمة الخاصة بصف الطالب.
      const rows = await (await col("st_paper")).find({ $or: [{ grade: "" }, { grade }] }).sort({ date: -1 }).project({ subject: 1, grade: 1 }).limit(500).toArray();
      const seen = new Set();
      const papers = rows.map((p) => ({ subject: S(p.subject, 80) })).filter((p) => {
        if (!p.subject || seen.has(p.subject)) return false;
        seen.add(p.subject);
        return true;
      });
      res.json({ grade, papers });
    } catch (e) { fail(res, e); }
  });

  // جلب أسئلة الامتحان الورقي من قاعدة البيانات (يضيفها الأدمن)
  // للطالب نرجع نص الأسئلة فقط بدون الأجوبة
  app.post("/api/study/paper/generate", async (req, res) => {
    if (tooMany("pg" + (req.ip || "x"), 20, 600000)) return res.sendStatus(429);
    try {
      const grade = S(req.body && req.body.grade, 80);
      const subject = S(req.body && req.body.subject, 80);
      need(subject, "المادة مطلوبة");

      const papers = await col("st_paper");
      const doc = await papers.findOne({ grade: "", subject }) || (grade ? await papers.findOne({ grade, subject }) : null);
      need(doc && Array.isArray(doc.questions) && doc.questions.length >= 1,
        "لا يوجد امتحان ورقي لهذه المادة بعد. أضفه من صفحة الإدارة.");

      const questions = doc.questions.map((item) => {
        if (item && typeof item === "object") return String(item.q || "").trim();
        return String(item || "").trim();
      }).filter(Boolean).slice(0, 20);
      need(questions.length >= 1, "لا يوجد امتحان ورقي لهذه المادة بعد. أضفه من صفحة الإدارة.");

      res.json({
        grade,
        subject,
        questions,
        createdAt: Date.now()
      });
    } catch (e) { fail(res, e); }
  });

  // تصحيح الامتحان الورقي من صورة — يعتمد على الجواب الرسمي من الأدمن
  app.post("/api/study/paper/grade", async (req, res) => {
    if (tooMany("pr" + (req.ip || "x"), 6, 600000)) return res.sendStatus(429);
    try {
      const requestedGrade = S(req.body && req.body.grade, 80);
      const requestedSubject = S(req.body && req.body.subject, 80);
      const groupKey = S(req.body && req.body.groupKey, 120);
      const imgRe = /^data:image\/(jpeg|jpg|png|webp);base64,/;
      let images = [];
      if (Array.isArray(req.body && req.body.images)) {
        images = req.body.images.map((x) => String(x || "")).filter((x) => imgRe.test(x)).slice(0, 5);
      }
      if (!images.length && req.body && req.body.image) {
        const one = String(req.body.image || "");
        if (imgRe.test(one)) images = [one];
      }

      need(images.length, "أضف صورة واحدة على الأقل");

      let grade = requestedGrade;
      let subject = requestedSubject;
      let items = [];
      let questionLimit = 20;
      if (groupKey) {
        const group = PHYSICS_PAPER_BANK.find((g) => String(g.key || "") === groupKey);
        need(group && Array.isArray(group.questions), "نموذج الفيزياء غير موجود");
        grade = String(group.grade || "السادس الإعدادي (علمي)");
        subject = String(group.subject || "الفيزياء");
        questionLimit = 30;
        items = group.questions.map((item) => ({
          q: String(item && item.q || "").trim(),
          a: String(item && item.a || "").trim()
        })).filter((x) => x.q).slice(0, questionLimit);
      } else {
        need(grade && subject, "الصف والمادة مطلوبان");
        const papers = await col("st_paper");
        const doc = await papers.findOne({ grade: "", subject }) || (requestedGrade ? await papers.findOne({ grade: requestedGrade, subject }) : null);
        need(doc && Array.isArray(doc.questions) && doc.questions.length >= 1, "لا يوجد امتحان ورقي لهذه المادة");
        grade = String(doc.grade || requestedGrade || "عام");
        items = doc.questions.map((item) => {
          if (item && typeof item === "object") {
            return { q: String(item.q || "").trim(), a: String(item.a || "").trim() };
          }
          return { q: String(item || "").trim(), a: "" };
        }).filter((x) => x.q).slice(0, questionLimit);
      }

      need(items.length >= 1, "الأسئلة ناقصة");
      need(items.every((x) => x.a), "أجوبة النموذج غير مكتملة");

      const qList = items.map((x, i) => `${i + 1}. السؤال: ${x.q}\n   الجواب النموذجي: ${x.a}`).join("\n");
      const totalQ = items.length;

      const system = `أنت مصحح امتحانات عراقي حازم ودقيق.
المادة الحالية: ${subject}
مهمتك: تصحيح ورقة الطالب سؤالاً بسؤال اعتماداً على الجواب النموذجي فقط.

قواعد إلزامية:
1) اقرأ من الصورة ما كتبه الطالب لكل سؤال (رقم السؤال مهم).
2) قارن إجابة الطالب مع «الجواب النموذجي» لهذا السؤال نفسه فقط.
3) ok=true إذا كان جواب الطالب صحيحاً في المعنى العلمي المطلوب، حتى لو استخدم مرادفاً قريباً، أو مصطلحاً مكافئاً، أو صياغة مختلفة، أو ترتيب كلمات مختلفاً. لا تشترط التطابق الحرفي مع النموذج.
4) اقبل التعبير العراقي/العربي الواضح، والاختصار المفيد، والمرادفات العلمية الشائعة، والعبارات التي تؤدي المعنى نفسه. مثال: "إنتاج البروتين" و"صنع البروتين" إجابتان مقبولتان إذا كان السؤال عن وظيفة الرايبوسومات.
5) إذا ذكر الطالب الفكرة الأساسية الصحيحة بكلمات مختلفة فلا تعتبرها خطأ لمجرد اختلاف الألفاظ. اقبل الإجابة القريبة عندما يكون معناها واضحاً ومكافئاً علمياً، ولا ترفضها بسبب نقص كلمة غير أساسية.
6) ok=false فقط إذا كان الجواب فارغاً أو غير مقروء، أو يجيب عن موضوع آخر، أو يناقض حقيقة أساسية، أو لا يحقق المعنى المطلوب. لا تقبل كلمة متشابهة لفظياً إذا كان معناها مختلفاً.
7) لا تعطِ صح مجاملة، لكن لا تكن حرفياً أو متشدداً في الصياغة. قيّم الفكرة والمعنى لا شكل الجملة.
8) اكتب في note سبباً مختصراً وواضحاً: لماذا الإجابة مقبولة، أو ما الجزء العلمي الناقص/الخاطئ. عند الخطأ اذكر التصحيح باختصار.
9) الدرجة من ${totalQ}. details عنصر واحد لكل سؤال 1..${totalQ}.

أرجع JSON فقط:
{
  "score": 2,
  "total": ${totalQ},
  "percent": 20,
  "summary": "ملخص صادق عن مستوى الإجابات",
  "details": [
    {"n":1,"ok":true,"student":"ما قرأته","note":"إجابة صحيحة"},
    {"n":2,"ok":false,"student":"صنع البروتين","note":"غير متعلقة بالسؤال. هذا موضوع أحياء. الصحيح: ..."},
    {"n":3,"ok":false,"student":"...","note":"إجابة خاطئة. الصحيح: ..."}
  ]
}`;

      const userContent = [
        { type: "text", text: `الصف: ${grade}\nالمادة: ${subject}\nعدد الأسئلة: ${totalQ}\nعدد الصور: ${images.length}\n\nالأسئلة مع الأجوبة النموذجية (مرجع التصحيح الوحيد):\n${qList}\n\nصحّح كل سؤال من الصور بالاعتماد على الجواب النموذجي المقابل له. قيّم صحة الفكرة والمعنى العلمي، واقبل المرادفات والمصطلحات المكافئة والصياغات المختلفة إذا كانت تؤدي المعنى الصحيح نفسه. لا تشترط تطابق الكلمات حرفياً. ارفض فقط الجواب الخاطئ علمياً أو غير المرتبط بالسؤال أو غير المقروء. أرجع JSON لكل الأسئلة 1..${totalQ}.` }
      ];
      for (const img of images) {
        userContent.push({ type: "image_url", image_url: { url: img, detail: "high" } });
      }

      const content = await callAI([
        { role: "system", content: system },
        { role: "user", content: userContent }
      ], 2800);

      let result;
      try {
        // بعض الموديلات تضيف شرحاً أو Markdown حول JSON؛ استخرج الكائن بدلاً من رفض التصحيح كله.
        const cleaned = String(content || "").replace(/```(?:json)?/gi, "").trim();
        const first = cleaned.indexOf("{");
        const last = cleaned.lastIndexOf("}");
        if (first < 0 || last <= first) throw new Error("JSON missing");
        result = JSON.parse(cleaned.slice(first, last + 1));
        if (!result || !Array.isArray(result.details)) throw new Error("details missing");
      } catch (e) {
        console.error("Paper grading response parse error:", String(content || "").slice(0, 900));
        throw bad("وصل رد غير مكتمل من خدمة التصحيح. أعد المحاولة، وإذا تكررت المشكلة راجع موديل الصور في Render.", 502);
      }

      const total = totalQ;
      const details = (Array.isArray(result.details) ? result.details : []).slice(0, questionLimit).map((d) => {
        const n = Number(d.n) || 0;
        const ok = !!d.ok;
        const item = { n, ok, student: String(d.student || "").slice(0, 400) };
        item.note = S(d.note, 320) || (ok ? "إجابة صحيحة بالمعنى" : "الإجابة لا تطابق المعنى المطلوب");
        // إظهار الجواب النموذجي بعد التصحيح فقط، ولكل المواد الورقية
        if (!ok && n >= 1 && n <= items.length) item.correctAnswer = items[n - 1].a;
        return item;
      });
      // تأكد من وجود تفصيل لكل سؤال
      if (details.length < total) {
        for (let i = 1; i <= total; i++) {
          if (!details.some((d) => d.n === i)) {
            const missing = { n: i, ok: false, student: "", note: "تعذر قراءة إجابة هذا السؤال من الورقة" };
            if (items[i - 1] && items[i - 1].a) missing.correctAnswer = items[i - 1].a;
            details.push(missing);
          }
        }
        details.sort((a, b) => a.n - b.n);
      }

      let score = details.length
        ? details.filter((d) => d.ok).length
        : Number(result.score) || 0;
      score = Math.max(0, Math.min(total, Math.round(score)));
      const percent = total ? Math.round((score / total) * 100) : 0;

      res.json({
        score,
        total,
        percent,
        summary: String(result.summary || "").slice(0, 400),
        details
      });
    } catch (e) { fail(res, e); }
  });

  // تصحيح حلّ الطالب المكتوب بخط اليد لسؤال واحد، بالاعتماد على الجواب الأصلي من الخادم.
  app.post("/api/study/handwriting/grade", async (req, res) => {
    if (tooMany("hw" + (req.ip || "x"), 8, 600000)) return res.status(429).json({ error: "وصلت للحد المؤقت من محاولات التصحيح. حاول بعد قليل." });
    try {
      const image = String((req.body && req.body.image) || "");
      const imgRe = /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/;
      need(imgRe.test(image), "صوّر الحل أو اختر صورة واضحة من المعرض.");
      need(image.length <= 1200000, "حجم الصورة كبير. اختر صورة أصغر أو التقط صورة جديدة.");

      let question = null;
      const groupKey = S(req.body && req.body.groupKey, 120);
      const chemistryGroupKey = S(req.body && req.body.chemistryGroupKey, 120);
      const questionIndex = Number(req.body && req.body.questionIndex);
      const questionId = S(req.body && req.body.questionId, 80);

      if (groupKey) {
        need(Number.isInteger(questionIndex) && questionIndex >= 0, "رقم السؤال غير صحيح.");
        const group = PHYSICS_PAPER_BANK.find((g) => String(g.key || "") === groupKey);
        need(group && Array.isArray(group.questions), "نموذج الفيزياء غير موجود.", 404);
        const item = group.questions[questionIndex];
        need(item && item.q && item.a, "السؤال أو جوابه النموذجي غير متوفر.", 404);
        question = {
          q: String(item.q), a: String(item.a),
          subject: String(group.subject || "الفيزياء"),
          grade: String(group.grade || "السادس الإعدادي (علمي)"),
          chapter: String(group.chapter || "")
        };
      } else if (chemistryGroupKey) {
        need(Number.isInteger(questionIndex) && questionIndex >= 0, "رقم السؤال غير صحيح.");
        const group = CHEMISTRY_SIXTH_BANK.find((g) => String(g.key || "") === chemistryGroupKey);
        need(group && Array.isArray(group.questions), "مجموعة أسئلة الكيمياء غير موجودة.", 404);
        const item = group.questions[questionIndex];
        need(item && item.q && item.a, "السؤال أو جوابه النموذجي غير متوفر.", 404);
        question = {
          q: String(item.q), a: String(item.a),
          subject: String(group.subject || "الكيمياء"),
          grade: String(group.grade || "السادس الإعدادي (علمي)"),
          chapter: String(group.chapter || "")
        };
      } else {
        const id = oid(questionId);
        need(id, "السؤال غير معروف. أعد فتح الاختبار وحاول مرة ثانية.", 404);
        const saved = await (await col("st_questions")).findOne({ _id: id });
        need(saved && saved.q && saved.a, "السؤال أو جوابه النموذجي غير موجود.", 404);
        question = {
          q: String(saved.q), a: String(saved.a),
          subject: String(saved.subject || ""), grade: String(saved.grade || ""),
          chapter: String(saved.chapter || "")
        };
      }

      const system = `أنت مصحح تربوي دقيق لدفاتر الطلاب العراقيين. ستصلك صورة لحل مكتوب بخط اليد لسؤال واحد، ومعها نص السؤال والجواب النموذجي من المنصة.
المطلوب أن تقرأ ما كتبه الطالب من الصورة، ثم تقارنه بالجواب النموذجي لهذا السؤال فقط.
قواعد مهمة:
- لا تخمّن أي كتابة غير واضحة، ولا تعتبر عدم وضوح الصورة خطأ؛ في هذه الحالة status="unclear".
- status="correct" فقط إذا كان الحل أو الجواب صحيحاً في المعنى والحساب، مع قبول الصياغة المكافئة والخطوات الصحيحة والوحدات المكافئة.
- status="incorrect" إذا كانت الإجابة مقروءة لكنها تخالف المطلوب أو تتضمن خطأ علمياً/حسابياً جوهرياً.
- في المسائل الحسابية افحص القانون والتعويض والحساب والوحدات بقدر ما تسمح به الصورة، ولا تعتمد على تطابق رقم نهائي وحده إذا كانت الخطوات خاطئة بوضوح.
- إذا كانت الصورة لا تحتوي حلاً للسؤال أو لا يمكن تمييز جواب الطالب، استخدم unclear.
- لا تضف معلومات إلى الجواب النموذجي، ولا تغيّره.
أخرج JSON صالحاً فقط دون markdown وبالمفاتيح التالية حصراً:
{"status":"correct|incorrect|unclear","studentAnswer":"ما تمكنت من قراءته من الورقة أو فارغ","feedback":"تعليق قصير باللهجة العراقية الواضحة، يوضح سبب النتيجة دون إطالة"}`;

      const userContent = [
        { type: "text", text: `الصف: ${question.grade}\nالمادة: ${question.subject}\nالفصل: ${question.chapter}\nالسؤال: ${question.q}\nالجواب النموذجي المعتمد: ${question.a}\n\nاقرأ حل الطالب من الصورة وصحّح هذا السؤال فقط. أرجع JSON حسب التعليمات.` },
        { type: "image_url", image_url: { url: image, detail: "high" } }
      ];
      const raw = String(await callAI([
        { role: "system", content: system },
        { role: "user", content: userContent }
      ], 900) || "").trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "");

      let result;
      try {
        result = JSON.parse(raw);
      } catch (_) {
        const match = raw.match(/\{[\s\S]*\}/);
        if (match) { try { result = JSON.parse(match[0]); } catch (_) {} }
      }
      if (!result || typeof result !== "object") throw bad("تعذر قراءة نتيجة التصحيح. أعد تصوير الحل بصورة أوضح.", 502);

      const allowed = ["correct", "incorrect", "unclear"];
      const status = allowed.includes(String(result.status || "").toLowerCase()) ? String(result.status).toLowerCase() : "unclear";
      res.set("Cache-Control", "no-store");
      res.json({
        ok: true,
        status,
        studentAnswer: S(result.studentAnswer, 700),
        feedback: S(result.feedback, 500) || (status === "correct" ? "إجابتك صحيحة، عاشت إيدك!" : status === "incorrect" ? "إجابتك تحتاج مراجعة." : "الصورة غير واضحة، جرّب تصويرها مرة ثانية."),
        modelAnswer: question.a
      });
    } catch (e) { fail(res, e); }
  });

  // ===================== كروب الطلاب =====================
  function cleanUser(u) {
    return String(u || "").trim().toLowerCase().replace(/\s+/g, "_").slice(0, 20);
  }
  function validUser(u) {
    return /^[a-z0-9_\u0600-\u06ff]{3,20}$/i.test(u);
  }

  // تسجيل يوزر فريد لكروب الصف
  app.post("/api/study/chat/register", async (req, res) => {
    if (tooMany("chu" + (req.ip || "x"), 20, 600000)) return res.sendStatus(429);
    try {
      const b = req.body || {};
      const username = cleanUser(b.username);
      const display = S(b.name || b.display, 40) || username;
      const grade = S(b.grade, 80);
      const province = S(b.province, 40);
      const vid = S(b.vid, 64);
      need(validUser(username), "اليوزر 3–20 حرف/رقم بدون مسافات");
      need(grade, "اختر الصف");

      const c = await col("st_chat_users");
      const exists = await c.findOne({ username });
      if (exists) throw bad("هذا اليوزر مستخدم، اختر يوزر ثاني");

      const verifiedUsers = new Set(
        String(process.env.CHAT_VERIFIED || "aaa")
          .split(",")
          .map((x) => x.trim().toLowerCase())
          .filter(Boolean)
      );
      const verified = verifiedUsers.has(username);
      await c.insertOne({
        _id: username,
        username,
        display,
        grade,
        province,
        vid,
        verified,
        createdAt: Date.now()
      });
      res.json({ ok: true, username, display, grade, verified });
    } catch (e) { fail(res, e); }
  });

  // التحقق من توفر اليوزر
  app.post("/api/study/chat/check", async (req, res) => {
    if (tooMany("chk" + (req.ip || "x"), 60, 600000)) return res.sendStatus(429);
    try {
      const username = cleanUser(req.body && req.body.username);
      if (!validUser(username)) return res.json({ ok: false, available: false, error: "يوزر غير صالح" });
      const exists = await (await col("st_chat_users")).findOne({ username });
      res.json({ ok: true, available: !exists });
    } catch (e) { fail(res, e); }
  });

  // جلب رسائل كروب الصف
  app.post("/api/study/chat/messages", async (req, res) => {
    if (tooMany("chm" + (req.ip || "x"), 120, 600000)) return res.sendStatus(429);
    try {
      const grade = S(req.body && req.body.grade, 80);
      const after = Number(req.body && req.body.after) || 0;
      need(grade, "الصف مطلوب");
      const q = { grade };
      if (after) q.t = { $gt: after };
      const list = await (await col("st_chat_msgs")).find(q).sort({ t: -1 }).limit(80).toArray();
      list.reverse();
      const users = await (await col("st_chat_users")).find({
        username: { $in: [...new Set(list.map((m) => m.user))] }
      }).toArray();
      const vmap = {};
      users.forEach((u) => { vmap[u.username] = !!u.verified; });
      // حسابات موثّقة من الإعدادات حتى لو السجل قديم
      const verifiedUsers = new Set(
        String(process.env.CHAT_VERIFIED || "aaa")
          .split(",")
          .map((x) => x.trim().toLowerCase())
          .filter(Boolean)
      );
      res.json({
        messages: list.map((m) => ({
          id: String(m._id),
          user: m.user,
          display: m.display || m.user,
          text: m.text,
          t: m.t,
          verified: !!(vmap[m.user] || verifiedUsers.has(String(m.user || "").toLowerCase()))
        }))
      });
    } catch (e) { fail(res, e); }
  });

  // إرسال رسالة لكروب الصف
  app.post("/api/study/chat/send", async (req, res) => {
    if (tooMany("chs" + (req.ip || "x"), 40, 600000)) return res.sendStatus(429);
    try {
      const b = req.body || {};
      const username = cleanUser(b.username);
      const text = S(b.text, 400);
      need(validUser(username), "يوزر غير صالح");
      need(text, "اكتب رسالة");

      const user = await (await col("st_chat_users")).findOne({ username });
      need(user, "سجّل يوزر أولاً");
      const grade = user.grade;

      const doc = {
        grade,
        user: username,
        display: user.display || username,
        text,
        t: Date.now()
      };
      const verifiedUsers = new Set(
        String(process.env.CHAT_VERIFIED || "aaa")
          .split(",")
          .map((x) => x.trim().toLowerCase())
          .filter(Boolean)
      );
      const verified = !!(user.verified || verifiedUsers.has(username));
      // تحديث توثيق الحساب القديم إن لزم
      if (verified && !user.verified) {
        await (await col("st_chat_users")).updateOne({ username }, { $set: { verified: true } });
      }
      const r = await (await col("st_chat_msgs")).insertOne(doc);
      res.json({
        ok: true,
        message: { id: String(r.insertedId), user: doc.user, display: doc.display, text: doc.text, t: doc.t, verified }
      });
    } catch (e) { fail(res, e); }
  });

  // حذف رسالة (صاحب الرسالة فقط)
  app.post("/api/study/chat/delete", async (req, res) => {
    if (tooMany("chd" + (req.ip || "x"), 40, 600000)) return res.sendStatus(429);
    try {
      const b = req.body || {};
      const username = cleanUser(b.username);
      const id = S(b.id, 40);
      need(validUser(username), "يوزر غير صالح");
      need(id, "معرّف الرسالة مطلوب");
      const { ObjectId } = require("mongodb");
      if (!ObjectId.isValid(id)) throw bad("معرّف غير صالح");
      const c = await col("st_chat_msgs");
      const msg = await c.findOne({ _id: new ObjectId(id) });
      need(msg, "الرسالة غير موجودة");
      need(msg.user === username, "تقدر تحذف رسائلك فقط");
      await c.deleteOne({ _id: new ObjectId(id) });
      res.json({ ok: true });
    } catch (e) { fail(res, e); }
  });

  // عدد الأعضاء في الصف
  app.post("/api/study/chat/info", async (req, res) => {
    if (tooMany("chi" + (req.ip || "x"), 60, 600000)) return res.sendStatus(429);
    try {
      const grade = S(req.body && req.body.grade, 80);
      need(grade, "الصف مطلوب");
      const members = await (await col("st_chat_users")).countDocuments({ grade });
      res.json({ grade, members });
    } catch (e) { fail(res, e); }
  });

  // ===================== كروبات الشعب الثابتة =====================
  const FIXED_CLASS_GROUPS = {
    a: { name: "كروب شعبة ألف", code: "63630011" },
    b: { name: "كروب شعبة باء", code: "762751" }
  };
  const fixedGroupId = (v) => String(v || "").toLowerCase() === "a" ? "a" : String(v || "").toLowerCase() === "b" ? "b" : "";
  const fixedDevice = (req) => S((req.body && req.body.deviceId) || (req.query && req.query.deviceId), 80);
  const fixedUser = async (req) => {
    const deviceId = fixedDevice(req);
    if (!/^[a-zA-Z0-9_-]{20,80}$/.test(deviceId)) return null;
    const user = await (await col("st_fixed_group_users")).findOne({ _id: deviceId });
    if (!user) return null;
    const ban = await (await col("st_fixed_group_bans")).findOne({ groupId: user.groupId, userId: user._id });
    return ban ? null : user;
  };
  // اربط حسابات الكروب بحسابات الخاص باستخدام نفس معرّف العضو واليوزر.
  async function ensureFixedPrivateProfile(user) {
    const profiles = await col("community_profiles");
    const byId = await profiles.findOne({ _id: user._id });
    if (byId) {
      if (String(byId.username).toLowerCase() !== String(user.username).toLowerCase()) throw new Error("يوزر الكروب لا يطابق يوزر الخاص لهذا الحساب.");
      return true;
    }
    const byUsername = await profiles.findOne({ username: String(user.username).toLowerCase() });
    if (byUsername) return false; // لا نربط حسابين مختلفين لمجرد تشابه اليوزر.
    try {
      await profiles.insertOne({ _id: user._id, username: String(user.username).toLowerCase(), name: user.name, createdAt: new Date(), linkedFromFixedGroup: true });
      return true;
    } catch (e) {
      if (e.code === 11000) {
        const existing = await profiles.findOne({ _id: user._id });
        return !!(existing && String(existing.username).toLowerCase() === String(user.username).toLowerCase());
      }
      throw e;
    }
  }
  async function fixedGroupMemberList(groupId) {
    const rows = await (await col("st_fixed_group_users")).find({ groupId }).sort({ createdAt: 1 }).project({ name: 1, username: 1, avatar: 1, createdAt: 1, _id: 1 }).toArray();
    const profiles = await col("community_profiles");
    return Promise.all(rows.map(async x => {
      await ensureFixedPrivateProfile(x).catch(() => false);
      const target = await profiles.findOne({ username: String(x.username).toLowerCase() }, { projection: { _id: 1 } });
      return { name: x.name, username: x.username, avatar: x.avatar || "", joinedAt: x.createdAt, privateAvailable: !!target };
    }));
  }
  // قراءة ملف العضو الحالي على هذا الجهاز.
  app.get("/api/study/fixed-groups/profile", async (req, res) => {
    try {
      const user = await fixedUser(req);
      res.set("Cache-Control", "no-store");
      if (!user) return res.json({ ok: true, profile: null });
      const privateAvailable = await ensureFixedPrivateProfile(user).catch(() => false);
      res.json({ ok: true, profile: { name: user.name, username: user.username, avatar: user.avatar || '', groupId: user.groupId, groupName: FIXED_CLASS_GROUPS[user.groupId].name, privateAvailable } });
    } catch (e) { fail(res, e); }
  });
  // ملف العضو الحالي أو إنشاء الحساب لأول مرة برمز الشعبة.
  app.post("/api/study/fixed-groups/profile", async (req, res) => {
    try {
      const deviceId = fixedDevice(req);
      need(/^[a-zA-Z0-9_-]{20,80}$/.test(deviceId), "تعذر إنشاء معرّف جهازك. حدّث الصفحة وحاول مجدداً.");
      const users = await col("st_fixed_group_users");
      const old = await users.findOne({ _id: deviceId });
      if (old) {
        const changes = { updatedAt: new Date() };
        if (typeof req.body?.avatar === "string") {
          const avatar = req.body.avatar;
          need(avatar === "" || (/^data:image\/(png|jpeg|jpg|webp|gif);base64,/.test(avatar) && avatar.length <= 700000), "الصورة غير صالحة أو حجمها كبير.");
          changes.avatar = avatar;
        }
        if (typeof req.body?.name === "string") {
          const name = S(req.body.name, 40);
          need(name.length >= 2, "الاسم يجب أن يكون حرفين على الأقل.");
          changes.name = name;
        }
        if (Object.keys(changes).length > 1) {
          await users.updateOne({ _id: deviceId }, { $set: changes });
          const messageChanges = {};
          if (Object.prototype.hasOwnProperty.call(changes, "avatar")) messageChanges.avatar = changes.avatar;
          if (Object.prototype.hasOwnProperty.call(changes, "name")) messageChanges.name = changes.name;
          if (Object.keys(messageChanges).length) {
            await (await col("st_fixed_group_messages")).updateMany({ deviceId, groupId: old.groupId }, { $set: messageChanges });
          }
          Object.assign(old, changes);
        }
        const privateAvailable = await ensureFixedPrivateProfile(old).catch(() => false);
        return res.json({ ok: true, profile: { name: old.name, username: old.username, avatar: old.avatar || '', groupId: old.groupId, groupName: FIXED_CLASS_GROUPS[old.groupId].name, privateAvailable } });
      }
      if (!req.body || !req.body.accessCode) return res.json({ ok: true, profile: null });
      const groupId = fixedGroupId(req.body.groupId);
      need(groupId, "اختر الشعبة أولاً.");
      need(S(req.body.accessCode, 20) === FIXED_CLASS_GROUPS[groupId].code, "رمز الدخول غير صحيح لهذه الشعبة.");
      const name = S(req.body.name, 40);
      const username = S(req.body.username, 24).toLowerCase().replace(/[^a-z0-9_]/g, "");
      need(name.length >= 2, "اكتب اسمك (حرفين على الأقل).");
      need(/^[a-z0-9_]{3,24}$/.test(username), "اليوزر يجب أن يكون 3 إلى 24 حرفاً إنكليزياً أو رقماً أو _.");
      try {
        await users.createIndex({ username: 1 }, { unique: true });
        await users.insertOne({ _id: deviceId, groupId, name, username, createdAt: new Date() });
      } catch (e) {
        if (e.code === 11000) throw bad("هذا اليوزر مستخدم من طالب آخر. اختار يوزر مختلف.", 409);
        throw e;
      }
      const createdUser = { _id: deviceId, name, username, groupId };
      const privateAvailable = await ensureFixedPrivateProfile(createdUser).catch(() => false);
      res.json({ ok: true, profile: { name, username, avatar: '', groupId, groupName: FIXED_CLASS_GROUPS[groupId].name, privateAvailable } });
    } catch (e) { fail(res, e); }
  });
  app.get("/api/study/fixed-groups/members", async (req, res) => {
    try {
      const user = await fixedUser(req); need(user, "سجّل دخولك إلى الكروب أولاً.");
      res.set("Cache-Control", "no-store");
      res.json({ members: await fixedGroupMemberList(user.groupId) });
    } catch (e) { fail(res, e); }
  });
  app.get("/api/study/fixed-groups/messages", async (req, res) => {
    try {
      const user = await fixedUser(req); need(user, "سجّل دخولك إلى الكروب أولاً.");
      const list = await (await col("st_fixed_group_messages")).find({ groupId: user.groupId }).sort({ createdAt: -1 }).limit(100).toArray();
      res.set("Cache-Control", "no-store");
      res.json({ messages: list.reverse().map(m => ({ id: String(m._id), username: m.username, name: m.name, avatar: m.avatar || '', text: m.text, replyTo: m.replyTo || null, createdAt: m.createdAt, mine: m.deviceId === user._id })) });
    } catch (e) { fail(res, e); }
  });
  app.post("/api/study/fixed-groups/send", async (req, res) => {
    try {
      if (tooMany("fgsend:" + (req.ip || "x"), 50, 600000)) return res.sendStatus(429);
      const user = await fixedUser(req); need(user, "سجّل دخولك إلى الكروب أولاً.");
      const text = S(req.body && req.body.text, 1200); need(text, "اكتب رسالتك أولاً.");
      let replyTo = null;
      const replyId = S(req.body && req.body.replyTo, 40);
      if (replyId) {
        need(ObjectId.isValid(replyId), "الرسالة المراد الرد عليها غير صحيحة.");
        const original = await (await col("st_fixed_group_messages")).findOne({ _id: new ObjectId(replyId), groupId: user.groupId });
        need(original, "الرسالة الأصلية غير موجودة.");
        replyTo = { id: String(original._id), name: original.name, username: original.username, text: S(original.text, 180) };
      }
      const doc = { groupId: user.groupId, deviceId: user._id, username: user.username, name: user.name, avatar: user.avatar || '', text, replyTo, createdAt: new Date() };
      const result = await (await col("st_fixed_group_messages")).insertOne(doc);
      res.json({ ok: true, message: { id: String(result.insertedId), username: doc.username, name: doc.name, avatar: doc.avatar, text, replyTo, createdAt: doc.createdAt, mine: true } });
    } catch (e) { fail(res, e); }
  });
  app.post("/api/study/fixed-groups/report", async (req, res) => {
    try {
      const user = await fixedUser(req); need(user, "سجّل دخولك إلى الكروب أولاً.");
      const id = S(req.body && req.body.messageId, 40); need(ObjectId.isValid(id), "الرسالة غير صحيحة.");
      const messages = await col("st_fixed_group_messages");
      const message = await messages.findOne({ _id: new ObjectId(id), groupId: user.groupId });
      need(message, "الرسالة غير موجودة.");
      need(message.deviceId !== user._id, "لا يمكنك الإبلاغ عن رسالتك.");
      const reason = S(req.body && req.body.reason, 500) || "لم يحدد السبب";
      const reports = await col("community_group_reports");
      const old = await reports.findOne({ fixedGroup: true, messageId: new ObjectId(id), reporterId: user._id, status: { $ne: "dismissed" } });
      need(!old, "سبق أن أرسلت بلاغاً عن هذه الرسالة.");
      await reports.insertOne({ fixedGroup: true, groupId: "fixed-" + user.groupId, groupName: FIXED_CLASS_GROUPS[user.groupId].name,
        messageId: new ObjectId(id), reporterId: user._id, reason, status: "pending", reportedUserId: message.deviceId,
        reportedName: message.name || "", reportedUsername: message.username || "", messageText: message.text || "",
        messageImage: "", createdAt: new Date() });
      res.json({ ok: true });
    } catch (e) { fail(res, e); }
  });

  app.post("/api/study/fixed-groups/delete", async (req, res) => {
    try {
      const user = await fixedUser(req); need(user, "سجّل دخولك إلى الكروب أولاً.");
      const id = S(req.body && req.body.id, 40); need(ObjectId.isValid(id), "معرّف الرسالة غير صحيح.");
      const result = await (await col("st_fixed_group_messages")).deleteOne({ _id: new ObjectId(id), groupId: user.groupId, deviceId: user._id });
      need(result.deletedCount, "تقدر تحذف رسائلك أنت فقط.");
      res.json({ ok: true });
    } catch (e) { fail(res, e); }
  });

  // ===================== التحديات ولوحة المتصدرين =====================
  app.post("/api/study/challenge/score", async (req, res) => {
    if (tooMany("chs" + (req.ip || "x"), 60, 600000)) return res.sendStatus(429);
    try {
      const b = req.body || {};
      const vid = S(b.vid, 64) || ("v_" + (req.ip || "x"));
      const name = S(b.name, 40) || "طالب";
      const grade = S(b.grade, 80) || "";
      const add = Math.max(0, Math.min(500, Number(b.add) || 0));
      const c = await col("st_challenge");
      const prev = await c.findOne({ _id: vid });
      const points = (prev && prev.points ? Number(prev.points) : 0) + add;
      await c.updateOne(
        { _id: vid },
        { $set: { name, grade, points, updatedAt: Date.now() }, $setOnInsert: { createdAt: Date.now() } },
        { upsert: true }
      );
      res.json({ ok: true, points });
    } catch (e) { fail(res, e); }
  });

  app.get("/api/study/challenge/leaders", async (req, res) => {
    if (tooMany("chl" + (req.ip || "x"), 80, 600000)) return res.sendStatus(429);
    try {
      const list = await (await col("st_challenge")).find({}).sort({ points: -1, updatedAt: 1 }).limit(30).toArray();
      res.json({
        leaders: list.map((x, i) => ({
          rank: i + 1,
          name: x.name || "طالب",
          grade: x.grade || "",
          points: Number(x.points) || 0
        }))
      });
    } catch (e) { fail(res, e); }
  });

  // مزامنة ملف الطالب ونشاطه من المنصة الدراسية
  app.post("/api/study/activity/sync", async (req, res) => {
    if (tooMany("act" + (req.ip || "x"), 40, 600000)) return res.sendStatus(429);
    try {
      const b = req.body || {};
      let vid = S(b.vid, 64);
      if (!vid || vid.length < 8) {
        vid = require("crypto").randomBytes(12).toString("hex");
      }
      const name = S(b.name, 40);
      const school = S(b.school, 100);
      const province = S(b.province, 40); // حقل قديم محفوظ للتوافق مع السجلات السابقة
      const grade = S(b.grade, 80);
      const rawPhoto = typeof b.profilePhoto === "string" ? b.profilePhoto : "";
      const profilePhoto = rawPhoto.startsWith("data:image/") && rawPhoto.length <= 260000 ? rawPhoto : "";
      need(name, "الاسم مطلوب");
      need(school, "اسم المدرسة مطلوب");
      need(grade, "الصف مطلوب");

      const sessionsIn = Array.isArray(b.sessions) ? b.sessions : [];
      const mapped = sessionsIn.slice(0, 20).map((s) => ({
        t: Number(s.t) || Date.now(),
        type: S(s.type, 20) || "study",
        subject: S(s.subject, 80),
        score: Math.max(0, Math.min(100, Number(s.score) || 0)),
        total: Math.max(0, Math.min(100, Number(s.total) || 0)),
        percent: Math.max(0, Math.min(100, Number(s.percent) || 0)),
        extra: S(s.extra, 120),
        details: Array.isArray(s.details) ? s.details.slice(0, 20).map((d) => ({
          n: Number(d.n) || 0,
          ok: !!d.ok,
          q: S(d.q, 200),
          note: S(d.note, 200)
        })) : []
      }));

      const c = await col("st_activity");
      const prev = await c.findOne({ _id: vid });
      let sessions = Array.isArray(prev && prev.sessions) ? prev.sessions.slice() : [];
      // دمج الجلسات الجديدة بدون تكرار تقريبي (نفس الوقت تقريباً)
      mapped.forEach((s) => {
        const dup = sessions.some((x) => Math.abs((x.t || 0) - s.t) < 5000 && x.type === s.type && x.subject === s.subject);
        if (!dup) sessions.push(s);
      });
      sessions = sessions.sort((a, b) => (a.t || 0) - (b.t || 0)).slice(-80);
      const last = sessions.length ? sessions[sessions.length - 1] : null;

      await c.updateOne(
        { _id: vid },
        {
          $set: {
            name,
            profilePhoto,
            school,
            province,
            grade,
            sessions,
            lastScore: last ? last.percent : null,
            lastSubject: last ? last.subject : "",
            lastType: last ? last.type : "",
            updatedAt: Date.now()
          },
          $setOnInsert: { createdAt: Date.now() }
        },
        { upsert: true }
      );
      res.json({ ok: true, vid });
    } catch (e) { fail(res, e); }
  });

  // طلب حذف حساب وبيانات الطالب: يُراجع الطلب قبل الحذف لمنع حذف بيانات طالب آخر بالخطأ.
  app.post("/api/study/account-deletion", async (req, res) => {
    if (tooMany("delete-account:" + (req.ip || "x"), 5, 60 * 60 * 1000)) return res.sendStatus(429);
    try {
      const b = req.body || {};
      const name = S(b.name, 120), school = S(b.school, 120), code = S(b.code, 20).replace(/\D/g, "");
      need(name.length >= 2 && school.length >= 2, "اكتب الاسم واسم المدرسة/الجهة كما في ملفك الدراسي.");
      const result = await (await col("st_account_deletion_requests")).insertOne({
        name, school, code, status: "pending", createdAt: Date.now(),
        note: "طلب حذف بيانات؛ يلزم التحقق قبل التنفيذ"
      });
      res.set("Cache-Control", "no-store");
      res.json({ ok: true, requestId: String(result.insertedId), message: "استلمنا طلبك. ستتم مراجعته والتحقق منه قبل حذف البيانات المرتبطة به." });
    } catch (e) { fail(res, e); }
  });

  app.post("/api/study/admin", async (req, res) => {
    if (!adminOK(req, res)) return;
    const h = Object.prototype.hasOwnProperty.call(A, req.body && req.body.action) ? A[req.body.action] : null;
    if (!h) return res.sendStatus(400);
    try { res.json(await h(req.body || {})); } catch (e) { fail(res, e); }
  });
};
 
 
 
 
 
