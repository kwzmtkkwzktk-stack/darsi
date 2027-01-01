const express = require('express');
const { MongoClient } = require('mongodb');
const { OAuth2Client } = require('google-auth-library');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const path = require('path');
const multer = require('multer');
const { GridFSBucket, ObjectId } = require('mongodb');

const app = express();
app.disable('x-powered-by');
app.get(['/', '/index.html'], (_req, res, next) => {
  res.set('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  next();
});
// Wake waiting Android clients only after a successful publication.
app.post(['/api/campus/posts','/api/admin/community/posts','/api/admin/booklets'],(_req,res,next)=>{
  const json=res.json;
  let id,kind;
  res.json=function(payload){
    if(payload?.post?._id){kind='posts';id=String(payload.post._id);}
    if(payload?.booklet?._id){kind='books';id=String(payload.booklet._id);}
    return json.call(this,payload);
  };
  res.once('finish',()=>{
    if(res.statusCode>=200 && res.statusCode<300){
      invalidateMobile();
      pushPublication(kind,id).catch(pushError);
    }
  });
  next();
});
app.use(express.json({ limit: '30kb' }));
const bookletUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 30 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, cb) => {
    const allowed = [
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/msword',
    ];
    if (!allowed.includes(file.mimetype)) return cb(new Error('يسمح فقط بملفات PDF أو Word.'));
    cb(null, true);
  },
});
// Only expose client assets and the portal's named entry points.
const publicFilmFiles = new Set(['department-mobile.mp4', 'department-lite.webm']);
const biologyFilmDir = path.join(__dirname, 'assets', 'bio');
app.get('/download/microscope.mp4', (_req, res) => {
  res.download(path.join(biologyFilmDir, 'microscope.mp4'), 'Microscope-Arabic-720p.mp4');
});
// Only load the hand tracker on demand. Ship one compressed runtime per browser.
app.get('/assets/hand/vendor/hand_landmarker.task', (req, res, next) => {
  res.vary('Accept-Encoding');
  if (!req.acceptsEncodings('gzip')) return next();
  res.set('Content-Encoding', 'gzip');
  res.set('Content-Type', 'application/octet-stream');
  res.set('Cache-Control', 'public, max-age=604800, no-transform');
  res.sendFile(path.join(__dirname, 'assets', 'hand', 'vendor', 'hand_landmarker.task.gz'));
});
for (const variant of ['vision_wasm_internal', 'vision_wasm_nosimd_internal']) {
  app.get('/assets/hand/vendor/' + variant + '.wasm', (_req, res) => {
    res.set('Content-Encoding', 'gzip');
    res.set('Content-Type', 'application/wasm');
    res.set('Cache-Control', 'public, max-age=604800, no-transform');
    res.sendFile(path.join(__dirname, 'assets', 'hand', 'vendor', variant + '.wasm.gz'));
  });
}
app.use(
  '/assets',
  express.static(path.join(__dirname, 'assets'), {
    index: false,
    setHeaders(res, file) {
      if (path.dirname(file) === path.join(__dirname, 'assets', 'hand', 'vendor')) {
        res.setHeader('Cache-Control', 'public, max-age=604800');
      }
      // Public teaching media can also be fetched directly if the branded proxy drops ranges.
      if (publicFilmFiles.has(path.basename(file)) ||
          (path.dirname(file) === biologyFilmDir && file.endsWith('.mp4'))) {
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Cache-Control', 'public, max-age=86400, no-transform');
      }
    },
  })
);
for (const page of [
  'index',
  'biology',
  'hand',
  'shield',
  'experiments',
  'ibn_alhaytham_student_portal',
  'inbox',
  'admin-overview',
  'admin-booklets',
  'admin-requests',
  'admin-community',
]) {
  app.get(['/' + page, '/' + page + '.html'], (req, res) => {
    noCache(res);
    res.sendFile(path.join(__dirname, page + '.html'));
  });
}
app.get('/admin', (_, res) => res.redirect('/admin-overview.html'));

