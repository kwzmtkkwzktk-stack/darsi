'use strict';
// Symbols and abridged relative atomic weights (null = no standard weight).
// https://www.ciaaw.org/abridged-atomic-weights.htm
const CampusChem = (() => {
  const elements = [
    ['H', 'هيدروجين', 1.008],
    ['He', 'هيليوم', 4.0026],
    ['Li', 'ليثيوم', 6.94],
    ['Be', 'بيريليوم', 9.0122],
    ['B', 'بورون', 10.81],
    ['C', 'كربون', 12.011],
    ['N', 'نيتروجين', 14.007],
    ['O', 'أكسجين', 15.999],
    ['F', 'فلور', 18.998],
    ['Ne', 'نيون', 20.18],
    ['Na', 'صوديوم', 22.99],
    ['Mg', 'مغنيسيوم', 24.305],
    ['Al', 'ألومنيوم', 26.982],
    ['Si', 'سيليكون', 28.085],
    ['P', 'فوسفور', 30.974],
    ['S', 'كبريت', 32.06],
    ['Cl', 'كلور', 35.45],
    ['Ar', 'آرغون', 39.95],
    ['K', 'بوتاسيوم', 39.098],
    ['Ca', 'كالسيوم', 40.078],
    ['Sc', 'سكانديوم', 44.956],
    ['Ti', 'تيتانيوم', 47.867],
    ['V', 'فاناديوم', 50.942],
    ['Cr', 'كروم', 51.996],
    ['Mn', 'منغنيز', 54.938],
    ['Fe', 'حديد', 55.845],
    ['Co', 'كوبالت', 58.933],
    ['Ni', 'نيكل', 58.693],
    ['Cu', 'نحاس', 63.546],
    ['Zn', 'زنك', 65.38],
    ['Ga', 'غاليوم', 69.723],
    ['Ge', 'جرمانيوم', 72.63],
    ['As', 'زرنيخ', 74.922],
    ['Se', 'سيلينيوم', 78.971],
    ['Br', 'بروم', 79.904],
    ['Kr', 'كريبتون', 83.798],
    ['Rb', 'روبيديوم', 85.468],
    ['Sr', 'سترونشيوم', 87.62],
    ['Y', 'إتريوم', 88.906],
    ['Zr', 'زركونيوم', 91.222],
    ['Nb', 'نيوبيوم', 92.906],
    ['Mo', 'موليبدينوم', 95.95],
    ['Tc', 'تكنيشيوم', null],
    ['Ru', 'روثينيوم', 101.07],
    ['Rh', 'روديوم', 102.91],
    ['Pd', 'بالاديوم', 106.42],
    ['Ag', 'فضة', 107.87],
    ['Cd', 'كادميوم', 112.41],
    ['In', 'إنديوم', 114.82],
    ['Sn', 'قصدير', 118.71],
    ['Sb', 'أنتيمون', 121.76],
    ['Te', 'تيلوريوم', 127.6],
    ['I', 'يود', 126.9],
    ['Xe', 'زينون', 131.29],
    ['Cs', 'سيزيوم', 132.91],
    ['Ba', 'باريوم', 137.33],
    ['La', 'لانثانوم', 138.91],
    ['Ce', 'سيريوم', 140.12],
    ['Pr', 'براسيوديميوم', 140.91],
    ['Nd', 'نيوديميوم', 144.24],
    ['Pm', 'بروميثيوم', null],
    ['Sm', 'ساماريوم', 150.36],
    ['Eu', 'يوروبيوم', 151.96],
    ['Gd', 'غادولينيوم', 157.25],
    ['Tb', 'تيربيوم', 158.93],
    ['Dy', 'ديسبروسيوم', 162.5],
    ['Ho', 'هولميوم', 164.93],
    ['Er', 'إربيوم', 167.26],
    ['Tm', 'ثوليوم', 168.93],
    ['Yb', 'إيتربيوم', 173.05],
    ['Lu', 'لوتيتيوم', 174.97],
    ['Hf', 'هافنيوم', 178.49],
    ['Ta', 'تانتالوم', 180.95],
    ['W', 'تنغستن', 183.84],
    ['Re', 'رينيوم', 186.21],
    ['Os', 'أوزميوم', 190.23],
    ['Ir', 'إيريديوم', 192.22],
    ['Pt', 'بلاتين', 195.08],
    ['Au', 'ذهب', 196.97],
    ['Hg', 'زئبق', 200.59],
    ['Tl', 'ثاليوم', 204.38],
    ['Pb', 'رصاص', 207.2],
    ['Bi', 'بزموت', 208.98],
    ['Po', 'بولونيوم', null],
    ['At', 'أستاتين', null],
    ['Rn', 'رادون', null],
    ['Fr', 'فرانسيوم', null],
    ['Ra', 'راديوم', null],
    ['Ac', 'أكتينيوم', null],
    ['Th', 'ثوريوم', 232.04],
    ['Pa', 'بروتكتينيوم', 231.04],
    ['U', 'يورانيوم', 238.03],
    ['Np', 'نبتونيوم', null],
    ['Pu', 'بلوتونيوم', null],
    ['Am', 'أمريسيوم', null],
    ['Cm', 'كوريوم', null],
    ['Bk', 'بركيليوم', null],
    ['Cf', 'كاليفورنيوم', null],
    ['Es', 'أينشتاينيوم', null],
    ['Fm', 'فيرميوم', null],
    ['Md', 'مندليفيوم', null],
    ['No', 'نوبليوم', null],
    ['Lr', 'لورنسيوم', null],
    ['Rf', 'رذرفورديوم', null],
    ['Db', 'دوبنيوم', null],
    ['Sg', 'سيبورغيوم', null],
    ['Bh', 'بوهريوم', null],
    ['Hs', 'هاسيوم', null],
    ['Mt', 'مايتنريوم', null],
    ['Ds', 'دارمشتاتيوم', null],
    ['Rg', 'رونتغنيوم', null],
    ['Cn', 'كوبرنيسيوم', null],
    ['Nh', 'نيهونيوم', null],
    ['Fl', 'فليروفيوم', null],
    ['Mc', 'موسكوفيوم', null],
    ['Lv', 'ليفرموريوم', null],
    ['Ts', 'تينيسين', null],
    ['Og', 'أوغانيسون', null],
  ].map(([symbol, name, mass], i) => {
    const z = i + 1;
    const period = [2, 10, 18, 36, 54, 86, 118].findIndex(end => z <= end) + 1;
    const column = z - [0, 0, 2, 10, 18, 36, 54, 86][period];
    const series = z >= 57 && z <= 71 ? 1 : z >= 89 && z <= 103 ? 2 : 0;
    const group = series ? null : z === 2 ? 18 :
      period <= 3 && column > 2 ? column + 10 :
      period >= 6 && column > 2 ? column - 14 : column;
    return { z, symbol, name, mass, period, group, series };
  });
  const bySymbol = new Map(elements.map(el => [el.symbol, el]));
  const digits = '₀₁₂₃₄₅₆₇₈₉';
  const normal = input => input.trim().replace(/[₀-₉]/g, c => digits.indexOf(c))
    .replace(/[٠-٩]/g, c => '٠١٢٣٤٥٦٧٨٩'.indexOf(c)).replace(/[۰-۹]/g, c => '۰۱۲۳۴۵۶۷۸۹'.indexOf(c));
  function calculate(input) {
    const formula = normal(input);
    const invalid = () => { throw Error('راجع الصيغة والأقواس وحالة الأحرف، مثل Ca(OH)2.'); };
    if (!formula || formula.length > 96) invalid();
    const parts = formula.split(/[·⋅]/);
    const totals = new Map();
    function add(target, source, scale) {
      for (const [s, n] of source) {
        const next = (target.get(s) || 0) + n * scale;
        if (!Number.isSafeInteger(next) || next > 1000000) throw Error('عدد الذرات كبير جداً.');
        target.set(s, next);
      }
    }
    parts.forEach((part, j) => {
      let i = 0;
      function number() {
        const s = part.slice(i).match(/^\d+/)?.[0];
        if (!s) return 1;
        if (s[0] === '0' || s.length > 5) invalid();
        i += s.length;
        return Number(s);
      }
      function group(end, depth) {
        if (depth > 8) invalid();
        const atoms = new Map();
        while (i < part.length && part[i] !== end) {
          if (part[i] === '(' || part[i] === '[') {
            const sub = group(part[i++] === '(' ? ')' : ']', depth + 1);
            add(atoms, sub, number());
          } else {
            const symbol = part.slice(i).match(/^[A-Z][a-z]?/)?.[0];
            if (!symbol) invalid();
            const el = bySymbol.get(symbol);
            if (!el) throw Error('رمز عنصر غير معروف ' + symbol);
            if (!el.mass) throw Error('لا يوجد وزن ذري معياري للعنصر ' + symbol);
            i += symbol.length;
            add(atoms, [[symbol, 1]], number());
          }
        }
        if (!atoms.size || (end && part[i] !== end)) invalid();
        if (end) i++;
        return atoms;
      }
      const scale = j ? number() : 1;
      add(totals, group('', 0), scale);
    });
    const rows = Array.from(totals, ([symbol, count]) => {
      const el = bySymbol.get(symbol);
      return { ...el, count, contribution: el.mass * count };
    });
    return { formula, rows, total: rows.reduce((n, a) => n + a.contribution, 0) };
  }
  return { elements, calculate };
})();
if (typeof module !== 'undefined') module.exports = CampusChem;
