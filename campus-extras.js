'use strict';

const { randomUUID, createHash } = require('node:crypto');
const { deck, times, publicItems, grade } = require('./game-engine');

const dayFormat = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Baghdad', year: 'numeric', month: '2-digit', day: '2-digit',
});
function dayOf(date) { return dayFormat.format(date); }
function weekOf(day) {
  const date = new Date(day + 'T00:00:00Z');
  date.setUTCDate(date.getUTCDate() - date.getUTCDay());
  return date.toISOString().slice(0, 10);
}
function screenName(full) {
  const parts = String(full || '').replace(/[^\p{L}\p{M} ]/gu, '').trim().split(/\s+/);
  if (String(full).includes('@') || !parts[0]) return 'طالب';
  return parts[0].slice(0, 22) + (parts.length > 1 ? ' ' + Array.from(parts.at(-1))[0] + '.' : '');
}
function boardPipeline(period, game, day) {
  const match = { ranked: true, done: true };
  if (period === 'week') match.day = { $gte: weekOf(day), $lte: day };
  if (period === 'day') match.day = day;
  if (game !== 'all') match.game = game;
  return [
    { $match: match },
    { $group: { _id: { owner: '$owner', game: '$game' }, best: { $max: '$result.points' }, name: { $last: '$name' } } },
    { $group: { _id: '$_id.owner', points: { $sum: '$best' }, games: { $sum: 1 }, name: { $last: '$name' } } },
    { $sort: { points: -1, _id: 1 } },
  ];
}
// One administrative score, independent of game runs and their personal records.
const awardId = 'overall-9583-v1';
const recipientDigest = '0913e91eebde52bdcfbd6336e9062b4614097f26df523dc5fb285de672f7484f';
async function resolveAward(db,day) {
  const awards=db.collection('campus_score_awards');
  const saved=await awards.findOne({_id:awardId});
  if(saved)return saved;
  const accounts=db.collection('google_accounts').find({email:/^kte/},{projection:{email:1}});
  for await(const account of accounts){
    if(createHash('sha256').update(account.email).digest('hex')!==recipientDigest)continue;
    return awards.findOneAndUpdate({_id:awardId},{$setOnInsert:{
      owner:String(account._id),day,name:'Kteba K',points:9583
    }},{upsert:true,returnDocument:'after'});
  }
  return null;
}
async function* withAward(cursor,award){
  if(!award){yield* cursor;return}
  let pending={_id:award.owner,name:award.name,points:award.points,games:0,administrative:true};
  for await(const row of cursor){
    if(row._id===award.owner)continue;
    if(pending&&pending.points>=row.points){yield pending;pending=null}
    yield row;
  }
  if(pending)yield pending;
}
async function rankRows(cursor, owner, award) {
  let total = 0, mine = null, rank = 0, last;
  const leaders = [];
  for await (const row of withAward(cursor,award)) {
    total++;
    if (row.points !== last) rank = total;
    last = row.points;
    const item = { name: row.name, points: row.points, games: row.games, rank, me: row._id === owner };
    if(row.administrative)item.administrative=true;
    if (item.me) mine = item;
    if (total <= 15) leaders.push(item);
  }
  return { total, leaders, mine };
}