const PORT = process.env.PORT || 10000;
const MONGODB_URI = process.env.MONGODB_URI;
const DB_NAME = process.env.DB_NAME || 'darsi'; // Preserve the existing Darsi database.
const JWT_SECRET = process.env.JWT_SECRET;
const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || '';
const ADMIN_PANEL_CODE = String(process.env.ADMIN_PANEL_CODE || '');
const googleClient = new OAuth2Client(GOOGLE_CLIENT_ID);
let db;

function noCache(res) {
  res.set('Cache-Control', 'no-store, no-cache, must-revalidate');
}
function sendError(res, status, message) {
  noCache(res);
  return res.status(status).json({ message });
}
function publicUser(u) {
  return {
    id: String(u._id || u.googleId || u.manualId || ''),
    fullName: u.fullName || u.name || 'مستخدم',
    email: u.email || '',
    accountType: u.accountType || 'student',
    status: 'approved',
    provider: u.provider || 'manual',
    picture: u.picture || '',
  };
}
function setSession(res, payload) {
  const token = jwt.sign(payload, JWT_SECRET, { expiresIn: '30d' });
  res.cookie('ibn_session', token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 30 * 24 * 60 * 60 * 1000,
    path: '/',
  });
}
function getToken(req) {
  const cookies = String(req.headers.cookie || '').split(';');
  for (const part of cookies) {
    const i = part.indexOf('=');
    if (i > -1 && part.slice(0, i).trim() === 'ibn_session') {
      return decodeURIComponent(part.slice(i + 1).trim());
    }
  }
  return '';
}
function auth(req, res, next) {
  try {
    const token = getToken(req);
    if (!token) return sendError(res, 401, 'يرجى تسجيل الدخول.');
    req.session = jwt.verify(token, JWT_SECRET);
    next();
  } catch {
    return sendError(res, 401, 'انتهت الجلسة. يرجى تسجيل الدخول مجدداً.');
  }
}

function adminPanelAuth(req, res, next) {
  try {
    const raw = String(req.headers.cookie || '')
      .split(';')
      .map((x) => x.trim())
      .find((x) => x.startsWith('admin_panel='));
    if (!raw) return sendError(res, 401, 'أدخل رمز لوحة الإدارة أولاً.');
    const token = decodeURIComponent(raw.slice('admin_panel='.length));
    const payload = jwt.verify(token, JWT_SECRET);
    if (payload.scope !== 'admin-panel') return sendError(res, 403, 'جلسة لوحة الإدارة غير صالحة.');
    next();
  } catch {
    return sendError(res, 401, 'انتهت جلسة لوحة الإدارة. أدخل الرمز مجدداً.');
  }
}

app.post('/api/admin/panel-login', (req, res) => {
  const supplied = String(req.body?.code || '');
  if (!ADMIN_PANEL_CODE) return sendError(res, 503, 'رمز لوحة الإدارة غير مضبوط في إعدادات Render.');
  const a = Buffer.from(supplied);
  const b = Buffer.from(ADMIN_PANEL_CODE);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b))
    return sendError(res, 401, 'رمز الدخول غير صحيح.');
  const token = jwt.sign({ scope: 'admin-panel' }, JWT_SECRET, { expiresIn: '8h' });
  res.cookie('admin_panel', token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    maxAge: 8 * 60 * 60 * 1000,
    path: '/',
  });
  noCache(res);
  res.json({ ok: true, message: 'تم فتح لوحة الإدارة.' });
});
app.post('/api/admin/panel-logout', (req, res) => {
  res.clearCookie('admin_panel', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/',
  });
  noCache(res);
  res.json({ ok: true });
});
app.get('/api/admin/panel-session', adminPanelAuth, (req, res) => {
  noCache(res);
  res.json({ ok: true });
});

app.get('/api/health', async (req, res) => {
  try {
    await db.command({ ping: 1 });
    noCache(res);
    res.json({ ok: true, database: DB_NAME, connected: true });
  } catch (e) {
    console.error('Health check failed:', e.message);
    sendError(res, 503, 'قاعدة البيانات غير متصلة حالياً.');
  }
});

