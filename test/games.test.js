'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { elements, calculate } = require('../assets/chemistry');
const { deck, equations, times, publicItems, grade } = require('../game-engine');
const { dayOf, weekOf, boardPipeline, rankRows, screenName, register } = require('../campus-extras');

test('all 118 elements have unique positions, valid symbols and the correct period boundaries', () => {
  assert.equal(elements.length, 118);
  assert.equal(new Set(elements.map(e => e.symbol)).size, 118);
  assert.equal(new Set(elements.map(e => e.group ? e.period+'/'+e.group : e.symbol)).size, 118);
  for (const [i, e] of elements.entries()) {
    assert.equal(e.z, i + 1);
    assert.match(e.symbol, /^[A-Z][a-z]?$/);
    if (e.mass) assert.equal(calculate(e.symbol).total, e.mass);
    else assert.throws(() => calculate(e.symbol));
  }
  assert.deepEqual(elements.filter(e => e.group === 18).map(e => e.z), [2,10,18,36,54,86,118]);
  assert.equal(elements.filter(e => e.series).length, 30);
  assert.equal(elements[71].group, 4);
  assert.equal(elements[103].group, 4);
});

test('molar calculator handles nested groups, case, subscripts, Arabic digits and hydrates', () => {
  const counts = f => Object.fromEntries(calculate(f).rows.map(r => [r.symbol, r.count]));
  assert.deepEqual(counts('K₄[Fe(CN)٦]'), {K:4,Fe:1,C:6,N:6});
  assert.deepEqual(counts('CuSO4·5H2O'), {Cu:1,S:1,O:9,H:10});
  assert.deepEqual(counts('Ca(OH)2'), {Ca:1,O:2,H:2});
  assert.deepEqual(counts('C6H12O6'), {C:6,H:12,O:6});
  assert.equal(calculate('H₂O').total, 18.015);
  assert.notEqual(calculate('CO').total, calculate('Co').total);
  for (const bad of ['', 'H0', 'H2O.', 'H2O·','xx','Xx','Tc','Na(OH]','CH3)', '()','(H500)99999','Fe2+'])
    assert.throws(() => calculate(bad), bad);
});

test('all balance rounds conserve every element and use the lowest integer coefficients', () => {
  const gcd = (a,b) => b ? gcd(b,a%b) : a;
  for (const [terms,split,key] of equations) {
    const changes = new Map();
    terms.forEach((f,i) => {
      for (const { symbol, count } of calculate(f).rows)
        changes.set(symbol,(changes.get(symbol)||0)+count*key[i]*(i<split?1:-1));
    });
    assert.ok([...changes.values()].every(n => n === 0), terms.join(' '));
    assert.ok(key.every(n => n >= 1 && n <= 9));
    assert.equal(key.reduce(gcd), 1);
  }
});

test('the daily quiz is shared across accounts and resets at Baghdad midnight, weeks start Sunday', () => {
  const today = '2026-12-31';
  assert.equal(dayOf(new Date('2026-12-31T20:59:59Z')), today);
  assert.equal(dayOf(new Date('2026-12-31T21:00:00Z')), '2027-01-01');
  assert.equal(weekOf('2027-01-02'), '2026-12-27');
  assert.equal(weekOf('2027-01-03'), '2027-01-03');
  assert.deepEqual(deck('daily',today), deck('daily',today));
  assert.notDeepEqual(deck('daily',today), deck('daily','2027-01-01'));
});

test('every game starts without answer keys, awards points for accuracy and uses server time', () => {
  const limits = { daily:8, flash:10, order:3, pairs:6, balance:3, ions:8, atoms:8, solutions:8, detect:10 };
  for (const game of Object.keys(times)) {
    const items = deck(game, '2026-12-31');
    assert.equal(items.length, limits[game]);
    assert.ok(publicItems(items).every(i => !('key' in i) && !('why' in i)));
    const run = { game, ranked:true, started:new Date(0), items };
    const correct = items.map(q => q.key);
    const halfway = new Date(times[game]*500);
    assert.equal(grade(run,correct,halfway).points,950);
    assert.equal(grade(run,correct,new Date(times[game]*1000+1)).points,900);
    assert.equal(grade(run,items.map(() => null),halfway).points,0);
    assert.equal(grade({...run,ranked:false},correct,halfway).points,1000);
    assert.equal(grade({...run,ranked:false},correct,halfway).speed,0);
    assert.equal(grade(run,correct.slice(1),halfway),null);
    for (const bad of [false,'0',-1,99,{},[0,0,0,0,0]]) assert.equal(grade(run,[bad,...correct.slice(1)],halfway),null);
    if (game === 'pairs') assert.equal(grade(run,items.map(()=>0),halfway),null);
    if (game === 'order') {
      for (const item of items) {
        const numbers = item.key.map(i => elements.find(e=>e.symbol===item.choices[i]).z);
        assert.deepEqual(numbers,[...numbers].sort((a,b)=>a-b));
      }
    }
  }
});

