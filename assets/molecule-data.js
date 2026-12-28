'use strict';
// Unit bond lengths for clarity. The first two arms lie in the viewing plane during angle measurement.
const moleculeData = (() => {
  const elements = {
    H: { name: 'هيدروجين', number: 1, color: '#e5f4ff', radius: 0.26 },
    O: { name: 'أكسجين', number: 8, color: '#ff4e49', radius: 0.425 },
    N: { name: 'نيتروجين', number: 7, color: '#388fff', radius: 0.43 },
    C: { name: 'كربون', number: 6, color: '#62738d', radius: 0.45 },
  };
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
  return { elements, molecules };
})();
if (typeof module !== 'undefined') module.exports = moleculeData;