// Manual email/password registration. Existing Darsi collections are retained.
app.post('/api/auth/register', async (req, res) => {
  try {
    const fullName = String(req.body?.fullName || '')
      .trim()
      .replace(/\s+/g, ' ');
    const email = String(req.body?.email || '')
      .trim()
      .toLowerCase();
    const password = req.body?.password;
    const accountType = ['student', 'teacher'].includes(req.body?.accountType)
      ? req.body.accountType
      : 'student';
    if (fullName.length < 3 || fullName.length > 120) return sendError(res, 400, 'يرجى كتابة الاسم الكامل.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return sendError(res, 400, 'البريد الإلكتروني غير صحيح.');
    if (typeof password !== 'string' || password.length < 8)
      return sendError(res, 400, 'كلمة المرور يجب أن تكون 8 أحرف على الأقل.');
    const col = db.collection('manual_accounts');
    const existing = await col.findOne({ email });
    if (existing) return sendError(res, 409, 'هذا البريد مسجل مسبقاً. جرّب تسجيل الدخول.');
    const passwordHash = await bcrypt.hash(password, 12);
    const now = new Date();
    const account = {
      name: fullName,
      fullName,
      email,
      passwordHash,
      accountType,
      provider: 'manual',
      status: 'approved',
      createdAt: now,
      updatedAt: now,
    };
    const result = await col.insertOne(account);
    setSession(res, { sub: String(result.insertedId), provider: 'manual' });
    noCache(res);
    res
      .status(201)
      .json({
        message: 'تم إنشاء الحساب وتفعيله بنجاح.',
        user: publicUser({ ...account, _id: result.insertedId }),
      });
  } catch (e) {
    if (e.code === 11000) return sendError(res, 409, 'هذا البريد مسجل مسبقاً. جرّب تسجيل الدخول.');
    console.error('Manual registration failed:', e.message);
    sendError(res, 500, 'تعذر إنشاء الحساب. تحقق من اتصال قاعدة البيانات.');
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const email = String(req.body?.email || '')
      .trim()
      .toLowerCase();
    const password = String(req.body?.password || '');
    if (!email || !password) return sendError(res, 400, 'أدخل البريد الإلكتروني وكلمة المرور.');
    const account = await db.collection('manual_accounts').findOne({ email });
    if (!account || !account.passwordHash || !(await bcrypt.compare(password, account.passwordHash))) {
      return sendError(res, 401, 'البريد الإلكتروني أو كلمة المرور غير صحيحة.');
    }
    setSession(res, { sub: String(account._id), provider: 'manual' });
    noCache(res);
    res.json({ message: 'تم تسجيل الدخول.', user: publicUser(account) });
  } catch (e) {
    console.error('Manual login failed:', e.message);
    sendError(res, 500, 'تعذر تسجيل الدخول حالياً.');
  }
});

app.get('/api/auth/google/config', (req, res) => {
  noCache(res);
  res.json({ configured: Boolean(GOOGLE_CLIENT_ID), clientId: GOOGLE_CLIENT_ID });
});
app.post('/api/auth/google', async (req, res) => {
  try {
    if (!GOOGLE_CLIENT_ID)
      return sendError(res, 503, 'تسجيل Google غير مفعّل بعد. أضف GOOGLE_CLIENT_ID في Render.');
    const credential = String(req.body?.credential || '');
    if (!credential || credential.length > 12000) return sendError(res, 400, 'تعذر استلام بيانات Google.');
    const ticket = await googleClient.verifyIdToken({ idToken: credential, audience: GOOGLE_CLIENT_ID });
    const g = ticket.getPayload();
    if (!g?.sub || !g?.email || !g.email_verified) return sendError(res, 401, 'تعذر التحقق من حساب Google.');
    const now = new Date();
    const account = {
      googleId: String(g.sub),
      email: String(g.email).toLowerCase(),
      name: String(g.name || g.given_name || 'طالب').slice(0, 120),
      fullName: String(g.name || g.given_name || 'طالب').slice(0, 120),
      picture: String(g.picture || '').slice(0, 1000),
      provider: 'google',
      accountType: 'student',
      status: 'approved',
      updatedAt: now,
    };
    await db
      .collection('google_accounts')
      .updateOne(
        { googleId: account.googleId },
        { $set: account, $setOnInsert: { createdAt: now } },
        { upsert: true }
      );
    setSession(res, { sub: account.googleId, provider: 'google' });
    noCache(res);
    res.json({ message: 'تم تسجيل الدخول بواسطة Google.', user: publicUser(account) });
  } catch (e) {
    console.error('Google sign-in failed:', e.message);
    sendError(res, 401, 'فشل تسجيل الدخول بواسطة Google. تأكد من إعداد Client ID والدومين.');
  }
});

app.get('/api/auth/me', async (req, res) => {
  try {
    const token = getToken(req);
    if (!token) return sendError(res, 401, 'لا توجد جلسة دخول.');
    const session = jwt.verify(token, JWT_SECRET);
    let account;
    if (session.provider === 'google') {
      account = await db.collection('google_accounts').findOne({ googleId: session.sub });
    } else {
      const { ObjectId } = require('mongodb');
      if (!ObjectId.isValid(session.sub)) return sendError(res, 401, 'الجلسة غير صالحة.');
      account = await db.collection('manual_accounts').findOne({ _id: new ObjectId(session.sub) });
    }
    if (!account) return sendError(res, 401, 'الحساب غير موجود.');
    noCache(res);
    res.json({ user: publicUser(account) });
  } catch (e) {
    noCache(res);
    res.status(401).json({ message: 'يرجى تسجيل الدخول مجدداً.' });
  }
});

// Administrative requests: submitted by signed-in users and visible only to the configured administrator.
async function currentAccount(session) {
  if (session.provider === 'google')
    return db.collection('google_accounts').findOne({ googleId: session.sub });
  const { ObjectId } = require('mongodb');
  if (!ObjectId.isValid(session.sub)) return null;
  return db.collection('manual_accounts').findOne({ _id: new ObjectId(session.sub) });
}
async function requireAdmin(req, res, next) {
  try {
    const account = await currentAccount(req.session);
    const adminEmail = String(process.env.ADMIN_EMAIL || '')
      .trim()
      .toLowerCase();
    if (!adminEmail) return sendError(res, 503, 'لوحة الإدارة غير مهيأة. يجب ضبط ADMIN_EMAIL في Render.');
    if (!account || String(account.email || '').toLowerCase() !== adminEmail)
      return sendError(res, 403, 'هذه اللوحة مخصصة للإدارة فقط.');
    req.adminAccount = account;
    next();
  } catch (e) {
    console.error('Admin authorization failed:', e.message);
    sendError(res, 500, 'تعذر التحقق من صلاحيات الإدارة.');
  }
}
app.post('/api/admin-requests', auth, async (req, res) => {
  try {
    const title = String(req.body?.title || '')
      .trim()
      .slice(0, 140);
    const category = String(req.body?.category || 'طلب آخر')
      .trim()
      .slice(0, 80);
    const details = String(req.body?.details || '')
      .trim()
      .slice(0, 5000);
    if (title.length < 4 || details.length < 10)
      return sendError(res, 400, 'اكتب عنوان الطلب وتفاصيل واضحة (10 أحرف على الأقل).');
    const account = await currentAccount(req.session);
    if (!account) return sendError(res, 401, 'تعذر تحديد حسابك. سجل الدخول مجدداً.');
    const now = new Date();
    const doc = {
      title,
      category,
      details,
      requesterId: String(account._id || account.googleId),
      requesterName: String(account.fullName || account.name || 'مستخدم'),
      requesterEmail: String(account.email || ''),
      status: 'قيد المراجعة',
      adminReply: '',
      createdAt: now,
      updatedAt: now,
    };
    const result = await db.collection('administrative_requests').insertOne(doc);
    noCache(res);
    res
      .status(201)
      .json({ message: 'تم إرسال طلبك إلى الإدارة بنجاح.', request: { ...doc, _id: result.insertedId } });
  } catch (e) {
    console.error('Administrative request submission failed:', e.message);
    sendError(res, 500, 'تعذر إرسال الطلب حالياً.');
  }
});
app.get('/api/admin-requests/mine', auth, async (req, res) => {
  try {
    const account = await currentAccount(req.session);
    if (!account) return sendError(res, 401, 'الحساب غير موجود.');
    const id = String(account._id || account.googleId);
    const requests = await db
      .collection('administrative_requests')
      .find({ requesterId: id })
      .sort({ createdAt: -1 })
      .limit(100)
      .toArray();
    noCache(res);
    res.json({ requests });
  } catch (e) {
    console.error(e);
    sendError(res, 500, 'تعذر تحميل طلباتك.');
  }
});
// Some multipart clients encode filenames in UTF-8 while parsers read Latin-1.
function bookletName(filename) {
  const raw = String(filename || 'booklet');
  if (/[^\u0000-\u00ff]/.test(raw)) return raw;
  const decoded = Buffer.from(raw, 'latin1').toString('utf8');
  return decoded.includes('\ufffd') ? raw : decoded;
}
// Booklets: students can view published records; only the separate admin panel can manage them.
app.get('/api/booklets', auth, async (req, res) => {
  try {
    const booklets = await db
      .collection('study_booklets')
      .find({})
      .sort({ createdAt: -1 })
      .limit(500)
      .toArray();
    noCache(res);
    res.json({
      booklets: booklets.map((b) => (b.fileName ? { ...b, fileName: bookletName(b.fileName) } : b)),
    });
  } catch (e) {
    console.error('Load booklets failed:', e.message);
    sendError(res, 500, 'تعذر تحميل الملازم حالياً.');
  }
});
app.get('/api/admin/booklets', adminPanelAuth, async (req, res) => {
  try {
    const booklets = await db
      .collection('study_booklets')
      .find({})
      .sort({ createdAt: -1 })
      .limit(500)
      .toArray();
    noCache(res);
    res.json({
      booklets: booklets.map((b) => (b.fileName ? { ...b, fileName: bookletName(b.fileName) } : b)),
    });
  } catch (e) {
    console.error('Admin load booklets failed:', e.message);
    sendError(res, 500, 'تعذر تحميل الملازم.');
  }
});
app.post(
  '/api/admin/booklets',
  adminPanelAuth,
  (req, res, next) => {
    bookletUpload.single('file')(req, res, (err) => {
      if (err)
        return sendError(res, err.code === 'LIMIT_FILE_SIZE' ? 413 : 400, err.message || 'تعذر قراءة الملف.');
      next();
    });
  },
  async (req, res) => {
    let uploadedId = null;
    try {
      const title = String(req.body?.title || '')
        .trim()
        .slice(0, 180);
      const subject = String(req.body?.subject || '')
        .trim()
        .slice(0, 120);
      const stage = String(req.body?.stage || '')
        .trim()
        .slice(0, 120);
      const description = String(req.body?.description || '')
        .trim()
        .slice(0, 1000);
      const externalUrl = String(req.body?.url || '')
        .trim()
        .slice(0, 2000);
      if (title.length < 2) return sendError(res, 400, 'اكتب اسم الملزمة.');
      if (!req.file && !externalUrl) return sendError(res, 400, 'ارفع ملف الملزمة أو أدخل رابطاً.');
      let url = externalUrl;
      if (req.file) {
        req.file.originalname = bookletName(req.file.originalname);
        const bucket = new GridFSBucket(db, { bucketName: 'study_booklet_files' });
        uploadedId = new ObjectId();
        await new Promise((resolve, reject) => {
          const stream = bucket.openUploadStreamWithId(uploadedId, req.file.originalname, {
            contentType: req.file.mimetype,
            metadata: { title, uploadedAt: new Date() },
          });
          stream.on('error', reject);
          stream.on('finish', resolve);
          stream.end(req.file.buffer);
        });
        url = `/api/booklets/file/${uploadedId.toString()}`;
      } else {
        let parsed;
        try {
          parsed = new URL(externalUrl);
        } catch {
          return sendError(res, 400, 'أدخل رابطاً صحيحاً للملزمة.');
        }
        if (!['http:', 'https:'].includes(parsed.protocol))
          return sendError(res, 400, 'الرابط يجب أن يبدأ بـ https أو http.');
        url = parsed.toString();
      }
      const doc = {
        title,
        subject,
        stage,
        description,
        url,
        fileId: uploadedId ? uploadedId.toString() : null,
        fileName: req.file?.originalname || null,
        fileType: req.file?.mimetype || null,
        createdAt: new Date(),
      };
      const result = await db.collection('study_booklets').insertOne(doc);
      noCache(res);
      res
        .status(201)
        .json({ message: 'تمت إضافة الملزمة بنجاح.', booklet: { ...doc, _id: result.insertedId } });
    } catch (e) {
      if (uploadedId) {
        try {
          await new GridFSBucket(db, { bucketName: 'study_booklet_files' }).delete(uploadedId);
        } catch {}
      }
      console.error('Add booklet failed:', e.message);
      sendError(res, 500, 'تعذرت إضافة الملزمة.');
    }
  }
);
app.get(
  '/api/booklets/file/:id',
  (req, res, next) => {
    if (req.headers.cookie?.split(';').some((c) => c.trim().startsWith('admin_panel=')) && !getToken(req))
      return adminPanelAuth(req, res, next);
    return auth(req, res, next);
  },
  async (req, res) => {
    try {
      if (!ObjectId.isValid(req.params.id)) return sendError(res, 400, 'معرّف الملف غير صحيح.');
      const bucket = new GridFSBucket(db, { bucketName: 'study_booklet_files' });
      const file = await db
        .collection('study_booklet_files.files')
        .findOne({ _id: new ObjectId(req.params.id) });
      if (!file) return sendError(res, 404, 'الملف غير موجود.');
      noCache(res);
      res.set('Content-Type', file.contentType || 'application/octet-stream');
      res.set('X-Content-Type-Options', 'nosniff');
      res.set('Content-Length', String(file.length));
      const disposition = req.query.download === '1' ? 'attachment' : 'inline';
      res.set(
        'Content-Disposition',
        `${disposition}; filename*=UTF-8''${encodeURIComponent(bookletName(file.filename))}`
      );
      bucket
        .openDownloadStream(file._id)
        .on('error', (err) => {
          if (!res.headersSent) sendError(res, 500, 'تعذر فتح الملف.');
          else res.destroy(err);
        })
        .pipe(res);
    } catch (e) {
      console.error('Booklet file read failed:', e.message);
      sendError(res, 500, 'تعذر فتح الملف.');
    }
  }
);
app.delete('/api/admin/booklets/:id', adminPanelAuth, async (req, res) => {
  try {
    if (!ObjectId.isValid(req.params.id)) return sendError(res, 400, 'معرّف الملزمة غير صحيح.');
    const result = await db
      .collection('study_booklets')
      .findOneAndDelete({ _id: new ObjectId(req.params.id) });
    const deleted = result?.value || result;
    if (!deleted) return sendError(res, 404, 'الملزمة غير موجودة.');
    if (deleted.fileId && ObjectId.isValid(deleted.fileId)) {
      try {
        await new GridFSBucket(db, { bucketName: 'study_booklet_files' }).delete(
          new ObjectId(deleted.fileId)
        );
      } catch (e) {
        console.error('Booklet file delete failed:', e.message);
      }
    }
    noCache(res);
    res.json({ message: 'تم حذف الملزمة.' });
  } catch (e) {
    console.error('Delete booklet failed:', e.message);
    sendError(res, 500, 'تعذر حذف الملزمة.');
  }
});

app.get('/api/admin/requests', adminPanelAuth, async (req, res) => {
  try {
    const requests = await db
      .collection('administrative_requests')
      .find({})
      .sort({ createdAt: -1 })
      .limit(500)
      .toArray();
    noCache(res);
    res.json({ requests });
  } catch (e) {
    console.error(e);
    sendError(res, 500, 'تعذر تحميل الطلبات الإدارية.');
  }
});
app.patch('/api/admin/requests/:id', adminPanelAuth, async (req, res) => {
  try {
    const { ObjectId } = require('mongodb');
    if (!ObjectId.isValid(req.params.id)) return sendError(res, 400, 'رقم الطلب غير صحيح.');
    const status = String(req.body?.status || '');
    const adminReply = String(req.body?.adminReply || '')
      .trim()
      .slice(0, 3000);
    if (!['قيد المراجعة', 'قيد الإنجاز', 'مكتمل', 'مرفوض'].includes(status))
      return sendError(res, 400, 'حالة الطلب غير صحيحة.');
    const result = await db
      .collection('administrative_requests')
      .findOneAndUpdate(
        { _id: new ObjectId(req.params.id) },
        { $set: { status, adminReply, updatedAt: new Date() } },
        { returnDocument: 'after' }
      );
    if (!result) return sendError(res, 404, 'الطلب غير موجود.');
    noCache(res);
    res.json({ request: result });
  } catch (e) {
    console.error(e);
    sendError(res, 500, 'تعذر تحديث الطلب.');
  }
});

app.post('/api/auth/logout', (req, res) => {
  res.clearCookie('ibn_session', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
  });
  noCache(res);
  res.json({ message: 'تم تسجيل الخروج.' });
});

