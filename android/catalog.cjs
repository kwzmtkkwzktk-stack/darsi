// Derive the Android reader's offline index directly from the student portal.
const fs=require('node:fs'), path=require('node:path'), vm=require('node:vm');
const base=path.resolve(process.argv[2],'assets');
const data=name=>require(path.join(base,name+'.js'));
const videos=Object.entries(data('bio/content').movies).map(([id,[name,info]])=>({name,info,path:'assets/bio/'+id+'.mp4'}));
const experiments=data('experiments/catalog').cases.map(c=>({
  name:c.name,info:[c.title,c.observation,c.detail].join('\n\n'),path:'assets/experiments/'+c.id+'.mp4'
}));
const molecules=data('molecule-data').molecules.map(m=>({
  name:m.name+'  ·  \u2066'+m.formula+'\u2069',info:[m.shape,m.note].filter(Boolean).join('\n')
}));
const questions=data('shield/bank').questions.map(({ask,answer,options,why})=>({ask,answer,options,why}));
const timetable=vm.runInNewContext(fs.readFileSync(path.join(base,'schedule.js'),'utf8')+
  '\n;weekly.map((rows,i)=>({name:days[i],info:forDay(i,0).map(r=>[clock(r.start)+" م",r.subject,r.room?"قاعة "+r.room:"",r.teacher].filter(Boolean).join("  ·  ")).join("\\n\\n")})).filter(d=>d.info)');
for(const v of videos.concat(experiments))fs.accessSync(path.resolve(process.argv[2],v.path));
if(!questions.every(q=>q.options.includes(q.answer))||!timetable.length) throw Error('Invalid index');
process.stdout.write(JSON.stringify({videos,experiments,molecules,questions,timetable}));