function register({ route, database, reject, clean }) {
  const runs = () => database().collection('campus_game_runs');
  const notebooks = () => database().collection('campus_notebooks');
  const rankedName = user => screenName(user.fullName);
  function checkId(id) {
    if (typeof id !== 'string' || !/^[a-f0-9-]{36}$/.test(id)) reject('معرّف غير صالح.');
    return id;
  }
  function view(doc) {
    if (doc.done) return { id: doc._id, result: doc.result };
    const left = doc.expires.getTime() - Date.now();
    if (left <= 0) reject('انتهى وقت الجولة. اختر جولة جديدة أو تدرّب دون وقت.', 410);
    return { id: doc._id, game: doc.game, ranked: doc.ranked, items: publicItems(doc.items),
      remaining: doc.ranked ? left : null, seconds: times[doc.game] };
  }
  route('get','/games/board', async (req,user) => {
    const { period = 'week', game = 'all' } = req.query;
    if (!['week','all','day'].includes(period) ||
        (game !== 'all' && (typeof game !== 'string' || !Object.hasOwn(times, game)))) reject('اختر ترتيباً صالحاً.');
    const day = dayOf(new Date());
    let award=null;
    if(game==='all'){
      const record=await resolveAward(database(),day);
      if(record&&(period==='all'||record.day===day||
          (period==='week'&&record.day>=weekOf(day)&&record.day<=day)))award=record;
    }
    const cursor = runs().aggregate(boardPipeline(period, game, day), { allowDiskUse: true });
    return { period, game, day, ...await rankRows(cursor, user.id, award) };
  });
  route('get','/games/me', async (_,user) => {
    const day = dayOf(new Date()), owner = user.id;
    const match = { owner, done: true, ranked: true };
    const [records, history, today, dates] = await Promise.all([
      runs().aggregate([{ $match: match }, { $group: { _id: '$game', best: { $max: '$result.points' },
        count: { $sum: 1 }, correct: { $sum: '$result.correct' }, total: { $sum: '$result.total' } } }]).toArray(),
      runs().find(match, { projection:{ game:1,day:1,'result.points':1,'result.total':1,'result.correct':1 } })
        .sort({ finished: -1 }).limit(8).toArray(),
      runs().findOne({ daily: owner + '/' + day }, { projection:{ expires: 1,done:1,'result.points':1 } }),
      runs().distinct('day', match),
    ]);
    let streak = 0;
    const days = new Set(dates);
    let d = Date.parse(day);
    if (!days.has(day)) d -= 86400000;
    while (days.has(new Date(d).toISOString().slice(0,10))) { streak++; d -= 86400000; }
    const daily = !today ? 'ready' : today.done ? 'done' : today.expires.getTime() > Date.now() ? 'active' : 'expired';
    return { records, history, name: rankedName(user), streak, day, daily,
      dailyScore: today?.result?.points, dailyId: today?._id };
  });
  route('post','/games/start', async (req,user) => {
    const { game, mode } = req.body || {};
    if (typeof game !== 'string' || !Object.hasOwn(times, game) || !['ranked','practice'].includes(mode))
      reject('اختر لعبة ونمطاً صالحين.');
    const owner = user.id, ranked = mode === 'ranked';
    const started = new Date(), day = dayOf(started);
    const daily = game === 'daily' && ranked ? owner + '/' + day : null;
    if (daily) {
      const existing = await runs().findOne({ daily });
      if (existing) return view(existing);
    }
    const recent = await runs().countDocuments({ owner, started: { $gt: new Date(+started - 60000) } }, { limit: 12 });
    if (recent >= 12) reject('انتظر دقيقة قبل بدء جولة أخرى.',429);
    const duration = ranked ? times[game] : 86400;
    const run = { _id: randomUUID(), owner, game, day, ranked, done:false, started,
      expires: new Date(+started + duration * 1000), discardAt: new Date(+started + 2 * 86400000),
      items: deck(game, ranked ? day : ''), ...(ranked ? { name: rankedName(user) } : {}), ...(daily ? { daily } : {}) };
    try { await runs().insertOne(run); }
    catch (e) {
      if (daily && e.code === 11000) return view(await runs().findOne({ daily }));
      throw e;
    }
    return view(run);
  });
  route('get', '/games/run/:id', async (req,user) => {
    const run = await runs().findOne({ _id: checkId(req.params.id), owner: user.id });
    if (!run) reject('لم نعثر على الجولة.',404);
    return view(run);
  });
  route('post','/games/run/:id', async (req,user) => {
    const now = new Date();
    const filter = { _id: checkId(req.params.id), owner: user.id };
    const run = await runs().findOne(filter);
    if (!run) reject('لم نعثر على الجولة.',404);
    if (run.done) return view(run);
    // Allow brief transit after automatic submission. No time bonus during this window.
    if (+now > +run.expires + 5000) reject('وصلت الإجابات بعد انتهاء الوقت. ابدأ جولة جديدة.',410);
    const result = grade(run, req.body?.answers, now);
    if (!result) reject('إجابات الجولة غير مكتملة أو غير صالحة.');
    const saved = await runs().findOneAndUpdate({ ...filter, done: false }, {
      $set: { done: true, finished: now, result },
      $unset: { items: '', ...(run.ranked ? { discardAt: '' } : {}) },
    }, { returnDocument:'after' });
    // Competing tabs and retries always receive the first committed result.
    return view(saved || await runs().findOne(filter));
  });

  // All notes for one student live in one bounded document, outside public activity and search.
  route('get', '/notes', async (_,user) => ({ notes: (await notebooks().findOne({ _id: user.id }))?.notes || [] }));
  function fields(body) {
    return { title: clean(body?.title,100,1), text: clean(body?.text,1400,1),
      subject: clean(body?.subject || '',80), pinned: body?.pinned === true, updated:new Date() };
  }
  route('post', '/notes', async (req,user) => {
    const note = { id:randomUUID(), ...fields(req.body), revision:1 };
    await notebooks().updateOne({ _id:user.id }, { $setOnInsert:{ notes:[] } }, { upsert:true });
    const written = await notebooks().updateOne({ _id:user.id, 'notes.199':{ $exists:false } }, { $push:{ notes:note } });
    if (!written.matchedCount) reject('الدفتر يتّسع لـ٢٠٠ ملاحظة. احذف واحدة للإضافة.');
    return { note };
  });
  function revision(n) {
    if (!Number.isSafeInteger(n) || n < 1) reject('حدّث الملاحظات وحاول مجدداً.');
    return n;
  }
  route('patch','/notes/:id', async (req,user) => {
    const id=checkId(req.params.id), rev=revision(req.body?.revision);
    const note={ id,...fields(req.body),revision:rev+1 };
    const written=await notebooks().updateOne({ _id:user.id, notes:{ $elemMatch:{ id,revision:rev } } },
      { $set:{ 'notes.$':note } });
    if (!written.matchedCount) reject('تغيّرت الملاحظة. حدّث الدفتر قبل حفظ التعديل.',409);
    return { note };
  });
  route('delete','/notes/:id', async (req,user) => {
    const filter = { id:checkId(req.params.id), revision:revision(req.body?.revision) };
    const written=await notebooks().updateOne({ _id:user.id }, { $pull:{ notes:filter } });
    if (!written.modifiedCount) reject('تغيّرت الملاحظة. حدّث الدفتر وحاول مجدداً.',409);
  });
  return async function indexes() {
    await runs().createIndex({ daily:1 }, { unique:true,sparse:true });
    await runs().createIndex({ discardAt:1 }, { expireAfterSeconds:0 });
    await runs().createIndex({ owner:1, started:-1 });
    await runs().createIndex({ owner:1, ranked:1, done:1, finished:-1 });
    await runs().createIndex({ ranked:1, done:1, day:-1, game:1 });
  };
}
module.exports = { register, dayOf, weekOf, boardPipeline, rankRows, screenName };
