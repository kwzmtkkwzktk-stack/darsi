'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const {
  register, period, namePattern, directoryOptions, directoryQuery, directory, overview, summarize,
} = require('../admin-insights');
const now = new Date('2026-12-31T21:01:00Z');

test('report periods are inclusive Baghdad calendar days with an equally long previous interval', () => {
  const span = period(7,now);
  assert.equal(span.start.toISOString(),'2026-12-25T21:00:00.000Z');
  assert.equal(span.before.toISOString(),'2026-12-18T21:00:00.000Z');
  assert.equal(span.dates.at(-1),'2027-01-01');
  assert.equal(period(7,new Date('2026-12-31T20:59:59Z')).dates.at(-1),'2026-12-31');
  for (const length of [7,30,90]) assert.equal(period(length,now).dates.length,length);
  assert.throws(()=>period(365,now),{status:400});
});

test('registration totals retain older students and chart only the appropriate days', () => {
  const span=period(7,now);
  const report=summarize(span,{
    manual:[{_id:null,count:8},{_id:'2026-12-25',count:3},{_id:'2026-12-26',count:2}],
    google:[{_id:'2026-12-19',count:4},{_id:'2026-12-26',count:3},{_id:'2027-01-01',count:1}],
    posts:[{_id:{date:'2026-12-31',kind:'poll'},count:4},{_id:{date:'2026-12-19',kind:'question'},count:2}],
    games:[{_id:{date:'2027-01-01',kind:'pairs'},count:5},{_id:{date:'2026-12-31',kind:'pairs'},count:1}],
    openRequests:4,reportedPosts:2,booklets:15,
  });
  assert.deepEqual(report.providers,{manual:13,google:8});
  assert.deepEqual(report.previous,{registrations:7,posts:2,games:0});
  assert.deepEqual(report.series.map(r=>r.registrations),[5,0,0,0,0,0,1]);
  assert.deepEqual(report.series.at(-1),{date:'2027-01-01',registrations:1,posts:0,games:5});
  assert.deepEqual(report.breakdown,{games:{pairs:6},posts:{poll:4}});
  assert.equal(report.booklets,15);
});

test('empty analytics, student filters, ranked completions and moderation totals are independent', async () => {
  const calls={}, counts={};
  const db={ collection: name => ({
    aggregate(p) {calls[name]=p;return {toArray:async()=>[]};},
    countDocuments(q) {counts[name]=q;return 0;},
  })};
  const result=await overview(db,30,now);
  assert.equal(result.series.length,30);
  assert.ok(result.series.every(r=>r.registrations+r.posts+r.games===0));
  assert.deepEqual(result.providers,{manual:0,google:0});
  for (const source of ['manual_accounts','google_accounts']) {
    const types=calls[source][0].$match.accountType.$in;
    assert(types.includes('student')&&types.includes(null)&&!types.includes('teacher'));
    assert.equal(calls[source][1].$project.registered.$convert.input,'$createdAt');
  }
  assert.equal(calls.campus_game_runs[0].$match.done,true);
  assert.equal(calls.campus_game_runs[0].$match.ranked,true);
  assert.equal(calls.campus_game_runs[0].$match.finished.$lte,now);
  assert(!calls.campus_posts[0].$match.kind.$in.includes('news'));
  assert.deepEqual(counts.administrative_requests.status.$in,['قيد المراجعة','قيد الإنجاز']);
  assert.deepEqual(counts.campus_posts,{'reports.0':{$exists:true}});
  assert.deepEqual(counts.study_booklets,{});
});

test('directory combines student accounts before sorting and paging, with a single-provider shortcut', () => {
  const options=directoryOptions({q:'أحمد',sort:'name',page:2,days:7});
  const {collection,pipeline}=directoryQuery(options,now);
  assert.equal(collection,'manual_accounts');
  const join=pipeline.find(step=>step.$unionWith).$unionWith;
  assert.equal(join.coll,'google_accounts');
  assert.deepEqual(pipeline[0],join.pipeline[0]);
  for (const branch of [pipeline,join.pipeline]) {
    assert(!branch[0].$match.accountType.$in.includes('teacher'));
    assert.deepEqual(Object.keys(branch[1].$project).sort(),['createdAt','name','provider']);
    assert.equal(+branch[2].$match.createdAt.$gte,+period(7,now).start);
    assert(new RegExp(branch[3].$match.name.$regex).test('احمد'));
  }
  const {matches,rows}=pipeline.at(-1).$facet;
  assert.deepEqual(matches,[{$count:'total'}]);
  assert.deepEqual(rows[0].$sort,{name:1,provider:1,_id:1});
  assert.deepEqual(rows.slice(1,3),[{$skip:20},{$limit:20}]);
  assert.equal(rows.at(-1).$project._id,0);
  for (const provider of ['google','manual']) {
    const one=directoryQuery(directoryOptions({provider}),now);
    assert.equal(one.collection,provider+'_accounts');
    assert(!one.pipeline.some(step=>step.$unionWith));
    assert.equal(one.pipeline.at(-1).$facet.rows[0].$sort.createdAt,-1);
  }
});

