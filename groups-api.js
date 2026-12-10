const { ObjectId } = require('mongodb');

// مجموعات الطلاب والمحادثات الخاصة بكل مجموعة.
module.exports = function groupsAPI(app, db) {
  db().then(async database => {
    await database.collection('community_groups').createIndex({ username: 1 }, { unique: true });
    await database.collection('community_group_members').createIndex({ groupId: 1, userId: 1 }, { unique: true });
    await database.collection('community_group_members').createIndex({ userId: 1, pinned: 1 });
    await database.collection('community_group_messages').createIndex({ groupId: 1, createdAt: 1 });
    await database.collection('community_group_reads').createIndex({ groupId: 1, userId: 1 }, { unique: true });
  }).catch(e => console.error('Groups indexes:', e.message));

  const clean = (v, n) => String(v == null ? '' : v).trim().slice(0, n);
  const fail = (res, e) => {
    console.error('Groups API:', e.message);
    res.status(500).json({ error: 'حدث خطأ بالخادم. حاول مرة ثانية.' });
  };
  function identity(req, res) {
    const id = clean(req.body?.deviceId || req.query.deviceId, 80);
    if (!/^[a-zA-Z0-9_-]{24,80}$/.test(id)) {
      res.status(401).json({ error: 'أنشئ يوزرك في مجتمع دَرسي أولاً.' });
      return null;
    }
    return id;
  }
  async function profile(database, id) {
    return database.collection('community_profiles').findOne({ _id: id });
  }
  function validId(value) { return ObjectId.isValid(String(value || '')); }
  async function member(database, groupId, userId) {
    const banned = await database.collection('community_group_bans').findOne({ groupId, userId });
    if (banned) return null;
    return database.collection('community_group_members').findOne({ groupId, userId });
  }
  function publicGroup(g, mine) {
    return {
      id: String(g._id), name: g.name, username: g.username,
      creatorName: g.creatorName, creatorUsername: g.creatorUsername,
      membersCount: Number(g.membersCount || 0), createdAt: g.createdAt,
      joined: !!mine, pinned: !!(mine && mine.pinned), isMine: !!(mine && mine.isCreator)
    };
  }

  // إنشاء مجموعة: اسم ظاهر واسم مستخدم فريد للمجموعة.
  app.post('/api/community/groups/create', async (req, res) => {
    try {
      const userId = identity(req, res); if (!userId) return;
      const database = await db();
      const p = await profile(database, userId);
      if (!p) return res.status(403).json({ error: 'أنشئ حسابك في مجتمع دَرسي أولاً.' });
      const name = clean(req.body.name, 50);
      const username = clean(req.body.username, 24).toLowerCase().replace(/[^a-z0-9_]/g, '');
      if (name.length < 3) return res.status(400).json({ error: 'اسم المجموعة لازم يكون 3 أحرف على الأقل.' });
      if (!/^[a-z0-9_]{3,24}$/.test(username)) return res.status(400).json({ error: 'يوزر المجموعة لازم يكون 3-24 حرف إنكليزي أو رقم أو _.' });
      const groups = database.collection('community_groups');
      const doc = {
        name, username, creatorId: userId, creatorName: p.name, creatorUsername: p.username,
        membersCount: 1, createdAt: new Date()
      };
      let inserted;
      try { inserted = await groups.insertOne(doc); }
      catch (e) { if (e.code === 11000) return res.status(409).json({ error: 'يوزر هذه المجموعة مستخدم، اختار يوزر ثاني.' }); throw e; }
      const groupId = inserted.insertedId;
      await database.collection('community_group_members').insertOne({ groupId, userId, pinned: false, isCreator: true, joinedAt: new Date() });
      res.json({ ok: true, group: publicGroup({ ...doc, _id: groupId }, { pinned: false, isCreator: true }) });
    } catch (e) { fail(res, e); }
  });

  // عرض المجموعات المنشأة من جميع الطلاب، مع حالة انضمام الطالب الحالي.
  app.get('/api/community/groups', async (req, res) => {
    try {
      const userId = identity(req, res); if (!userId) return;
      const database = await db();
      if (!await profile(database, userId)) return res.status(403).json({ error: 'أنشئ حسابك في مجتمع دَرسي أولاً.' });
      const list = await database.collection('community_groups').find({}).sort({ createdAt: -1 }).limit(100).toArray();
      const ids = list.map(g => g._id);
      const memberships = ids.length ? await database.collection('community_group_members').find({ groupId: { $in: ids }, userId }).toArray() : [];
      const byGroup = new Map(memberships.map(m => [String(m.groupId), m]));
      res.set('Cache-Control', 'no-store');
      res.json(list.map(g => publicGroup(g, byGroup.get(String(g._id)))));
    } catch (e) { fail(res, e); }
  });

  app.post('/api/community/groups/join', async (req, res) => {
    try {
      const userId = identity(req, res); if (!userId) return;
      if (!validId(req.body.groupId)) return res.status(400).json({ error: 'المجموعة غير صحيحة.' });
      const database = await db(), groupId = new ObjectId(req.body.groupId);
      if (!await profile(database, userId)) return res.status(403).json({ error: 'أنشئ حسابك أولاً.' });
      const banned = await database.collection('community_group_bans').findOne({ groupId, userId });
      if (banned) return res.status(403).json({ error: 'تم حظرك من هذه المجموعة بواسطة الإدارة.' });
      const group = await database.collection('community_groups').findOne({ _id: groupId });
      if (!group) return res.status(404).json({ error: 'هذه المجموعة لم تعد موجودة.' });
      try {
        await database.collection('community_group_members').insertOne({ groupId, userId, pinned: false, isCreator: false, joinedAt: new Date() });
        await database.collection('community_groups').updateOne({ _id: groupId }, { $inc: { membersCount: 1 } });
      } catch (e) { if (e.code !== 11000) throw e; }
      const m = await member(database, groupId, userId);
      res.json({ ok: true, joined: true, pinned: !!(m && m.pinned) });
    } catch (e) { fail(res, e); }
  });

  app.post('/api/community/groups/leave', async (req, res) => {
    try {
      const userId = identity(req, res); if (!userId) return;
      if (!validId(req.body.groupId)) return res.status(400).json({ error: 'المجموعة غير صحيحة.' });
      const database = await db(), groupId = new ObjectId(req.body.groupId);
      const result = await database.collection('community_group_members').deleteOne({ groupId, userId });
      if (result.deletedCount) await database.collection('community_groups').updateOne({ _id: groupId }, { $inc: { membersCount: -1 } });
      res.json({ ok: true, left: !!result.deletedCount });
    } catch (e) { fail(res, e); }
  });

  app.post('/api/community/groups/pin', async (req, res) => {
    try {
      const userId = identity(req, res); if (!userId) return;
      if (!validId(req.body.groupId)) return res.status(400).json({ error: 'المجموعة غير صحيحة.' });
      const database = await db(), groupId = new ObjectId(req.body.groupId);
      const pinned = !!req.body.pinned;
      const result = await database.collection('community_group_members').updateOne({ groupId, userId }, { $set: { pinned } });
      if (!result.matchedCount) return res.status(403).json({ error: 'انضم للمجموعة أولاً حتى تثبتها.' });
      res.json({ ok: true, pinned });
    } catch (e) { fail(res, e); }
  });

  app.get('/api/community/groups/:id/messages', async (req, res) => {
    try {
      const userId = identity(req, res); if (!userId) return;
      if (!validId(req.params.id)) return res.status(404).json({ error: 'المجموعة غير موجودة.' });
      const database = await db(), groupId = new ObjectId(req.params.id);
      if (!await member(database, groupId, userId)) return res.status(403).json({ error: 'انضم للمجموعة حتى تشوف المحادثة.' });
      const readAt = new Date();
      await database.collection('community_group_reads').updateOne(
        { groupId, userId },
        { $set: { groupId, userId, lastReadAt: readAt } },
        { upsert: true }
      );
      const [rows, otherMembers] = await Promise.all([
        database.collection('community_group_messages').find({ groupId }).sort({ createdAt: -1 }).limit(80).toArray(),
        database.collection('community_group_members').find({ groupId, userId: { $ne: userId } }, { projection: { userId: 1 } }).toArray()
      ]);
      const otherIds = otherMembers.map(m => m.userId);
      const readRows = otherIds.length
        ? await database.collection('community_group_reads').find({ groupId, userId: { $in: otherIds } }).toArray()
        : [];
      const readMap = new Map(readRows.map(r => [r.userId, r.lastReadAt ? new Date(r.lastReadAt).getTime() : 0]));
      res.set('Cache-Control', 'no-store');
      res.json(rows.reverse().map(m => {
        const mine = m.userId === userId;
        const created = new Date(m.createdAt).getTime();
        const seenCount = mine ? otherIds.reduce((count, otherId) => count + ((readMap.get(otherId) || 0) >= created ? 1 : 0), 0) : 0;
        return { id: String(m._id), author: m.author, username: m.username, verified: String(m.username || '').toLowerCase() === 'aaa', designer: String(m.username || '').toLowerCase() === 'aaa', text: m.text, image: m.image || '', mine, seenCount, createdAt: m.createdAt };
      }));
    } catch (e) { fail(res, e); }
  });

  app.post('/api/community/groups/message', async (req, res) => {
    try {
      const userId = identity(req, res); if (!userId) return;
      if (!validId(req.body.groupId)) return res.status(400).json({ error: 'المجموعة غير صحيحة.' });
      const text = clean(req.body.text, 1200);
      const image = typeof req.body.image === 'string' ? req.body.image : '';
      if (!text && !image) return res.status(400).json({ error: 'اكتب رسالة أو اختر صورة أولاً.' });
      if (image && (!/^data:image\/(jpeg|png|webp|gif);base64,/i.test(image) || image.length > 5_600_000)) return res.status(400).json({ error: 'الصورة غير مدعومة أو حجمها أكبر من 4 ميغابايت.' });
      const database = await db(), groupId = new ObjectId(req.body.groupId);
      const p = await profile(database, userId);
      if (!p) return res.status(403).json({ error: 'أنشئ حسابك أولاً.' });
      if (!await member(database, groupId, userId)) return res.status(403).json({ error: 'انضم للمجموعة حتى تراسل أعضاءها.' });
      const doc = { groupId, userId, author: p.name, username: p.username, text, image, createdAt: new Date() };
      const result = await database.collection('community_group_messages').insertOne(doc);
      res.json({ ok: true, message: { id: String(result.insertedId), author: doc.author, username: doc.username, verified: String(doc.username || '').toLowerCase() === 'aaa', designer: String(doc.username || '').toLowerCase() === 'aaa', text, image, mine: true, seenCount: 0, createdAt: doc.createdAt } });
    } catch (e) { fail(res, e); }

  // إرسال بلاغ عن رسالة داخل مجموعة.
  app.post('/api/community/groups/report', async (req, res) => {
    try {
      const userId = identity(req, res); if (!userId) return;
      if (!validId(req.body.groupId) || !validId(req.body.messageId)) return res.status(400).json({ error: 'بيانات البلاغ غير صحيحة.' });
      const database = await db(), groupId = new ObjectId(req.body.groupId), messageId = new ObjectId(req.body.messageId);
      if (!await member(database, groupId, userId)) return res.status(403).json({ error: 'يجب أن تكون عضواً في المجموعة.' });
      const message = await database.collection('community_group_messages').findOne({ _id: messageId, groupId });
      if (!message) return res.status(404).json({ error: 'الرسالة غير موجودة.' });
      if (message.userId === userId) return res.status(400).json({ error: 'لا يمكنك الإبلاغ عن رسالتك.' });
      const reason = clean(req.body.reason, 500) || 'لم يحدد السبب';
      const reports = database.collection('community_group_reports');
      const old = await reports.findOne({ messageId, reporterId: userId, status: { $ne: 'dismissed' } });
      if (old) return res.status(409).json({ error: 'سبق أن أرسلت بلاغاً عن هذه الرسالة.' });
      await reports.insertOne({
        groupId, messageId, reporterId: userId, reason, status: 'pending',
        reportedUserId: message.userId, reportedName: message.author || '',
        reportedUsername: message.username || '', messageText: message.text || '',
        messageImage: message.image || '', createdAt: new Date()
      });
      res.json({ ok: true });
    } catch (e) { fail(res, e); }
  });

  // أدوات الإدارة: عرض البلاغات وحظر صاحب الرسالة من المجموعة.
  app.post('/api/admin/group-reports', async (req, res) => {
    const adminPass = String(req.get('x-admin') || req.body?.pass || '');
    if (!process.env.ADMIN_CODE || adminPass !== process.env.ADMIN_CODE) return res.status(401).json({ error: 'رمز الإدارة غير صحيح أو انتهت جلسة الإدارة.' });
    try {
      res.set('Cache-Control', 'no-store');
      const database = await db(), reports = database.collection('community_group_reports');
      if (req.body.action === 'list') {
        const rows = await reports.find({ status: 'pending' }).sort({ createdAt: -1 }).limit(300).toArray();
        const ids = [...new Set(rows.map(x => String(x.groupId)))].filter(validId).map(x => new ObjectId(x));
        const groups = ids.length ? await database.collection('community_groups').find({ _id: { $in: ids } }).toArray() : [];
        const groupMap = new Map(groups.map(x => [String(x._id), x.name]));
        return res.json(rows.map(x => ({
          id: String(x._id), groupId: String(x.groupId), groupName: x.groupName || groupMap.get(String(x.groupId)) || 'مجموعة محذوفة',
          messageId: String(x.messageId), userId: x.reportedUserId,
          name: x.reportedName, username: x.reportedUsername, text: x.messageText,
          image: x.messageImage || '', reason: x.reason, createdAt: x.createdAt,
          reportsCount: 1
        })));
      }
      if (req.body.action === 'ban') {
        if (!/^[a-zA-Z0-9_-]{24,80}$/.test(String(req.body.userId || ''))) return res.status(400).json({ error: 'بيانات الحظر غير صحيحة.' });
        if (String(req.body.groupId || '').startsWith('fixed-')) {
          const fixedGroupId = String(req.body.groupId).slice(6);
          if (!['a','b'].includes(fixedGroupId)) return res.status(400).json({ error: 'الكروب غير صحيح.' });
          await database.collection('st_fixed_group_bans').updateOne(
            { groupId: fixedGroupId, userId: String(req.body.userId) },
            { $set: { groupId: fixedGroupId, userId: String(req.body.userId), bannedAt: new Date(), bannedBy: 'admin' } }, { upsert: true }
          );
          await reports.updateMany({ groupId: 'fixed-' + fixedGroupId, reportedUserId: String(req.body.userId), status: 'pending' }, { $set: { status: 'actioned', actionedAt: new Date() } });
          return res.json({ ok: true });
        }
        if (!validId(req.body.groupId)) return res.status(400).json({ error: 'بيانات الحظر غير صحيحة.' });
        const groupId = new ObjectId(req.body.groupId), userId = String(req.body.userId);
        const group = await database.collection('community_groups').findOne({ _id: groupId });
        if (!group) return res.status(404).json({ error: 'المجموعة غير موجودة.' });
        if (group.creatorId === userId) return res.status(400).json({ error: 'لا يمكن حظر منشئ المجموعة بهذه الأداة.' });
        await database.collection('community_group_bans').updateOne(
          { groupId, userId }, { $set: { groupId, userId, bannedAt: new Date(), bannedBy: 'admin' } }, { upsert: true }
        );
        const removed = await database.collection('community_group_members').deleteOne({ groupId, userId });
        if (removed.deletedCount) await database.collection('community_groups').updateOne({ _id: groupId }, { $inc: { membersCount: -1 } });
        await reports.updateMany({ groupId, reportedUserId: userId, status: 'pending' }, { $set: { status: 'actioned', actionedAt: new Date() } });
        return res.json({ ok: true });
      }
      if (req.body.action === 'dismiss') {
        if (!validId(req.body.id)) return res.status(400).json({ error: 'البلاغ غير صحيح.' });
        await reports.updateOne({ _id: new ObjectId(req.body.id) }, { $set: { status: 'dismissed', dismissedAt: new Date() } });
        return res.json({ ok: true });
      }
      return res.status(400).json({ error: 'طلب غير معروف.' });
    } catch (e) { fail(res, e); }
  });
  });
};
