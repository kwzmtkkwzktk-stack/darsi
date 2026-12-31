'use strict';

// Read-only views of existing platform data. No page tracking or student activity log.
const DAY = 86_400_000;
const PAGE_SIZE = 20;
const ZONE = 'Asia/Baghdad';
const SOURCES = { manual: 'manual_accounts', google: 'google_accounts' };
const dateKey = new Intl.DateTimeFormat('sv-SE', {
  timeZone: ZONE, year: 'numeric', month: '2-digit', day: '2-digit',
});
// Older student records may have no accountType, as in publicUser().
const studentFilter = { accountType: { $in: ['student', null, ''] } };
const registered = { $convert: { input: '$createdAt', to: 'date', onError: null, onNull: null } };
const aggregationOptions = { allowDiskUse: true, maxTimeMS: 12000 };
function invalid() {
  throw Object.assign(Error('راجع المدّة أو خيارات البحث في سجلّ الطلبة.'), { status: 400 });
}
function period(days, now = new Date()) {
  if (![7, 30, 90].includes(days)) invalid();
  const today = Date.parse(dateKey.format(now) + 'T00:00:00+03:00');
  const start = new Date(today - (days - 1) * DAY);
  const before = new Date(+start - days * DAY);
  const dates = Array.from({ length: days }, (_, i) => dateKey.format(+start + i * DAY));
  return { days, now, start, before, dates };
}
function directoryOptions(input) {
  const { q = '', provider = 'all', days = 0, sort = 'recent', page = 1 } = input || {};
  if (typeof q !== 'string' || q.length > 120 || !['all','manual','google'].includes(provider) ||
      !['recent','oldest','name'].includes(sort) || ![0,7,30,90].includes(days) ||
      !Number.isSafeInteger(page) || page < 1 || page > 1_000_000) invalid();
  return { q: q.trim(), provider, days, sort, page };
}

// Treat search text as literal characters while accepting common Arabic spelling variants.
function namePattern(q) {
  const plain = q.normalize('NFC').replace(/[\u0640\u064B-\u065F\u0670\u0000]/g, '').trim();
  if (!plain) return '';
  return Array.from(plain.replace(/\s+/g, ' '), letter => {
    if (letter === ' ') return '\\s+';
    if (/[\u0621-\u063A\u0641-\u064A]/.test(letter)) {
      const group = letter.replace(/[أإآا]/, '[أإآا]').replace(/[يى]/, '[يى]').replace(/[هة]/, '[هة]');
      return group + '[\u0640\u064B-\u065F\u0670]*';
    }
    return letter.replace(/[.*+?^$|{}()[\]\\]/g, '\\$&');
  }).join('');
}

function directoryQuery(options, now = new Date()) {
  const { q, provider, days, sort, page } = options;
  const span = days ? period(days, now) : null;
  const pattern = namePattern(q);
  const trimmed = field => ({
    $trim: { input: { $convert: { input: field, to: 'string', onError: '', onNull: '' } } },
  });
  function source(type) {
    // Drop credentials, addresses and all other profile fields before joining collections.
    return [
      { $match: studentFilter },
      { $project: {
        name: { $let: {
          vars: { full: trimmed('$fullName') },
          in: { $cond: [{ $ne: ['$$full', ''] }, '$$full', trimmed('$name')] },
        } },
        provider: { $literal: type }, createdAt: registered,
      } },
      ...(span ? [{ $match: { createdAt: { $gte: span.start, $lte: now } } }] : []),
      ...(pattern ? [{ $match: { name: { $regex: pattern, $options: 'i' } } }] : []),
    ];
  }
  const first = provider === 'google' ? 'google' : 'manual';
  const ordering = sort === 'name' ? { name: 1, provider: 1, _id: 1 } :
    { createdAt: sort === 'oldest' ? 1 : -1, provider: 1, _id: 1 };
  const pipeline = [
    ...source(first),
    ...(provider === 'all'
      ? [{ $unionWith: { coll: SOURCES.google, pipeline: source('google') } }] : []),
    { $facet: {
      matches: [{ $count: 'total' }],
      rows: [
        { $sort: ordering }, { $skip: (page - 1) * PAGE_SIZE }, { $limit: PAGE_SIZE },
        { $project: { _id: 0, name: 1, provider: 1, createdAt: 1 } },
      ],
    } },
  ];
  return { collection: SOURCES[first], pipeline };
}

