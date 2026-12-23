const express = require('express');
const { MongoClient } = require('mongodb');
const { OAuth2Client } = require('google-auth-library');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const path = require('path');

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '30kb' }));
app.use(express.static(__dirname, { extensions: ['html'] }));

const PORT = process.env.PORT || 10000;
const MONGODB_URI = process.env.MONGODB_URI;
const DB_NAME = process.env.DB_NAME || 'darsi'; // Preserve the existing Darsi database.
const JWT_SECRET = process.env.JWT_SECRET;
const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || '';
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
    picture: u.picture || ''
  };
}
function setSession(res, payload) {
  const token = jwt.sign(payload, JWT_SECRET, { expiresIn: '30d' });
  res.cookie('ibn_session', token, {
    httpOnly: true, secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax', maxAge: 30 * 24 * 60 * 60 * 1000, path: '/'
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
    const fullName = String(req.body?.fullName || '').trim().replace(/\s+/g, ' ');
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = req.body?.password;
    const accountType = ['student', 'teacher'].includes(req.body?.accountType) ? req.body.accountType : 'student';
    if (fullName.length < 3) return sendError(res, 400, 'يرجى كتابة الاسم الكامل.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return sendError(res, 400, 'البريد الإلكتروني غير صحيح.');
    if (typeof password !== 'string' || password.length < 8) return sendError(res, 400, 'كلمة المرور يجب أن تكون 8 أحرف على الأقل.');
    const col = db.collection('manual_accounts');
    const existing = await col.findOne({ email });
    if (existing) return sendError(res, 409, 'هذا البريد مسجل مسبقاً. جرّب تسجيل الدخول.');
    const passwordHash = await bcrypt.hash(password, 12);
    const now = new Date();
    const account = {
      name: fullName, fullName, email, passwordHash, accountType,
      provider: 'manual', status: 'approved', createdAt: now, updatedAt: now
    };
    const result = await col.insertOne(account);
    setSession(res, { sub: String(result.insertedId), provider: 'manual' });
    noCache(res);
    res.status(201).json({ message: 'تم إنشاء الحساب وتفعيله بنجاح.', user: publicUser({ ...account, _id: result.insertedId }) });
  } catch (e) {
    console.error('Manual registration failed:', e.message);
    sendError(res, 500, 'تعذر إنشاء الحساب. تحقق من اتصال قاعدة البيانات.');
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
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
    if (!GOOGLE_CLIENT_ID) return sendError(res, 503, 'تسجيل Google غير مفعّل بعد. أضف GOOGLE_CLIENT_ID في Render.');
    const credential = String(req.body?.credential || '');
    if (!credential || credential.length > 12000) return sendError(res, 400, 'تعذر استلام بيانات Google.');
    const ticket = await googleClient.verifyIdToken({ idToken: credential, audience: GOOGLE_CLIENT_ID });
    const g = ticket.getPayload();
    if (!g?.sub || !g?.email || !g.email_verified) return sendError(res, 401, 'تعذر التحقق من حساب Google.');
    const now = new Date();
    const account = {
      googleId: String(g.sub), email: String(g.email).toLowerCase(),
      name: String(g.name || g.given_name || 'طالب').slice(0, 120),
      fullName: String(g.name || g.given_name || 'طالب').slice(0, 120),
      picture: String(g.picture || '').slice(0, 1000),
      provider: 'google', accountType: 'student', status: 'approved', updatedAt: now
    };
    await db.collection('google_accounts').updateOne(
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
app.post('/api/auth/logout', (req, res) => {
  res.clearCookie('ibn_session', {
    httpOnly: true, secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax', path: '/'
  });
  noCache(res);
  res.json({ message: 'تم تسجيل الخروج.' });
});

app.get('*', (req, res) => res.sendFile(path.join(__dirname, 'index.html')));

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
  app.listen(PORT, '0.0.0.0', () => console.log(`Server listening on ${PORT}`));
}
start().catch(e => { console.error('Startup failed:', e); process.exit(1); });
