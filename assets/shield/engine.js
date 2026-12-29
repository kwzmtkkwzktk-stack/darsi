'use strict';
const ShieldGame = ((bank) => {
  const byId = new Map(bank.questions.map((q) => [q.id, q]));
  const waveNames = ['الاستطلاع', 'الحصار', 'مواجهة الزعيم'];
  const perWave = 3;
  function shuffle(list, random) {
    const items = list.slice();
    for (let i = items.length - 1; i > 0; i--) {
      const k = Math.floor(random() * (i + 1));
      [items[i], items[k]] = [items[k], items[i]];
    }
    return items;
  }
  function makeDeck(subject, random) {
    const pool = bank.questions;
    if (subject !== 'mix')
      return shuffle(
        pool.filter((q) => q.subject === subject),
        random
      ).slice(0, 9);
    const subjects = Object.keys(bank.subjects).filter((k) => k !== 'mix');
    const decks = subjects.map((k) =>
      shuffle(
        pool.filter((q) => q.subject === k),
        random
      )
    );
    const out = [];
    for (let i = 0; i < 3; i++) for (const d of shuffle(decks, random)) out.push(d.pop());
    return out.slice(0, 9);
  }
  function readSave(raw) {
    let data;
    try {
      data = JSON.parse(raw);
    } catch {}
    const best = {};
    for (const key of Object.keys(bank.subjects)) {
      const score = data?.best?.[key];
      best[key] = Number.isInteger(score) && score > 0 && score <= 3000 ? score : 0;
    }
    const wrong = Array.isArray(data?.wrong) ? [...new Set(data.wrong.filter((id) => byId.has(id)))] : [];
    return { best, wrong };
  }
  class Game {
    constructor(saved, random = Math.random) {
      this.saved = saved;
      this.random = random;
      this.phase = 'home';
    }
    start(subject = 'mix', mode = 'battle') {
      if (!Object.hasOwn(bank.subjects, subject) || !['battle', 'training', 'review'].includes(mode))
        return false;
      const deck =
        mode === 'review'
          ? shuffle(this.saved.wrong.map((id) => byId.get(id)).filter(Boolean), this.random).slice(0, 9)
          : makeDeck(subject, this.random);
      if (!deck.length) return false;
      Object.assign(this, {
        deck,
        mode,
        subject,
        index: 0,
        armor: 3,
        streak: 0,
        score: 0,
        log: [],
        hits: 0,
        bossHits: 0,
        charge: false,
        frozen: 0,
        radar: true,
        boost: false,
        hiddenIndex: -1,
        record: false,
        paused: false,
      });
      this.ask();
      return true;
    }
    get battle() {
      return this.mode === 'battle';
    }
    get topic() {
      return this.deck[this.index];
    }
    get wave() {
      return Math.min(2, Math.floor(this.index / perWave));
    }
    get boss() {
      return this.battle && this.wave === 2;
    }
    useCharge() {
      if (
        !this.battle ||
        this.paused ||
        !this.charge ||
        this.frozen ||
        !['question', 'raid'].includes(this.phase)
      )
        return false;
      this.charge = false;
      this.frozen = 6;
      return true;
    }
    get correct() {
      return this.log.filter((a) => a.ok).length;
    }
    ask() {
      this.frozen = 0;
      this.options = shuffle(this.topic.options, this.random);
      this.right = this.options.indexOf(this.topic.answer);
      this.hiddenIndex = -1;
      this.limit = this.battle ? [25, 21, 18][this.wave] + (this.topic.ask.length > 65 ? 8 : 0) : 0;
      this.remaining = this.limit;
      this.phase = 'question';
    }
    hideOne() {
      if (this.paused || this.phase !== 'question' || !this.radar || this.hiddenIndex !== -1) return false;
      this.hiddenIndex = shuffle(
        [0, 1, 2].filter((n) => n !== this.right),
        this.random
      )[0];
      this.radar = false;
      return true;
    }
    answer(i) {
      if (
        this.paused ||
        this.phase !== 'question' ||
        (i === -1
          ? !this.battle || this.remaining > 0
          : !Number.isInteger(i) || i < 0 || i > 2 || i === this.hiddenIndex)
      )
        return false;
      const q = this.topic,
        ok = i === this.right;
      this.frozen = 0;
      this.streak = ok ? this.streak + 1 : 0;
      const earned = ok ? 100 + Math.min(4, this.streak - 1) * 15 : 0;
      if (ok) {
        this.score += earned;
        if (this.boss) this.bossHits++;
        if (this.battle && this.streak % 2 === 0) this.charge = true;
        this.saved.wrong = this.saved.wrong.filter((id) => id !== q.id);
        if (this.streak % 3 === 0) this.radar = true;
      } else {
        if (this.battle) this.armor--;
        // A missed reactor costs armour. Keep three correct hits attainable with fresh questions.
        if (this.boss && this.armor) {
          const choices = bank.questions.filter(
            (item) => (this.subject === 'mix' || item.subject === this.subject) && !this.deck.includes(item)
          );
          this.deck.push(choices[Math.floor(this.random() * choices.length)]);
        }
        if (!this.saved.wrong.includes(q.id)) this.saved.wrong.push(q.id);
      }
      this.log.push({ q, ok, picked: i === -1 ? null : this.options[i], index: i, earned });
      this.phase = 'feedback';
      return true;
    }
    advance() {
      if (this.phase !== 'feedback' || this.paused) return;
      if (!this.armor || this.index === this.deck.length - 1) {
        this.finish();
        return;
      }
      if (this.battle && !this.boss && (this.index + 1) % perWave === 0) {
        this.phase = 'intermission';
        this.boost = this.log.slice(-3).filter((entry) => entry.ok).length >= 2;
        return;
      }
      this.index++;
      this.ask();
    }
    launch() {
      if (this.phase !== 'intermission' || this.paused) return;
      this.phase = 'raid';
      this.hits = 0;
      this.remaining = this.limit = (this.wave === 0 ? 10 : 8) + (this.boost ? 3 : 0);
    }
    strike() {
      if (this.phase !== 'raid' || this.paused) return false;
      this.hits++;
      this.score += 25;
      if (this.hits === 4) this.endRaid();
      return true;
    }
    endRaid() {
      this.frozen = 0;
      if (this.hits === 4) {
        this.armor = Math.min(3, this.armor + 1);
        this.radar = true;
      }
      this.phase = 'secured';
    }
    nextWave() {
      if (this.phase !== 'secured' || this.paused) return;
      this.index++;
      this.ask();
    }
    tick(dt) {
      if (
        this.paused ||
        !this.battle ||
        !['question', 'raid'].includes(this.phase) ||
        !Number.isFinite(dt) ||
        dt <= 0
      )
        return;
      const used = Math.min(dt, this.frozen);
      this.frozen -= used;
      this.remaining = Math.max(0, this.remaining - (dt - used));
      if (this.remaining === 0) {
        if (this.phase === 'question') this.answer(-1);
        else this.endRaid();
      }
    }
    finish() {
      this.phase = 'end';
      this.win =
        this.armor > 0 && this.log.length === this.deck.length && (!this.battle || this.bossHits === 3);
      if (this.battle && this.score > this.saved.best[this.subject]) {
        this.saved.best[this.subject] = this.score;
        this.record = true;
      }
    }
  }
  return { Game, readSave, byId, waveNames };
})(typeof module === 'undefined' ? ShieldBank : require('./bank.js'));
if (typeof module !== 'undefined') module.exports = ShieldGame;