require('./admin-insights').register({
  app, adminPanelAuth, database: () => db, noCache, sendError,
});
const facultyIndexes = require('./faculty').register({
  app, database: () => db, auth, currentAccount, publicUser, adminPanelAuth,
  noCache, sendError, jwt, ObjectId,
  secret: crypto.createHmac('sha256', JWT_SECRET || '').update('faculty-inbox-v1').digest(),
});
const campus = require('./campus')({
  app,
  auth,
  adminPanelAuth,
  currentAccount,
  publicUser,
  noCache,
  sendError,
  database: () => db,
});
// Public change markers only. Content continues to require an authenticated session.
const mobileRelease = crypto.createHash('sha256').update(process.env.RENDER_GIT_COMMIT ||
  ['server.js','index.html','ibn_alhaytham_student_portal.html','assets/portal.js','assets/login.js'].filter(f=>require('fs').existsSync(path.join(__dirname,f)))
    .map(f => require('fs').readFileSync(path.join(__dirname,f),'utf8')).join('\n')).digest('hex').slice(0,24);
let mobileSnapshot, mobileRefresh, mobileExpires=0;
async function mobileUpdates() {
  const accounts = db.collection('google_accounts');
  const owners = [null];
  const ownerHash = '0913e91eebde52bdcfbd6336e9062b4614097f26df523dc5fb285de672f7484f';
  for await (const account of accounts.find({email:/^kte/},{projection:{email:1}})) {
    if (crypto.createHash('sha256').update(account.email).digest('hex') === ownerHash) {
      owners.push(String(account._id));
      break;
    }
  }
  const recent = async (name, filter) => (await db.collection(name).find(filter,{projection:{_id:1}})
    .sort({_id:-1}).limit(32).toArray()).map(row=>String(row._id));
  const [posts,books] = await Promise.all([
    recent('campus_posts',{owner:{$in:owners}}), recent('study_booklets',{})
  ]);
  mobileSnapshot = {release:mobileRelease,posts,books};
  mobileExpires = Date.now()+15000;
  return mobileSnapshot;
}
// Only event identifiers are sent to FCM. The portal authorizes access to content.
const fcmFile='/etc/secrets/firebase.json';
let fcmClient;
function fcmEnabled(){return require('fs').existsSync(fcmFile);}
async function sendMobilePush(kind,id){
  if(!fcmEnabled()||!['posts','books','release'].includes(kind)||!/^[a-f0-9]{24}$/.test(id))return;
  if(!fcmClient){
    const credentials=JSON.parse(require('fs').readFileSync(fcmFile,'utf8'));
    if(credentials.project_id!=='ibn-alhaytham'||credentials.type!=='service_account')throw Error('Unexpected Firebase project');
    const {GoogleAuth}=require('google-auth-library');
    fcmClient=new GoogleAuth({credentials, scopes:['https://www.googleapis.com/auth/firebase.messaging']});
  }
  const client=await fcmClient.getClient();
  await client.request({
    url:'https://fcm.googleapis.com/v1/projects/ibn-alhaytham/messages:send',
    method:'POST',timeout:10000,
    data:{message:{topic:'campus_official_v1',data:{kind,id},
      android:{priority:'HIGH',ttl:'3600s',restricted_package_name:'sbs.dleneiq.campus'}}}
  });
}
function pushError(e){console.warn('FCM delivery failed',e.response?.status||'configuration or network');}
async function pushPublication(kind,id){
  if(!fcmEnabled()||!id)return;
  const snapshot=await readMobile();
  if(snapshot[kind]?.includes(id))await sendMobilePush(kind,id);
}
async function pushDeployment(){
  if(!fcmEnabled())return;
  const history=db.collection('mobile_push_releases');
  const claim=await history.updateOne({_id:mobileRelease},{$setOnInsert:{createdAt:new Date()}},{upsert:true});
  if(!claim.upsertedCount)return;
  try{await sendMobilePush('release',mobileRelease);}
  catch(e){await history.deleteOne({_id:mobileRelease});throw e;}
}

