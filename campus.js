'use strict';
const { ObjectId } = require('mongodb');
const { readUpload, prepareImage } = require('./community-image');
// Only request binary data when a member actually opens an image.
const postFields = { 'image.full': 0, 'image.thumb': 0 };

module.exports = function campus({
  app,
  auth,
  adminPanelAuth,
  currentAccount,
  publicUser,
  noCache,
  sendError,
  database,
}) {
  const posts = () => database().collection('campus_posts');
  const blocks = () => database().collection('campus_user_blocks');
  const planners = () => database().collection('campus_planners');
  const routes = '/api/campus';
  const moderation = '/api/admin/community';
  const idPattern = /^[a-f\d]{24}$/i;
  function reject(message, status = 400) {
    throw Object.assign(new Error(message), { clientStatus: status });
  }
  function objectId(value) {
    if (!idPattern.test(String(value))) reject('المعرّف غير صحيح.');
    return new ObjectId(String(value));
  }
  function clean(value, max, min = 0) {
    const s = typeof value === 'string' ? value.trim() : '';
    if (s.length < min || s.length > max) reject('راجع طول النص والحقول المطلوبة.');
    return s;
  }
  // Derive identity from the signed-in account. Public posts never include e-mail or voter lists.
  function route(method, suffix, fn, admin = false) {
    app[method]((admin ? moderation : routes) + suffix, admin ? adminPanelAuth : auth, async (req, res) => {
      noCache(res);
      try {
        let user = null;
        if (!admin) {
          const record = await currentAccount(req.session);
          if (!record) return sendError(res, 401, 'سجّل الدخول مجدداً.');
          user = publicUser(record);
          if(suffix.startsWith('/posts') || suffix==='/activity'){
            const pairs=await blocks().find({$or:[{by:user.id},{target:user.id}]},{projection:{by:1,target:1}}).toArray();
            user.hidden=pairs.map(x=>x.by===user.id?x.target:x.by);
            if(req.params.id && user.hidden.length && await posts().findOne({_id:objectId(req.params.id),owner:{$in:user.hidden}},{projection:{_id:1}}))reject('هذا المنشور غير متاح.',404);
          }
        }
        const result = await fn(req, user, admin, res);
        if (!res.headersSent) res.json(result || { ok: true });
      } catch (err) {
        if (err.clientStatus) return sendError(res, err.clientStatus, err.message);
        console.error('Campus API', method, suffix, err.message);
        sendError(res, 500, 'تعذّر إكمال العملية. أعد المحاولة.');
      }
    });
  }
  function present(doc, user) {
    if (!doc) reject('المنشور غير موجود أو تم حذفه.', 404);
    const { _id, kind, body, subject, name, createdAt, options, comments, likes, votes, reports } = doc;
    const myId = user?.id;
    const totals = options.map(() => 0);
    for (const vote of Object.values(votes)) totals[vote]++;
    return {
      _id,
      kind,
      body,
      subject,
      name,
      createdAt,
      options,
      totals,
      ...(doc.image ? { image: { width: doc.image.width, height: doc.image.height } } : {}),
      mine: !!user && myId === doc.owner,
      liked: likes.includes(myId),
      likeCount: likes.length,
      choice: votes[myId] ?? -1,
      reported: reports.includes(myId),
      ...(user ? {} : { reportCount: reports.length }),
      comments: comments.filter(c=>!user?.hidden?.includes(c.owner)).map((c) => ({
        _id: c._id,
        body: c.body,
        name: c.name,
        createdAt: c.createdAt,
        mine: !!user && c.owner === myId,
      })),
    };
  }
  async function list(req, user) {
    const filter = user?.hidden?.length ? {owner:{$nin:user.hidden}} : {};
    const { before, kind } = req.query;
    if (before) filter._id = { $lt: objectId(before) };
    if (['question', 'discussion', 'poll', 'news'].includes(kind)) filter.kind = kind;
    if (kind === 'mine' && user) filter.owner = user.id;
    if (kind === 'reported' && !user) filter['reports.0'] = { $exists: true };
    if (kind === 'saved' && user) {
      const planner = await planners().findOne({ _id: user.id }, { projection: { saved: 1 } });
      const ids = (planner?.saved || [])
        .filter((k) => k.startsWith('post:'))
        .map((k) => objectId(k.slice(5)));
      filter._id = { ...filter._id, $in: ids };
    }
    if (req.query.q) {
      const term = clean(req.query.q, 80, 1).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.$or = ['body', 'subject', 'name'].map((field) => ({ [field]: { $regex: term, $options: 'i' } }));
    }
    const rows = await posts().find(filter, { projection: postFields }).sort({ _id: -1 }).limit(16).toArray();
    return { posts: rows.slice(0, 15).map((p) => present(p, user)), more: rows.length > 15 };
  }
  route('put','/posts/:id/block',async(req,user)=>{
    const doc=await posts().findOne({_id:objectId(req.params.id)},{projection:{owner:1,name:1,comments:1}});
    const who=req.body?.comment?doc?.comments.find(c=>String(c._id)===req.body.comment):doc;
    if(!who?.owner||who.owner===user.id)reject('تعذر حظر هذا الحساب.');
    await blocks().updateOne({_id:user.id+':'+who.owner},{$set:{by:user.id,target:who.owner,name:who.name}},{upsert:true});
  });
  route('get','/blocks',async(_,user)=>({list:await blocks().find({by:user.id},{projection:{_id:0,target:1,name:1}}).toArray()}));
  route('delete','/blocks/:target',async(req,user)=>{await blocks().deleteOne({by:user.id,target:req.params.target});});
  async function create(req, user, admin, res) {
    if (!admin) await readUpload(req, res);
    const kind = admin ? 'news' : req.body?.kind;
    if (!admin && !['question', 'discussion', 'poll'].includes(kind)) reject('اختر نوع المنشور.');
    const options = [];
    if (kind === 'poll') {
      const raw = req.body.options;
      if (!Array.isArray(raw) || raw.length < 2 || raw.length > 4) reject('أضف من خيارين إلى أربعة.');
      for (const option of raw) options.push(clean(option, 100, 1));
      if (new Set(options).size !== options.length) reject('اكتب خيارات مختلفة.');
    }
    const doc = {
      kind,
      body: clean(req.body.body, 1500, req.file && kind !== 'poll' ? 0 : 3),
      subject: clean(req.body.subject, 100),
      name: admin ? 'إدارة المنصة' : user.fullName.slice(0, 120),
      owner: admin ? null : user.id,
      options,
      votes: {},
      likes: [],
      comments: [],
      reports: [],
      createdAt: new Date(),
    };
    if (req.file) doc.image = await prepareImage(req.file);
    await posts().insertOne(doc);
    return { post: present(doc, user) };
  }
  async function photo(req, user, admin, res) {
    const doc = await posts().findOne(
      { _id: objectId(req.params.id) },
      {
        projection: {
          _id: 0,
          data: req.query.size === 'thumb' ? { $ifNull: ['$image.thumb', '$image.full'] } : '$image.full',
        },
        promoteBuffers: true,
      }
    );
    if (!doc?.data) reject('الصورة غير متاحة أو حُذف المنشور.', 404);
    res.set({
      'Content-Type': 'image/webp',
      'Content-Disposition': 'inline; filename="post.webp"',
      'X-Content-Type-Options': 'nosniff',
      'Cross-Origin-Resource-Policy': 'same-origin',
    });
    res.send(doc.data);
  }
  async function update(req, user, change, match = {}) {
    const doc = await posts().findOneAndUpdate({ _id: objectId(req.params.id), ...match }, change, {
      returnDocument: 'after',
      projection: postFields,
    });
    return { post: present(doc, user) };
  }
  async function remove(req, user, admin) {
    const match = { _id: objectId(req.params.id) };
    if (!admin) match.owner = user.id;
    const result = await posts().deleteOne(match);
    if (!result.deletedCount) reject('تعذّر حذف المنشور.', 404);
  }
  async function removeComment(req, user, admin) {
    const c = { _id: objectId(req.params.commentId) };
    if (!admin) c.owner = user.id;
    return update(req, user, { $pull: { comments: c } }, { comments: { $elemMatch: c } });
  }
  for (const admin of [false, true]) {
    route('get', '/posts', list, admin);
    route('post', '/posts', create, admin);
    route('get', '/posts/:id/image', photo, admin);
    route('delete', '/posts/:id', remove, admin);
    route('delete', '/posts/:id/comments/:commentId', removeComment, admin);
  }
  route('get', '/posts/:id', async (req, user) => ({
    post: present(await posts().findOne({ _id: objectId(req.params.id) }, { projection: postFields }), user),
  }));
  route('post', '/posts/:id/comments', async (req, user) => {
    const c = {
      _id: new ObjectId(),
      owner: user.id,
      name: user.fullName.slice(0, 120),
      body: clean(req.body.body, 600, 1),
      createdAt: new Date(),
    };
    const doc = await posts().findOneAndUpdate(
      { _id: objectId(req.params.id), 'comments.199': { $exists: false } },
      { $push: { comments: c } },
      { returnDocument: 'after', projection: postFields }
    );
    if (!doc) reject('تم حذف المنشور أو وصل إلى 200 تعليق.', 409);
    return { post: present(doc, user) };
  });
  route('put', '/posts/:id/like', (req, user) =>
    update(req, user, {
      [req.body.active === true ? '$addToSet' : '$pull']: { likes: user.id },
    })
  );
  route('put', '/posts/:id/report', (req, user) =>
    update(req, user, { $addToSet: { reports: user.id } }, { owner: { $ne: user.id } })
  );
  route('put', '/posts/:id/resolve', (req, user) => update(req, user, { $set: { reports: [] } }), true);
  route('put', '/posts/:id/vote', (req, user) => {
    const index = req.body.index;
    if (!Number.isInteger(index) || index < 0 || index > 3) reject('اختر إجابة متاحة.');
    // One field per database account makes changing a vote an atomic replacement.
    return update(
      req,
      user,
      { $set: { ['votes.' + user.id]: index } },
      { kind: 'poll', ['options.' + index]: { $exists: true } }
    );
  });
  route('get', '/activity', async (_, user) => {
    const [latest, replies, news, books, requests] = await Promise.all([
      posts()
        .find({}, { projection: { _id: 1 } })
        .sort({ _id: -1 })
        .limit(1)
        .next(),
      posts()
        .aggregate([
          { $match: { owner: user.id, 'comments.0': { $exists: true } } },
          { $project: { image: 0 } },
          { $unwind: '$comments' },
          { $match: { 'comments.owner': { $nin: [user.id,...(user.hidden||[])] } } },
          { $sort: { 'comments.createdAt': -1 } },
          { $limit: 12 },
          {
            $project: {
              at: '$comments.createdAt',
              name: '$comments.name',
              body: { $substrCP: ['$body', 0, 80] },
            },
          },
        ])
        .toArray(),
      posts()
        .find({ kind: 'news' }, { projection: { createdAt: 1, body: 1 } })
        .sort({ _id: -1 })
        .limit(5)
        .toArray(),
      database()
        .collection('study_booklets')
        .find({}, { projection: { createdAt: 1, title: 1 } })
        .sort({ _id: -1 })
        .limit(5)
        .toArray(),
      database()
        .collection('administrative_requests')
        .find(
          { requesterId: user.id, $or: [{ status: { $ne: 'قيد المراجعة' } }, { adminReply: { $gt: '' } }] },
          { projection: { updatedAt: 1, title: 1, status: 1 } }
        )
        .sort({ updatedAt: -1 })
        .limit(8)
        .toArray(),
    ]);
    const items = [
      ...replies.map((p) => ({
        at: p.at,
        type: 'post',
        id: p._id,
        title: 'ردّ ' + p.name + ' على منشورك',
        text: p.body || 'منشور بصورة',
      })),
      ...news.map((p) => ({
        at: p.createdAt,
        type: 'post',
        id: p._id,
        title: 'إعلان من الإدارة',
        text: p.body.slice(0, 90),
      })),
      ...books.map((b) => ({
        at: b.createdAt,
        type: 'library',
        id: b._id,
        title: 'ملزمة جديدة',
        text: b.title,
      })),
      ...requests.map((r) => ({
        at: r.updatedAt,
        type: 'requests',
        id: r._id,
        title: 'تحديث طلبك · ' + r.status,
        text: r.title,
      })),
    ]
      .filter((i) => i.at)
      .sort((a, b) => new Date(b.at) - new Date(a.at));
    return { items, latest: latest?._id || null };
  });

  function plannerView(doc) {
    return {
      entries: doc?.entries || [],
      cards: doc?.cards || [],
      group: doc?.group || 0,
      saved: doc?.saved || [],
      seen: doc?.seen || null,
    };
  }
  async function changePlanner(user, changes, match = {}, upsert = false) {
    const doc = await planners().findOneAndUpdate({ _id: user.id, ...match }, changes, {
      upsert,
      returnDocument: 'after',
    });
    if (!doc) reject('تغيّر سجلك. حدّث الصفحة وأعد المحاولة.', 409);
    return plannerView(doc);
  }
  route('get', '/planner', async (_, user) => plannerView(await planners().findOne({ _id: user.id })));
  route('put', '/planner', (req, user) => {
    if (req.body.seen === true) return changePlanner(user, { $currentDate: { seen: true } }, {}, true);
    if ([0, 1, 2, 3].includes(req.body.group))
      return changePlanner(user, { $set: { group: req.body.group } }, {}, true);
    const key = clean(req.body.key, 32, 1);
    if (!/^(post|book):[a-f\d]{24}$/.test(key)) reject('العنصر غير صحيح.');
    return changePlanner(
      user,
      { [req.body.active === true ? '$addToSet' : '$pull']: { saved: key } },
      {},
      true
    );
  });
  function readCard(body) {
    return { front: clean(body.front, 1500, 1), back: clean(body.back, 1500, 1) };
  }
  route('post', '/cards', async (req, user) => {
    const card = { _id: new ObjectId(), ...readCard(req.body) };
    await planners().updateOne({ _id: user.id }, { $setOnInsert: { cards: [] } }, { upsert: true });
    return changePlanner(user, { $push: { cards: card } }, { 'cards.249': { $exists: false } });
  });
  route('patch', '/cards/:id', (req, user) => {
    const _id = objectId(req.params.id);
    return changePlanner(user, { $set: { 'cards.$': { _id, ...readCard(req.body) } } }, { 'cards._id': _id });
  });
  route('delete', '/cards/:id', (req, user) => {
    const _id = objectId(req.params.id);
    return changePlanner(user, { $pull: { cards: { _id } } }, { 'cards._id': _id });
  });
  function readEntry(body) {
    const { type, date } = body;
    if (!['task', 'exam', 'grade', 'attendance'].includes(type)) reject('اختر نوع السجل.');
    if (
      typeof date !== 'string' ||
      !/^\d{4}-\d\d-\d\d$/.test(date) ||
      isNaN(Date.parse(date)) ||
      new Date(date).toISOString().slice(0, 10) !== date
    )
      reject('أدخل تاريخاً صحيحاً.');
    const title = clean(body.title, 140, 1);
    const entry = { title, type, date, done: body.done === true };
    if (type === 'grade') {
      if (!Number.isFinite(body.value) || body.value < 0 || body.value > 100)
        reject('اكتب درجة من 0 إلى 100.');
      entry.value = body.value;
    }
    if (type === 'attendance') entry.present = body.present === true;
    return entry;
  }
  route('post', '/entries', async (req, user) => {
    const entry = { _id: new ObjectId(), ...readEntry(req.body) };
    await planners().updateOne({ _id: user.id }, { $setOnInsert: { entries: [] } }, { upsert: true });
    return changePlanner(user, { $push: { entries: entry } }, { 'entries.1999': { $exists: false } });
  });
  route('patch', '/entries/:id', (req, user) => {
    const _id = objectId(req.params.id);
    const changes = req.body.type
      ? { 'entries.$': { _id, ...readEntry(req.body) } }
      : { 'entries.$.done': req.body.done === true };
    return changePlanner(user, { $set: changes }, { 'entries._id': _id });
  });
  route('delete', '/entries/:id', (req, user) =>
    changePlanner(user, { $pull: { entries: { _id: objectId(req.params.id) } } })
  );
  const extraIndexes = require('./campus-extras').register({ route, database, reject, clean });
  return {
    async indexes() {
      await extraIndexes();
      await blocks().createIndex({by:1}); await blocks().createIndex({target:1});
      await posts().createIndex({ owner: 1, _id: -1 });
      await posts().createIndex({ kind: 1, _id: -1 });
      await database().collection('administrative_requests').createIndex({ requesterId: 1, createdAt: -1 });
    },
  };
};