test('directory accepts only bounded input and literal name searches', () => {
  for (const bad of [{days:'all'},{page:0},{page:1.5},{page:1e8},{sort:'other'},{q:['x']},
    {provider:'teacher'},{q:'x'.repeat(121)},{q:{op:'unexpected'}}])
    assert.throws(()=>directoryOptions(bad),{status:400});
  assert(new RegExp(namePattern('آيه  عمر')).test('آية عمر'));
  assert(new RegExp(namePattern('احمد')).test('أحـمَد'));
  const search=new RegExp(namePattern('A.(B)+[test]'));
  assert(search.test('A.(B)+[test]'));
  assert(!search.test('A1BBt'));
  assert(!new RegExp(namePattern('.*')).test('اسم طالب'));
});

test('results never return raw account documents, identifiers or contact fields', async () => {
  const db={collection:()=>({
    aggregate:()=>({toArray:async()=>[{matches:[{total:22}],rows:[
      {_id:'internal',email:'private@example.invalid',passwordHash:'secret',provider:'manual',name:'اسم تجريبي',createdAt:now},
      {provider:'google',name:'test@example.invalid'},
    ]}]}),
  })};
  const result=await directory(db,{page:2},now);
  assert.equal(result.total,22);
  assert.equal(result.pageSize,20);
  assert.deepEqual(result.students,[
    {name:'اسم تجريبي',provider:'manual',createdAt:now},
    {name:'اسم غير متوفر',provider:'google',createdAt:null},
  ]);
});

test('the administrator middleware precedes both handlers and rejected requests do not query records', async () => {
  const routes = {};
  let queries=0;
  const app={
    get(path,...handlers){routes['GET '+path]=handlers;},
    post(path,...handlers){routes['POST '+path]=handlers;},
  };
  function adminPanelAuth(req,res,next){
    if (!req.panel) {res.status=401;return;}
    return next();
  }
  register({app,adminPanelAuth,
    database:()=>({collection(){queries++;return {
      aggregate:()=>({toArray:async()=>[]}), countDocuments:async()=>0,
    };}}),
    noCache:res=>{res.cache='no-store';},
    sendError:(res,status)=>{res.status=status;},
  });
  for (const key of ['GET /api/admin/overview','POST /api/admin/students']) {
    const [guard,handler]=routes[key];
    assert.equal(guard,adminPanelAuth);
    const res={json(data){this.body=data;}};
    const before=queries;
    guard({student:true},res,()=>handler({},res));
    assert.equal(res.status,401);
    assert.equal(queries,before);
    const wrong={query:{days:'365'},body:{provider:'invalid'}};
    await handler(wrong,res);
    assert.equal(res.status,400);
    assert.equal(queries,before);
    await handler({query:{},body:{}},res);
    assert.equal(res.cache,'no-store');
    assert(res.body);
    assert(queries>before);
  }
});

test('overview connects to existing admin pages and uses their shared login', () => {
  const read = name => readFileSync(require.resolve('../'+name),'utf8');
  const server=read('server.js');
  assert.match(server,/app.get\('\/admin'.*redirect\('\/admin-overview.html'/);
  assert.ok(server.indexOf("require('./admin-insights').register") < server.indexOf("app.use('/api'"));
  for (const path of ['index.html','ibn_alhaytham_student_portal.html'])
    assert.doesNotMatch(read(path), /href=["']\/?admin|دخول الإدارة/);
  const page=read('admin-overview.html');
  assert.match(page,/id="manager" hidden/);
  assert.match(page,/id="code" type="password"/);
  assert(!page.includes('ADMIN_PANEL_CODE'));
  assert.match(read('assets/admin.js'),/overview: \['نظرة عامة'/);
  for (const id of ['overview','community','booklets','requests'])
    assert.match(read('admin-'+id+'.html'),/assets\/admin\.js\?v=10/);
});