test('rankings use best ranked results, equal places, a top 15 and a personal place outside it', async () => {
  const pipeline = boardPipeline('week','order','2026-12-31');
  assert.deepEqual(pipeline[0].$match,{ ranked:true,done:true,day:{ $gte:'2026-12-27',$lte:'2026-12-31' },game:'order' });
  assert.deepEqual(pipeline[1].$group._id,{ owner:'$owner',game:'$game' });
  assert.deepEqual(pipeline[1].$group.best,{ $max:'$result.points' });
  assert.deepEqual(pipeline[2].$group.points,{ $sum:'$best' });
  assert.deepEqual(boardPipeline('all','all','2026-12-31')[0].$match,{ranked:true,done:true});
  assert.equal(boardPipeline('day','daily','2026-12-31')[0].$match.day,'2026-12-31');
  assert.equal(screenName('نور علي ناصر'),'نور ن.');
  assert.equal(screenName('student@example.invalid'),'طالب');
  const board = await rankRows(Array.from({length:19},(_,i) => ({
    _id:'student'+i, name:'طالب', points:i===1?1000:1000-i, games:1,
  })),'student17');
  assert.equal(board.total,19);
  assert.equal(board.leaders.length,15);
  assert.deepEqual(board.leaders.slice(0,3).map(r => r.rank),[1,1,3]);
  assert.equal(board.mine.rank,18);
  assert.equal(JSON.stringify(board).includes('student'),false);
  assert.deepEqual(await rankRows([],'nobody'),{total:0,leaders:[],mine:null});
});

function handlersFor(store) {
  const handlers = {};
  register({
    route(method, path, handle) {handlers[method+' '+path]=handle;},
    reject(message, status=400) {throw Object.assign(Error(message), {status});},
    database: () => ({collection:() => store}),
    clean: s => s.trim(),
  });
  return handlers;
}
test('ranked daily attempts are unique, private, server-graded, time-limited and safe to retry', async () => {
  const docs = new Map();
  const db = {
    countDocuments:()=>docs.size,
    findOne(q) {return [...docs.values()].find(d=>Object.keys(q).every(k=>d[k]===q[k]));},
    insertOne(doc) {
      if (doc.daily && this.findOne({daily:doc.daily})) throw Object.assign(Error('duplicate'),{code:11000});
      docs.set(doc._id,doc);
    },
    findOneAndUpdate(q, op) {
      const d=this.findOne(q);
      if (!d) return null;
      Object.assign(d,op.$set);
      for (const k of Object.keys(op.$unset)) delete d[k];
      return d;
    },
  };
  const api = handlersFor(db);
  const user = { id:'alice',fullName:'نور صلاح' };
  const other = { id:'bob',fullName:'أحمد حسين' };
  const start = (mode,game='daily') => api['post /games/start']({body:{game,mode}},user);
  const [a,b] = await Promise.all([start('ranked'),start('ranked')]);
  assert.equal(a.id,b.id);
  assert.equal(docs.size,1);
  assert.equal(a.items[0].key,undefined);
  const params = {id:a.id};
  await assert.rejects(api['get /games/run/:id']({params},other),{status:404});
  const submit = (run,answers,actor=user) => api['post /games/run/:id']({
    params:{id:run.id},body:{answers,points:1000,owner:other.id},
  },actor);
  await assert.rejects(submit(a,[],other),{status:404});
  await assert.rejects(submit(a,[]),{status:400});
  const answers=docs.get(a.id).items.map(i=>i.key);
  const {result} = await submit(a,answers.map(()=>null));
  assert.equal(result.points,0);
  assert.deepEqual((await submit(a,answers)).result,result);
  assert.deepEqual((await start('ranked')).result,result);
  assert.equal(docs.get(a.id).discardAt,undefined);
  const practice = await start('practice');
  assert.notEqual(practice.id,a.id);
  assert.equal(practice.ranked,false);
  assert.equal(practice.remaining,null);
  docs.get(practice.id).expires = new Date(0);
  await assert.rejects(submit(practice,answers),{status:410});
  await assert.rejects(start('ranked','toString'),{status:400});
  await assert.rejects(api['get /games/board']({query:{period:'forever'}},user),{status:400});
});