async function directory(db, input, now = new Date()) {
  const options = directoryOptions(input);
  const { collection, pipeline } = directoryQuery(options, now);
  const [result] = await db.collection(collection).aggregate(pipeline, {
    ...aggregationOptions, collation: { locale: 'ar', strength: 2 },
  }).toArray();
  const total = result?.matches?.[0]?.total || 0;
  const students = (result?.rows || []).map(row => {
    const name = String(row.name || '').replace(/[\u202A-\u202E\u2066-\u2069]/g, '').trim();
    return {
      name: !name || name.includes('@') ? 'اسم غير متوفر' : name.slice(0,120),
      provider: row.provider, createdAt: row.createdAt || null,
    };
  });
  return { students, total, page: options.page, pageSize: PAGE_SIZE };
}

const day = field => ({ $dateToString: { date: field, timezone: ZONE, format: '%Y-%m-%d' } });
function studentCounts(span) {
  // The null bucket keeps undated and older records in the lifetime counts only.
  return [
    { $match: studentFilter },
    { $project: { registered } },
    { $group: {
      _id: { $cond: [
        { $and: [{ $gte: ['$registered', span.before] }, { $lte: ['$registered', span.now] }] },
        day('$registered'), null,
      ] }, count: { $sum: 1 },
    } },
  ];
}
function activityCounts(span, games) {
  const dates = { $gte: span.before, $lte: span.now };
  return [
    { $match: games
      ? { ranked: true, done: true, finished: dates }
      : { kind: { $in: ['question','discussion','poll'] }, createdAt: dates } },
    { $group: {
      _id: { date: day(games ? '$finished' : '$createdAt'), kind: games ? '$game' : '$kind' },
      count: { $sum: 1 },
    } },
  ];
}

function summarize(span, data) {
  const series = span.dates.map(date => ({ date, registrations: 0, posts: 0, games: 0 }));
  const lookup = new Map(series.map(d => [d.date, d]));
  const previous = { registrations: 0, posts: 0, games: 0 };
  const providers = { manual: 0, google: 0 };
  const breakdown = { games: {}, posts: {} };
  const first = dateKey.format(span.before);
  function add(date, metric, count, kind) {
    const row = lookup.get(date);
    if (row) {
      row[metric] += count;
      if (kind && /^[a-z]{1,20}$/.test(kind) && !Object.hasOwn(Object.prototype, kind)) {
        const group = breakdown[metric];
        group[kind] = (group[kind] || 0) + count;
      }
    } else if (date && date >= first && date < span.dates[0]) {
      previous[metric] += count;
    }
  }
  for (const type of Object.keys(providers)) {
    for (const row of data[type]) {
      providers[type] += row.count;
      add(row._id, 'registrations', row.count);
    }
  }
  for (const metric of ['posts','games']) {
    for (const row of data[metric]) add(row._id.date, metric, row.count, row._id.kind);
  }
  return {
    asOf: span.now, days: span.days, providers, previous, series, breakdown,
    openRequests: data.openRequests, reportedPosts: data.reportedPosts, booklets: data.booklets,
  };
}

async function overview(db, days, now = new Date()) {
  const span = period(days, now);
  const rows = (name, pipeline) => db.collection(name).aggregate(pipeline, aggregationOptions).toArray();
  const count = (name, query) => db.collection(name).countDocuments(query, { maxTimeMS: 12000 });
  const [manual, google, posts, games, openRequests, reportedPosts, booklets] = await Promise.all([
    rows(SOURCES.manual, studentCounts(span)), rows(SOURCES.google, studentCounts(span)),
    rows('campus_posts', activityCounts(span, false)), rows('campus_game_runs', activityCounts(span, true)),
    count('administrative_requests', { status: { $in: ['قيد المراجعة','قيد الإنجاز'] } }),
    count('campus_posts', { 'reports.0': { $exists: true } }),
    count('study_booklets', {}),
  ]);
  return summarize(span, { manual, google, posts, games, openRequests, reportedPosts, booklets });
}

function register({ app, adminPanelAuth, database, noCache, sendError }) {
  const handle = fn => async (req, res) => {
    noCache(res);
    try {
      res.json(await fn(req));
    } catch (err) {
      if (err.status === 400) return sendError(res, 400, err.message);
      // Avoid logging names, input or database documents.
      console.error('Admin dashboard read failed', err.name, err.code);
      sendError(res, 500, 'تعذّر تحميل بيانات الإدارة. أعد المحاولة.');
    }
  };
  app.get('/api/admin/overview', adminPanelAuth, handle(req => {
    const size = req.query.days ?? '30';
    if (!['7','30','90'].includes(size)) invalid();
    return overview(database(), Number(size));
  }));
  // Search terms stay out of URLs, browser history and ordinary request logs.
  app.post('/api/admin/students', adminPanelAuth, handle(req => directory(database(), req.body)));
}

module.exports = { register, period, namePattern, directoryOptions, directoryQuery, directory, overview, summarize };
