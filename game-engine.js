'use strict';
const { randomInt } = require('node:crypto');
const { elements, calculate } = require('./assets/chemistry');
const { questions } = require('./assets/shield/bank');

const times = { daily: 120, flash: 60, pairs: 90, order: 90, balance: 150, ions: 90, atoms: 120, solutions: 150, detect: 60 };
const common = elements.filter(e => e.z <= 36 || [47, 50, 53, 56, 78, 79, 80, 82].includes(e.z));
const compounds = [
  ['الماء', 'H₂O'], ['ثاني أكسيد الكربون','CO₂'], ['كلوريد الصوديوم','NaCl'],
  ['الأمونيا','NH₃'], ['الميثان','CH₄'], ['كربونات الكالسيوم','CaCO₃'],
  ['أكسيد المغنيسيوم','MgO'], ['الغلوكوز','C₆H₁₂O₆'], ['السكروز','C₁₂H₂₂O₁₁'],
  ['بيكربونات الصوديوم','NaHCO₃'], ['كلوريد البوتاسيوم','KCl'], ['أكسيد الألومنيوم','Al₂O₃'],
  ['كبريتات الكالسيوم','CaSO₄'], ['ثاني أكسيد السيليكون','SiO₂'], ['فلوريد الكالسيوم','CaF₂'],
  ['كربونات الصوديوم','Na₂CO₃'], ['كبريتات المغنيسيوم','MgSO₄'], ['كلوريد الكالسيوم','CaCl₂'],
];
// Formulae, position of the arrow and smallest whole-number coefficients.
const equations = [
  [['Mg','O₂','MgO'], 2, [2,1,2]],
  [['Al','O₂','Al₂O₃'], 2, [4,3,2]],
  [['Fe','O₂','Fe₂O₃'], 2, [4,3,2]],
  [['H₂','O₂','H₂O'], 2, [2,1,2]],
  [['NaHCO₃','Na₂CO₃','H₂O','CO₂'], 1, [2,1,1,1]],
  [['N₂','H₂','NH₃'], 2, [1,3,2]],
  [['Ca','O₂','CaO'], 2, [2,1,2]],
  [['Al','HCl','AlCl₃','H₂'], 2, [2,6,2,3]],
  [['Na₂CO₃','HCl','NaCl','H₂O','CO₂'], 2, [1,2,2,1,1]],
  [['CO₂','H₂O','C₆H₁₂O₆','O₂'], 2, [6,6,1,6]],
  [['Zn','HCl','ZnCl₂','H₂'], 2, [1,2,1,1]],
  [['Cu','O₂','CuO'], 2, [2,1,2]],
];
function shuffled(list, draw = randomInt) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = draw(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
function dayDraw(date) {
  let seed = Number(date.replaceAll('-', ''));
  return n => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return Math.floor((seed / 4294967296) * n);
  };
}
function quizItem(prompt, options, answer, why, draw) {
  const choices = shuffled(options, draw);
  return { prompt, choices, key: choices.indexOf(answer), why };
}
function numeric(prompt,answer,why) {
  const wrong=shuffled([-2,-1,1,2,3].map(n=>answer+n).filter(n=>n>0)).slice(0,3);
  return quizItem(prompt,[answer,...wrong].map(String),String(answer),why);
}
function deck(game, date) {
  if (game === 'daily') {
    const draw = date ? dayDraw(date) : randomInt;
    const bank = ['organic','inorganic','analysis','biology'].flatMap(topic =>
      shuffled(questions.filter(q => q.subject === topic), draw).slice(0, 2));
    return shuffled(bank, draw).map(q => quizItem(q.ask, q.options, q.answer, q.why, draw));
  }
  if (game === 'ions') return shuffled([
    ['Na⁺',11,1],['Mg²⁺',12,2],['Al³⁺',13,3],['K⁺',19,1],['Ca²⁺',20,2],
    ['Fe²⁺',26,2],['Fe³⁺',26,3],['Cu⁺',29,1],['Cu²⁺',29,2],['Zn²⁺',30,2],
    ['F⁻',9,-1],['O²⁻',8,-2],['Cl⁻',17,-1],['Br⁻',35,-1],['S²⁻',16,-2],
    ['N³⁻',7,-3],['Li⁺',3,1],['I⁻',53,-1],['Ag⁺',47,1],['Ba²⁺',56,2]
  ]).slice(0,8).map(([ion,z,q])=>{
    const count=z-q;
    return numeric('كم إلكتروناً في الأيون ⁦'+ion+'⁩ إذا كان العدد الذري '+z+'؟',count,
      'الذرة المتعادلة فيها '+z+' إلكتروناً. '+(q>0?'فقدت ':'اكتسبت ')+Math.abs(q)+'، فأصبح العدد '+count+'.');
  });
  if (game === 'atoms') return shuffled([...compounds,
    ['','Ca(OH)₂'],['','Al₂(SO₄)₃'],['','Mg(NO₃)₂'],['','(NH₄)₂SO₄'],
    ['','Ca₃(PO₄)₂'],['','Fe(OH)₃'],['','CuSO₄·5H₂O'],['','Na₂CO₃·10H₂O']
  ]).slice(0,8).map(([,formula])=>{
    const {rows}=calculate(formula);
    const sum=rows.reduce((a,r)=>a+r.count,0);
    return numeric('كم ذرّة بالمجموع في وحدة واحدة من الصيغة ⁦'+formula+'⁩؟',sum,
      'نجمع أعداد الذرات بعد فكّ الأقواس ومعاملات ماء التبلور إن وجدت. ⁦'+rows.map(r=>r.symbol+' × '+r.count).join(' + ')+'⁩');
  });
  if (game === 'solutions') return shuffled([100,125,200,250,400,500,750,1000,1250,1500,2000,2500]).slice(0,8).map((ml,i)=>{
    const c=randomInt(1,17)/4, mol=ml*c/1000;
    const prompt=i%2?'تركيز محلول '+c+' مول/لتر وحجمه '+ml+' مل. كم مولاً من المذاب فيه؟':
      'محلول حجمه النهائي '+ml+' مل يحتوي على '+mol+' مول. ما تركيزه بالمول/لتر؟';
    const answer=i%2?mol:c;
    return quizItem(prompt,[answer,answer*2,answer/2,answer*4].map(String),String(answer),
      'الحجم باللتر '+ml/1000+'. '+(i%2?'نضرب التركيز في الحجم باللتر.':'نقسم عدد المولات على الحجم باللتر.'));
  });
  if (game === 'detect') return shuffled(common).slice(0,10).map((e,i)=>{
    const field=i%2?'period':'group';
    const actual=e[field], shown=randomInt(2)?actual:actual===1?2:actual-1;
    return quizItem('يقع عنصر '+e.name+' في '+(i%2?'الدورة ':'المجموعة ')+shown+'.',['صح','خطأ'],
      shown===actual?'صح':'خطأ',e.name+' في الدورة '+e.period+' والمجموعة '+e.group+'.');
  });
  if (game === 'flash') return shuffled(common).slice(0, 10).map((e, i) => {
    const field = i % 2 ? 'name' : 'symbol';
    const prompt = i % 2 ? 'أي عنصر يرمز له بـ ' + e.symbol + '؟' : 'ما رمز عنصر ' + e.name + '؟';
    const others = shuffled(common.filter(a => a !== e)).slice(0, 3);
    return quizItem(prompt, [e, ...others].map(a => a[field]), e[field],
      e.name + ' (' + e.symbol + ')، عدده الذري ' + e.z + '.');
  });
  if (game === 'pairs') {
    const picks = shuffled(compounds).slice(0, 6);
    const choices = shuffled(picks.map(p => p[1]));
    return picks.map(([prompt, formula]) => ({ prompt, choices, key: choices.indexOf(formula), why: '' }));
  }
  if (game === 'order') {
    const picks = shuffled(common).slice(0, 15);
    return [0, 5, 10].map(i => {
      const set = picks.slice(i, i + 5);
      const sorted = [...set].sort((a,b) => a.z - b.z);
      return {
        prompt: 'رتّب حسب العدد الذري من الأصغر إلى الأكبر',
        choices: set.map(e => e.symbol), key: sorted.map(e => set.indexOf(e)),
        why: sorted.map(e => e.symbol + ' (' + e.z + ')').join(' < '),
      };
    });
  }
  if (game === 'balance') return shuffled(equations).slice(0, 3).map(([choices, split, key]) => ({
    prompt: 'وازن المعادلة بأصغر معاملات صحيحة', choices, split, key,
    why: 'يجب أن يتساوى عدد ذرات كل عنصر في طرفي المعادلة.',
  }));
  throw Error('Unknown game');
}
function publicItems(items) {
  return items.map(({ prompt, choices, split }) => ({ prompt, choices, split }));
}
function describe(game, item, value) {
  if (value == null) return 'لم تجب';
  if (game === 'order') return value.map(i => item.choices[i]).join(' < ');
  if (game === 'balance') {
    const terms = item.choices.map((s,i) => (value[i] === 1 ? '' : value[i]) + s);
    return terms.slice(0, item.split).join(' + ') + ' → ' + terms.slice(item.split).join(' + ');
  }
  return item.choices[value];
}
function valid(game, item, value) {
  if (value === null) return true;
  const option = n => Number.isInteger(n) && n >= 0 && n < item.choices.length;
  if (game !== 'balance' && game !== 'order') return option(value);
  if (!Array.isArray(value) || value.length !== item.choices.length) return false;
  if (game === 'order') return value.every(option) && new Set(value).size === value.length;
  return value.every(n => Number.isInteger(n) && n >= 1 && n <= 9);
}
function grade(run, answers, now) {
  const { game, items, ranked, started } = run;
  if (!Array.isArray(answers) || answers.length !== items.length ||
      !items.every((item, i) => valid(game, item, answers[i]))) return null;
  if (game === 'pairs') {
    const chosen = answers.filter(n => n !== null);
    if (new Set(chosen).size !== chosen.length) return null;
  }
  const seconds = Math.max(0, Math.ceil((now - started) / 1000));
  const total = items.length;
  const review = items.map((item,i) => {
    const picked = answers[i];
    const ok = JSON.stringify(picked) === JSON.stringify(item.key);
    const equation = game === 'balance' ? describe(game, item, item.choices.map(() => 1)) : '';
    const extra = game === 'order' ? item.choices.join(' / ') : equation;
    return {
      ask: item.prompt + (extra ? ' · ' + extra : ''),
      answer: describe(game, item, item.key), picked: describe(game, item, picked), why: item.why, ok,
    };
  });
  const correct = review.filter(row => row.ok).length;
  const base = Math.round(correct / total * (ranked ? 900 : 1000));
  const speed = ranked ? Math.floor(100 * correct / total * Math.max(0, times[game]-seconds) / times[game]) : 0;
  return { game, ranked, seconds, correct, total, points: base+speed, speed, review };
}
module.exports = { deck, times, publicItems, grade, equations };