test('notes are scoped to the signed-in owner and reject edits with stale revisions', async () => {
  let saved = null;
  const api=handlersFor({
    findOne: query => query._id==='alice'?{notes:[saved]}:null,
    updateOne(q,op) {
      if (q._id!=='alice') return {matchedCount:0,modifiedCount:0};
      if (op.$push) saved=op.$push.notes;
      const match=q.notes?.$elemMatch || op.$pull?.notes;
      if (match && (saved.id!==match.id || saved.revision!==match.revision)) return {matchedCount:0,modifiedCount:0};
      if (op.$set) saved=op.$set['notes.$'];
      if (op.$pull) saved=null;
      return {matchedCount:1,modifiedCount:1};
    }
  });
  const alice={id:'alice'}, bob={id:'bob'};
  const {note} = await api['post /notes']({body:{title:'الذرة',text:'بروتون',owner:'bob'}},alice);
  assert.deepEqual((await api['get /notes']({},bob)).notes,[]);
  assert.deepEqual((await api['get /notes']({},alice)).notes,[note]);
  const req={params:{id:note.id},body:{...note,pinned:true}};
  await assert.rejects(api['patch /notes/:id'](req,bob),{status:409});
  const updated=(await api['patch /notes/:id'](req,alice)).note;
  assert.equal(updated.revision,2);
  await assert.rejects(api['patch /notes/:id'](req,alice),{status:409});
  await assert.rejects(api['delete /notes/:id'](req,bob),{status:409});
  await api['delete /notes/:id']({...req,body:updated},alice);
  assert.equal(saved,null);
});

test('both portal entry points and the responsive navigation expose the new games', () => {
  const file = name => readFileSync(require.resolve('../'+name),'utf8');
  assert.match(file('index.html'),/href="#games"/);
  assert.match(file('assets/portal.js'),/mainNav = \[.*'games'/);
  assert.match(file('assets/campus-plus.css'),/#nav\s*\{grid-template-columns:repeat\(7/);
  const html = file('ibn_alhaytham_student_portal.html');
  for (const name of ['chemistry','games','desk']) {
    assert.ok(html.includes('assets/'+name+'.js'));
    assert.ok(html.indexOf('assets/'+name+'.js')<html.indexOf('assets/portal.js'));
  }
});

test('new rounds have distinct prompts, unique choices and explained answers',()=>{
  for(const game of ['ions','atoms','solutions','detect']){
    for(let i=0;i<50;i++){
      const round=deck(game);
      assert.equal(new Set(round.map(q=>q.prompt)).size,round.length);
      for(const q of round){
        assert.equal(new Set(q.choices).size,q.choices.length);
        assert.ok(q.choices[q.key] && q.why.length>15);
        if(game==='atoms'){
          const formula=q.prompt.split('⁦')[1].split('⁩')[0];
          assert.equal(+q.choices[q.key],calculate(formula).rows.reduce((sum,r)=>sum+r.count,0));
        }
      }
    }
  }
});

test('administrative score counts once, respects periods and leaves game boards alone',async()=>{
  const routes={};
  let award={owner:'target',name:'Kteba K',points:9583,day:dayOf(new Date())};
  const rows=[{_id:'peer',name:'Peer',points:9000,games:9},{_id:'target',name:'Old',points:150,games:1}];
  const collection=n=>n==='campus_game_runs'?{aggregate:()=>rows}:{findOne:async()=>award};
  register({route:(m,p,fn)=>routes[p]=fn,database:()=>({collection})});
  const board=(period,game='all')=>routes['/games/board']({query:{period,game}},{id:'target'});
  for(const period of ['day','week','all']){
    const result=await board(period);
    assert.equal(result.total,2);
    assert.equal(result.mine.rank,1);
    assert.equal(result.mine.name,'Kteba K');
    assert.equal(result.mine.points,9583);
    assert.equal(result.mine.administrative,true);
    assert.equal(result.leaders[1].points,9000);
    assert.ok(!JSON.stringify(result).includes('target'));
  }
  assert.equal((await board('all','flash')).mine.points,150);
  award.day='2000-01-01';
  assert.equal((await board('week')).mine.points,150);
  assert.equal((await board('day')).mine.points,150);
  rows.length=0;
  assert.equal((await board('all')).mine.points,9583);
});