const mobileWaiters = new Set();
let mobileEpoch=0;
function mobileTag(data) {
  return [data.release,data.posts[0]||'0',data.books[0]||'0'].join('.');
}
async function readMobile() {
  if(!mobileRefresh && Date.now()>=mobileExpires){
    mobileRefresh=(async()=>{
      let epoch;
      do {
        epoch=mobileEpoch;
        await mobileUpdates();
      } while(epoch!==mobileEpoch);
      for(const wake of mobileWaiters) wake();
    })().finally(()=>{mobileRefresh=null;});
  }
  await mobileRefresh;
  return mobileSnapshot;
}
function invalidateMobile(){
  mobileEpoch++;
  mobileExpires=0;
  if(mobileWaiters.size)readMobile().catch(()=>{mobileExpires=0;});
}
app.get('/api/mobile/updates',async (req,res)=>{
  noCache(res);
  try {
    const data=await readMobile();
    if(res.destroyed)return;
    const since=req.query?.since;
    if(since!==mobileTag(data)||mobileWaiters.size>=3000)return res.json(data);
    const cleanup=()=>{clearTimeout(timer);mobileWaiters.delete(wake);};
    const finish=()=>{cleanup();if(!res.destroyed&&!res.headersSent)res.json(mobileSnapshot);};
    const wake=()=>{if(mobileTag(mobileSnapshot)!==since)finish();};
    const timer=setTimeout(finish,24000);
    res.once('close',cleanup);
    mobileWaiters.add(wake);
  } catch {sendError(res,503,'تعذّر جلب التحديثات.');}
});
app.use('/api', (req, res) => sendError(res, 404, 'الخدمة غير موجودة.'));
app.get('/', (req, res) => {
  noCache(res);
  res.sendFile(path.join(__dirname, 'index.html'));
});
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (err.type === 'entity.too.large') return sendError(res, 413, 'حجم الطلب كبير جداً.');
  sendError(res, 400, 'تعذرت قراءة الطلب.');
});

async function start() {
  if (!MONGODB_URI) throw new Error('Missing MONGODB_URI environment variable');
  if (!JWT_SECRET || JWT_SECRET.length < 32) throw new Error('JWT_SECRET must be at least 32 characters');
  const client = new MongoClient(MONGODB_URI, { serverSelectionTimeoutMS: 20000 });
  await client.connect();
  db = client.db(DB_NAME);
  await db.command({ ping: 1 });
  console.log('MongoDB connected:', DB_NAME);
  // Indexes are limited to the new login fields; existing student collections are untouched.
  await db.collection('manual_accounts').createIndex({ email: 1 }, { unique: true, sparse: true });
  await db.collection('google_accounts').createIndex({ googleId: 1 }, { unique: true, sparse: true });
  await campus.indexes();
  await facultyIndexes();
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on ${PORT}`);
    pushDeployment().catch(pushError);
  });
}
start().catch((e) => {
  console.error('Startup failed:', e);
  process.exit(1);
});
