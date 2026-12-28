'use strict';
// Unit bond lengths for clarity. The first two arms lie in the viewing plane during angle measurement.
const moleculeData = (() => {
  const elements = {
    H: { name: 'هيدروجين', number: 1, color: '#e5f4ff', radius: 0.26 },
    O: { name: 'أكسجين', number: 8, color: '#ff4e49', radius: 0.425 },
    N: { name: 'نيتروجين', number: 7, color: '#388fff', radius: 0.43 },
    C: { name: 'كربون', number: 6, color: '#62738d', radius: 0.45 },
    S: { name: 'كبريت', number: 16, color: '#fbc839', radius: 0.48 },
    F: { name: 'فلور', number: 9, color: '#48b79e', radius: 0.39 },
    Cl: { name: 'كلور', number: 17, color: '#40ae4f', radius: 0.47 },
  };
  const masses = { H: 1.008, O: 15.999, C: 12.011, N: 14.007, S: 32.06, F: 18.998, Cl: 35.45 };
  function arms(center, terminal, count, degrees, order = 1) {
    const half = (degrees * Math.PI) / 360,
      x = Math.sin(half),
      y = Math.cos(half);
    const atoms = [
      [center, 0, 0, 0],
      [terminal, -x, y, 0],
      [terminal, x, y, 0],
    ];
    if (count === 3) {
      const h = Math.cos(2 * half) / y;
      atoms.push([terminal, 0, h, Math.sqrt(1 - h * h)]);
    }
    if (count === 4) atoms.push([terminal, 0, -y, x], [terminal, 0, -y, -x]);
    return { atoms, bonds: atoms.slice(1).map((_, i) => [0, i + 1, order]), angle: +degrees.toFixed(1) };
  }
  function pair(element, order) {
    return {
      atoms: [
        [element, -0.57, 0, 0],
        [element, 0.57, 0, 0],
      ],
      bonds: [[0, 1, order]],
      angle: null,
    };
  }
  const molecules = [
    {
      id: 'h2o',
      name: 'الماء',
      formula: 'H₂O',
      shape: 'منحنٍ',
      ...arms('O', 'H', 2, 104.5),
      note: 'على ذرّة الأكسجين زوجان غير رابطين من الإلكترونات. لذلك تتّجه الرابطتان نحو شكل منحنٍ.',
      question: 'ما قياس الزاوية بين رابطتي الماء تقريباً؟',
      answers: ['180°', '104.5°', '90°'],
      correct: 1,
      why: 'تدفع أزواج الإلكترونات غير الرابطة الرابطتين لتصبح الزاوية بينهما نحو 104.5°.',
    },
    {
      id: 'co2',
      name: 'ثاني أكسيد الكربون',
      formula: 'CO₂',
      shape: 'خطّي',
      ...arms('C', 'O', 2, 180, 2),
      note: 'تقع ذرّة الكربون بين ذرّتَي الأكسجين. تتّجه الرابطتان المزدوجتان في اتجاهين متعاكسين.',
      question: 'أيّ شكل يصف ترتيب الذرّات في ثاني أكسيد الكربون؟',
      answers: ['خطّي', 'منحنٍ', 'هرمي'],
      correct: 0,
      why: 'تتباعد منطقتا الترابط حول الكربون بزاوية 180°، فتصطفّ الذرّات على خط واحد.',
    },
    {
      id: 'ch4',
      name: 'الميثان',
      formula: 'CH₄',
      shape: 'رباعي السطوح',
      ...arms('C', 'H', 4, (Math.acos(-1 / 3) * 180) / Math.PI),
      note: 'تتّجه روابط الكربون الأربع نحو رؤوس رباعي السطوح. دوّر النموذج لترى عمق الشكل.',
      question: 'كم ذرّة هيدروجين ترتبط بالكربون في الميثان؟',
      answers: ['ثلاث', 'خمس', 'أربع'],
      correct: 2,
      why: 'ترتبط أربع ذرّات هيدروجين بذرّة كربون واحدة عبر أربع روابط أحادية.',
    },
    {
      id: 'nh3',
      name: 'الأمونيا',
      formula: 'NH₃',
      shape: 'هرمي ثلاثي',
      ...arms('N', 'H', 3, 107),
      note: 'ترتبط ذرّة النيتروجين بثلاث ذرّات هيدروجين، وتحمل زوجاً غير رابط من الإلكترونات.',
      question: 'كم زوجاً غير رابط يوجد على نيتروجين الأمونيا؟',
      answers: ['زوجان', 'زوج واحد', 'لا يوجد'],
      correct: 1,
      why: 'للنيتروجين خمسة إلكترونات تكافؤ. يشارك بثلاثة منها في الروابط ويبقى زوج واحد.',
    },
    {
      id: 'o2',
      name: 'الأكسجين',
      formula: 'O₂',
      shape: 'ثنائي الذرّة',
      ...pair('O', 2),
      note: 'يمثّل الخطّان بين ذرّتَي الأكسجين رابطة مزدوجة في تمثيل لويس. قارنها برابطة النيتروجين.',
      question: 'ما نوع الرابطة في تمثيل لويس لجزيء الأكسجين؟',
      answers: ['أحادية', 'ثلاثية', 'مزدوجة'],
      correct: 2,
      why: 'يمثّل الخطّان زوجين من الإلكترونات المشتركة بين الذرّتين.',
    },
    {
      id: 'n2',
      name: 'النيتروجين',
      formula: 'N₂',
      shape: 'ثنائي الذرّة',
      ...pair('N', 3),
      note: 'تتشارك ذرّتا النيتروجين بثلاثة أزواج من الإلكترونات. يمثّل كل خطّ زوجاً مشتركاً.',
      question: 'كم إلكتروناً يشترك في الرابطة الثلاثية لجزيء النيتروجين؟',
      answers: ['ستة', 'ثلاثة', 'اثنان'],
      correct: 0,
      why: 'في كل زوج إلكترونان، لذلك تحتوي ثلاثة أزواج مشتركة على ستة إلكترونات.',
    },
  ];
  const names = ['Water', 'Carbon dioxide', 'Methane', 'Ammonia', 'Oxygen', 'Nitrogen'];
  // Preserve the analytic shapes for the angle diagrams. Scale lengths to approximate Å for measurement.
  const metric = [0.957, 1.16, 1.09, 1.012, 1.208 / 1.14, 1.098 / 1.14];
  molecules.forEach((model, i) =>
    Object.assign(model, { english: names[i], group: 'أساسية', metric: metric[i] })
  );
  const extra =
    typeof module !== 'undefined' && module.exports
      ? require('./conformers')
      : typeof conformers === 'undefined'
        ? []
        : conformers;
  function practice(model, i) {
    const counts = [...new Set(model.atoms.map((a) => a[0]))];
    const symbol = counts[(i + 1) % counts.length];
    const all = model.atoms.length;
    const count = model.atoms.filter((a) => a[0] === symbol).length;
    const type = (i + 1) % 4;
    const order = model.bonds.filter((b) => b[2] === 2).length;
    const rings = model.bonds.length - all + 1;
    const [question, number, why] =
      type === 0 && !model.aromatic
        ? ['كم رابطة مزدوجة في نموذج ' + model.name + '؟', order, 'تمثّل كلّ رابطة مزدوجة بخطّين بين ذرّتين.']
        : type === 1
          ? [
              'كم ذرّة بالمجموع في جزيء ' + model.name + '؟',
              all,
              'اجمع أعداد الذرّات في الصيغة مع احتساب كلّ عنصر بلا رقم مرّة واحدة.',
            ]
          : type === 2 && rings > 0
            ? [
                'كم حلقة مستقلّة في بنية ' + model.name + '؟',
                rings,
                'في جزيء متصل نطرح عدد الذرّات من عدد أزواج الذرّات المتصلة، ثم نضيف واحداً.',
              ]
            : [
                'كم ذرّة ' + elements[symbol].name + ' في جزيء ' + model.name + '؟',
                count,
                'يبيّن الرقم الصغير بجانب رمز العنصر عدده في الجزيء. عدم وجود رقم يعني ذرّة واحدة.',
              ];
    const correct = (i + 1) % 3;
    const answers = [number + 1, number > 1 ? number - 1 : number + 2];
    answers.splice(correct, 0, number);
    return { ...model, question, answers: answers.map(String), correct, why, angle: null, metric: 1 };
  }
  molecules.push(...extra.map(practice));
  for (const m of molecules) m.mass = m.atoms.reduce((total, [s]) => total + masses[s], 0).toFixed(2);
  function normal(s) {
    return s
      .normalize('NFKC')
      .toLowerCase()
      .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632))
      .replace(/[إأآ]/g, 'ا')
      .replace(/[ىي]/g, 'ي')
      .replace(/ة/g, 'ه')
      .replace(/[\u064B-\u065Fـ\s-]/g, '');
  }
  function find(query, group = '') {
    const q = normal(query);
    const rank = (m) =>
      [m.id, m.name, m.formula, m.english, m.aliases || ''].some((s) => normal(s) === q) ? 0 : 1;
    const matches = molecules.filter(
      (m) =>
        (!group || m.group === group) &&
        (!q || [m.id, m.name, m.formula, m.english, m.aliases || ''].some((s) => normal(s).includes(q)))
    );
    if (!q) return matches;
    const exactFormula = matches.filter((m) => normal(m.formula) === q);
    return exactFormula.length ? exactFormula : matches.sort((a, b) => rank(a) - rank(b));
  }
  function measure(model, ids) {
    const points = ids.map((i) => model.atoms[i].slice(1));
    const vector = (i, j) => points[i].map((v, k) => v - points[j][k]);
    if (ids.length === 2) return (Math.hypot(...vector(0, 1)) * model.metric).toFixed(2) + ' Å';
    if (ids.length !== 3) return '';
    const a = vector(0, 1),
      b = vector(2, 1);
    const cosine = a.reduce((sum, v, k) => sum + v * b[k], 0) / Math.hypot(...a) / Math.hypot(...b);
    return ((Math.acos(Math.max(-1, Math.min(1, cosine))) * 180) / Math.PI).toFixed(1) + '°';
  }
  return { elements, molecules, find, measure };
})();
if (typeof module !== 'undefined') module.exports = moleculeData;
