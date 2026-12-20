/* Basket: everything you need to get, in one list that lives only on this phone.
   No accounts, no servers. Data stays in this browser (IndexedDB with a localStorage copy). */
(() => {
'use strict';
const VERSION = '1.6.0';
const STORE_KEY = 'basket-state';
const DB_NAME = 'basket-app';

/* ---------------- helpers ---------------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const wait = ms => new Promise(r => setTimeout(r, ms));
const fmt = c => '$' + (c / 100).toLocaleString('en-US', {minimumFractionDigits: c % 100 ? 2 : 0, maximumFractionDigits: 2});
const parseMoney = s => { const n = parseFloat(String(s ?? '').replace(/[^0-9.]/g, '')); return isFinite(n) ? Math.round(n * 100) : 0; };
const keyOf = s => String(s || '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
const cap1 = s => s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
const dayStr = ts => { const d = new Date(ts); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const today = () => dayStr(Date.now());
const addDays = (d, n) => dayStr(Date.parse(d + 'T12:00:00') + n * 864e5);
const dow = d => new Date(d + 'T12:00:00').getDay();
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const shortDay = d => DAYS[dow(d)].slice(0, 3);
const monDay = d => new Date(d + 'T12:00:00').toLocaleDateString('en-US', {month:'short', day:'numeric'});

/* ---------------- sections and the word guesser ---------------- */
const SECTIONS = [
  {id:'grocery',   name:'Groceries',       emoji:'🛒', color:'#8fd694'},
  {id:'snacks',    name:'Snacks',          emoji:'🍿', color:'#ffd166'},
  {id:'lunch',     name:'School lunches',  emoji:'🍱', color:'#8ecdf7'},
  {id:'toiletries',name:'Toiletries',      emoji:'🧴', color:'#c9b2ff'},
  {id:'home',      name:'Home & cleaning', emoji:'🧻', color:'#7fe0e0'},
  {id:'clothes',   name:'Clothes',         emoji:'👕', color:'#ffb3d9'},
  {id:'kids',      name:"Kids' stuff",     emoji:'🧸', color:'#ffc078'},
  {id:'detailing', name:'Detailing',       emoji:'🚗', color:'#ffa98a', due:14},
  {id:'other',     name:'Other',           emoji:'📦', color:'#e8d9b5'},
];
const COLORS = ['#8fd694','#ffd166','#8ecdf7','#c9b2ff','#7fe0e0','#ffb3d9','#ffc078','#ffa98a','#e8d9b5','#b6e86f'];
const EMOJIS = ['🛒','🍿','🍱','🧴','🧻','👕','🧸','🚗','📦','🐶','💊','🎁','🎒','🏠','🔧','🌱','🍼','🎮','📚','✂️','🧽','🥤','🍕','⭐'];
/* longest phrase wins, so "carpet shampoo" goes to Detailing and "shampoo" to Toiletries */
const WORDS = {
  toiletries:'shampoo conditioner face wash facewash body wash soap bar soap hand soap toothpaste toothbrush tooth brush floss deodorant lotion razor razors shaving cream shave mouthwash sunscreen chapstick lip balm cologne perfume hair gel gel pomade q tips qtips cotton balls band aids bandaids tylenol advil ibuprofen medicine vitamins contact solution nail clippers hair ties brush comb moisturizer face cream acne makeup tampons pads',
  home:'paper towels paper towel toilet paper tp trash bags garbage bags dish soap dishwasher pods laundry detergent detergent dryer sheets fabric softener sponges sponge bleach lysol clorox windex foil aluminum foil plastic wrap ziploc ziplocs sandwich bags batteries light bulb light bulbs air freshener candles napkins paper plates cups tissues kleenex hand sanitizer broom mop swiffer',
  detailing:'microfiber microfibers microfiber towels clay bar clay mitt wax ceramic coating ceramic spray polish compound polishing pads foam pads pads for polisher tire shine tire dressing dressing degreaser apc all purpose cleaner interior detailer interior cleaner quick detailer detail spray brushes detailing brushes wheel brush wash mitt foam cannon pressure washer shop vac vacuum extractor steamer iron remover wheel cleaner sealant spray bottles spray bottle car soap car wash soap buckets grit guard leather conditioner leather cleaner carpet shampoo upholstery cleaner glass cleaner trim restorer drying towel blower nozzle hose',
  clothes:'shirt shirts t shirt tshirts pants jeans shorts socks shoes sneakers boots jacket coat hoodie sweater sweatshirt underwear boxers bra uniform hat beanie gloves pajamas pjs belt chef pants chef coat apron non slip shoes work shoes slippers dress leggings swimsuit',
  kids:'crayons toy toys legos lego school supplies backpack notebook notebooks pencils pencil markers glue glue stick googly eyes craft crafts construction paper folder folders binder birthday gift present book books coloring book stickers play doh playdoh slime diapers kids',
  snacks:'chips goldfish crackers granola bars granola bar fruit snacks popcorn pretzels cookies candy gummies juice boxes juice box applesauce pouches pouches string cheese trail mix chocolate jerky cheez its cheezits animal crackers nuts peanuts doritos takis oreos rice krispies treats snack snacks',
  lunch:'lunchables lunchable lunch meat deli meat turkey slices ham slices uncrustables lunch bag lunch bags thermos ice pack lunchbox lunch box',
  grocery:'milk eggs egg bread butter cheese rice pasta spaghetti noodles chicken beef ground beef ground turkey pork steak fish salmon shrimp tortillas beans cereal oatmeal oats flour sugar salt pepper oil olive oil coffee tea apples apple bananas banana oranges grapes strawberries berries lettuce salad tomato tomatoes onion onions potato potatoes carrots broccoli avocado avocados yogurt sauce pasta sauce salsa ketchup mayo mustard ranch peanut butter jelly jam syrup pancake mix bacon sausage hot dogs buns hamburger buns frozen pizza pizza soup water soda juice ice cream spices garlic cilantro limes lemon corn peppers cucumber spinach sour cream cream cheese creamer frozen veggies vegetables fruit meat',
};
/* more everyday words, so a talked list lands in the right place more often (single words never replace one above) */
const MORE_WORDS = {
  grocery:'celery kale mushrooms zucchini peaches pears watermelon mango pineapple blueberries raspberries lemons lime ginger jalapenos cabbage cauliflower asparagus squash peas mozzarella cheddar parmesan ham wings ribs roast meatballs tuna bagels muffins rolls biscuits honey vinegar gravy broth stock ramen chili cinnamon vanilla yeast cornstarch waffles eggos tots fries burritos lemonade gatorade margarine hummus guacamole pickles olives croutons dressing seasoning paprika cumin oregano basil parsley rotisserie',
  snacks:'cheetos fritos pringles ritz pudding jello marshmallows pretzel cupcakes donuts muffin brownies',
  home:'wipes tide downy febreze swiffer scrubber',
  toiletries:'nyquil dayquil zyrtec claritin benadryl tums pepto melatonin eyedrops sunblock bodywash',
  kids:'crayola markers paint puzzle puzzles',
  moving:'totes dolly',
};
const MORE_PHRASES = {
  grocery:['green beans','sweet potatoes','sweet potato','green onions','bell peppers','half and half','heavy cream','whipped cream','cottage cheese','shredded cheese','chicken breast','chicken breasts','chicken thighs','english muffins','soy sauce','hot sauce','bbq sauce','tomato sauce','canned tomatoes','mac and cheese','macaroni and cheese','taco seasoning','baking soda','baking powder','brown sugar','powdered sugar','chocolate chips','tater tots','french fries','hash browns','sparkling water','kool aid','orange juice','apple juice','chicken broth','cream of chicken','refried beans','black beans','pinto beans','salt and pepper','corn tortillas','flour tortillas','garlic bread','dinner rolls'],
  snacks:['teddy grahams','graham crackers','fruit cups','pop tarts','goldfish crackers','fruit roll ups','ice cream sandwiches','popsicles'],
  home:['laundry pods','stain remover','swiffer pads','toilet cleaner','toilet bowl cleaner','scrub brush','rubber gloves','mop pads','freezer bags','coffee filters','disinfecting wipes','clorox wipes','magic eraser','trash can liners','dish gloves','dishwasher soap'],
  moving:['moving boxes','packing boxes','packing tape','bubble wrap','packing paper','tape gun','box cutter','furniture pads','moving blankets','stretch wrap','shrink wrap','mattress bag','mattress bags','packing peanuts','hand truck','storage bins','storage totes','box labels','wardrobe boxes','furniture sliders'],
  toiletries:['body spray','dry shampoo','hair spray','cotton swabs','cough drops','allergy medicine','eye drops','baby wipes','feminine products','dental floss','mouth wash'],
};
/* the guess, or null when Basket really doesn't know: learned moves first, then the word list, then what you put away before */
function knownSec(name) {
  const k = keyOf(name);
  if (!k) return null;
  if (S.learn[k] && secById(S.learn[k])) return S.learn[k];
  const w = k.split(' ');
  let best = null, bestLen = 0;
  for (let n = Math.min(3, w.length); n >= 1; n--) {
    for (let i = 0; i + n <= w.length; i++) {
      let p = w.slice(i, i + n).join(' ');
      let sec = GUESS.get(p);
      if (!sec && n === 1 && p.length > 3) { const sg = p.replace(/(ies)$/, 'y').replace(/(es|s)$/, ''); sec = GUESS.get(sg) || GUESS.get(p.replace(/s$/, '')); }
      if (sec && n > bestLen) { best = sec; bestLen = n; }
    }
    if (best) break;
  }
  if (best && (secById(best) || OPTIONAL[best])) return best;
  const h = S.hist[k]; if (h && secById(h.sec)) return h.sec;
  return null;
}
function guessSec(name) {
  if (!keyOf(name)) return 'grocery';
  const s = knownSec(name);
  if (s && secById(s)) return s;
  return secById('grocery') ? 'grocery' : S.secs[0].id;
}
/* sections that only appear once they're needed, so nobody's list changes on its own */
const OPTIONAL = {
  unknown:{id:'unknown', name:'Unknown', emoji:'❔', color:'#d9d2c3', due:0, first:true},
  /* things to buy for the move: kept off the weekly shopping trip and the budget estimate unless you turn them on */
  moving:{id:'moving', name:'Moving', emoji:'🚚', color:'#b6e86f', due:0, skipShop:true},
  /* only comes back if it was removed and Home Base sends supplies */
  detailing:{...SECTIONS.find(x => x.id === 'detailing')},
};
function ensureSec(id) {
  if (secById(id)) return true;
  const o = OPTIONAL[id]; if (!o) return false;
  const s = {id:o.id, name:o.name, emoji:o.emoji, color:o.color, due:o.due || 0};
  if (o.first) S.secs.unshift(s); else S.secs.push(s);
  if (o.skipShop && !S.settings.shopSkip.includes(id)) S.settings.shopSkip.push(id);
  return true;
}
/* an empty Unknown section tucks itself away again */
function tidyUnknown() {
  if (secById('unknown') && !S.items.some(i => i.sec === 'unknown')) { S.secs = S.secs.filter(s => s.id !== 'unknown'); collapsed.delete('unknown'); }
}
/* the guess table: single words from the lists above, plus the real multi-word phrases below */
const GUESS = (() => {
  const m = new Map();
  const phrases = {
    toiletries:['face wash','body wash','bar soap','hand soap','tooth brush','shaving cream','lip balm','hair gel','q tips','cotton balls','band aids','contact solution','nail clippers','hair ties','face cream'],
    home:['paper towels','paper towel','toilet paper','trash bags','garbage bags','dish soap','dishwasher pods','laundry detergent','dryer sheets','fabric softener','aluminum foil','plastic wrap','sandwich bags','light bulb','light bulbs','air freshener','paper plates','hand sanitizer'],
    detailing:['microfiber towels','clay bar','clay mitt','ceramic coating','ceramic spray','polishing pads','foam pads','tire shine','tire dressing','all purpose cleaner','interior detailer','interior cleaner','quick detailer','detail spray','detailing brushes','wheel brush','wash mitt','foam cannon','pressure washer','shop vac','iron remover','wheel cleaner','spray bottles','spray bottle','car soap','car wash soap','grit guard','leather conditioner','leather cleaner','carpet shampoo','upholstery cleaner','glass cleaner','trim restorer','drying towel'],
    clothes:['t shirt','chef pants','chef coat','non slip shoes','work shoes'],
    kids:['school supplies','glue stick','googly eyes','construction paper','coloring book','play doh'],
    snacks:['fruit snacks','juice boxes','juice box','applesauce pouches','string cheese','trail mix','cheez its','animal crackers','rice krispies','granola bars','granola bar'],
    lunch:['lunch meat','deli meat','turkey slices','ham slices','lunch bag','lunch bags','ice pack','lunch box'],
    grocery:['ground beef','ground turkey','olive oil','pasta sauce','peanut butter','pancake mix','hot dogs','hamburger buns','frozen pizza','ice cream','sour cream','cream cheese','frozen veggies'],
  };
  for (const [sec, s] of Object.entries(WORDS)) for (const w of s.split(' ')) {
    /* a single word only counts if it isn't just part of a phrase from another section */
    if (!m.has(w)) m.set(w, sec);
  }
  /* single words that are too vague alone */
  ['cream','paper','soap','bags','bag','oil','towel','towels','cleaner','spray','bottle','bottles','sauce','pads','pad','brush','box','bar','bars','treats','slices','meat','cheese','shoes','juice','frozen','light','wash','supplies','solution','sheets','plates','cups','hand','car','tire','wheel','glass','interior','leather','shop','foam','clay','school','ice','lunch','t'].forEach(w => { if (!['cheese','juice','meat','brush'].includes(w)) m.delete(w); });
  m.set('cheese', 'grocery'); m.set('juice', 'grocery'); m.set('meat', 'grocery');
  for (const [sec, list] of Object.entries(phrases)) list.forEach(p => m.set(p, sec));
  /* the extra words only fill gaps, so nothing that already had a home moves */
  for (const [sec, w] of Object.entries(MORE_WORDS)) for (const x of w.split(' ')) if (x.length > 2 && !m.has(x)) m.set(x, sec);
  for (const [sec, list] of Object.entries(MORE_PHRASES)) list.forEach(p => { if (!m.has(p)) m.set(p, sec); });
  return m;
})();

/* ---------------- state ---------------- */
function blank() {
  return {v:1, items:[], secs:SECTIONS.map(s => ({...s})), hist:{}, learn:{}, plan:{}, lib:{}, receipts:[], hbLinks:{}, hbSeen:[],
    settings:{sound:true, motion:'full', theme:'kraft', mode:'auto', simple:false, shopSkip:[]},
    created:Date.now(), updatedAt:Date.now()};
}
function normalize(o) {
  const b = blank();
  if (!o || typeof o !== 'object') return b;
  const S2 = Object.assign(b, o);
  S2.settings = Object.assign(blank().settings, o.settings || {});
  if (!Array.isArray(S2.secs) || !S2.secs.length) S2.secs = blank().secs;
  S2.secs = S2.secs.filter(s => s && s.id).map(s => ({id:String(s.id), name:String(s.name || 'List'), emoji:s.emoji || '📦', color:s.color || '#e8d9b5', due:+s.due || 0}));
  const ids = new Set(S2.secs.map(s => s.id));
  S2.items = (Array.isArray(S2.items) ? S2.items : []).filter(i => i && i.name).map(i => ({
    id:i.id || uid(), name:String(i.name).slice(0, 80), qty:clamp(+i.qty || 1, 1, 99), sec:ids.has(i.sec) ? i.sec : S2.secs[0].id,
    pin:!!i.pin, due:/^\d{4}-\d\d-\d\d$/.test(i.due || '') ? i.due : '', note:String(i.note || '').slice(0, 120), est:Math.max(0, Math.round(+i.est || 0)),
    at:+i.at || Date.now(), done:!!i.done, doneAt:+i.doneAt || 0, meal:i.meal && i.meal.d ? {d:i.meal.d, s:i.meal.s} : null}));
  ['hist', 'learn', 'plan', 'lib'].forEach(k => { if (!S2[k] || typeof S2[k] !== 'object' || Array.isArray(S2[k])) S2[k] = {}; });
  if (!Array.isArray(S2.settings.shopSkip)) S2.settings.shopSkip = [];
  const src = S2.fcSource;
  S2.fcSource = src && typeof src.planId === 'string' && /^[a-z0-9]{8,48}$/.test(src.planId) &&
    Number.isSafeInteger(src.revision) && src.revision > 0
    ? {planId:src.planId, revision:src.revision} : null;
  S2.move = cleanMove(S2.move);
  S2.hbLinks = S2.hbLinks && typeof S2.hbLinks === 'object' && !Array.isArray(S2.hbLinks)
    ? Object.fromEntries(Object.entries(S2.hbLinks).filter(([k, v]) => /^[a-z0-9_-]{1,64}$/.test(k) && typeof v === 'string').slice(-300)) : {};
  S2.hbSeen = (Array.isArray(S2.hbSeen) ? S2.hbSeen : []).filter(x => typeof x === 'string').slice(-50);
  S2.receipts = (Array.isArray(S2.receipts) ? S2.receipts : []).filter(r => r && r.format === 'flapjack-handoff' && r.kind === 'basket.receipt' && r.data).slice(-50);
  /* meal plans older than a week drop off; saved meals stay */
  const old = addDays(today(), -7);
  Object.keys(S2.plan).forEach(d => { if (d < old) delete S2.plan[d]; });
  return S2;
}
/* the move-out plan lives beside the list (older versions keep it untouched): a day and a packing checklist */
const ROOMS = [['kitchen', 'Kitchen', '🍳'], ['bedroom', 'Bedroom', '🛏️'], ['kids', "Kids' room", '🧸'], ['bath', 'Bathroom', '🛁'], ['living', 'Living room', '🛋️'],
  ['garage', 'Garage', '🔧'], ['detailing', 'Detailing gear', '🚗'], ['papers', 'Papers', '📄'], ['other', 'Other', '📦']];
function cleanMove(m) {
  if (!m || typeof m !== 'object' || Array.isArray(m)) return null;
  const rooms = new Set(ROOMS.map(r => r[0]));
  const pack = (Array.isArray(m.pack) ? m.pack : []).filter(x => x && typeof x.name === 'string' && x.name.trim()).slice(0, 300).map(x => ({
    id:typeof x.id === 'string' && x.id ? x.id.slice(0, 40) : uid(), name:x.name.trim().slice(0, 80), room:rooms.has(x.room) ? x.room : 'other', done:!!x.done, at:+x.at || Date.now()}));
  return {on:m.on !== false, date:/^\d{4}-\d\d-\d\d$/.test(m.date || '') ? m.date : '', pack, created:+m.created || Date.now()};
}
let S = blank();
const secById = id => S.secs.find(s => s.id === id);
const openItems = () => S.items.filter(i => !i.done);
const doneItems = () => S.items.filter(i => i.done);
const itemById = id => S.items.find(i => i.id === id);
const openByKey = k => S.items.find(i => !i.done && keyOf(i.name) === k);

/* ---------------- storage ---------------- */
let dbp = null;
function db() {
  if (!dbp) dbp = new Promise((res, rej) => {
    if (!('indexedDB' in window)) return rej(new Error('no idb'));
    const r = indexedDB.open(DB_NAME, 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  }).catch(e => { dbp = null; throw e; });
  return dbp;
}
async function load() {
  try {
    const d = await db();
    const v = await new Promise((res, rej) => { const q = d.transaction('kv').objectStore('kv').get('state'); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
    if (v) return v;
  } catch (e) {}
  try { const l = localStorage.getItem(STORE_KEY); if (l) return JSON.parse(l); } catch (e) {}
  return null;
}
let saveTimer = null;
function save() { S.updatedAt = Date.now(); clearTimeout(saveTimer); saveTimer = setTimeout(saveNow, 120); }
async function saveNow() {
  clearTimeout(saveTimer); saveTimer = null;
  const copy = JSON.parse(JSON.stringify(S));
  try { localStorage.setItem(STORE_KEY, JSON.stringify(copy)); } catch (e) {}
  try {
    const d = await db();
    await new Promise((res, rej) => { const t = d.transaction('kv', 'readwrite'); t.objectStore('kv').put(copy, 'state'); t.oncomplete = res; t.onerror = () => rej(t.error); });
  } catch (e) {}
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && saveTimer) saveNow(); });

/* ---------------- sound (made on the fly, no files) ---------------- */
let AC = null;
function ac() {
  if (!AC) {
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return null;
    try {
      AC = new C();
      /* everything goes through a soft low-pass so nothing sounds bright or tinny */
      const lp = AC.createBiquadFilter(), g = AC.createGain();
      lp.type = 'lowpass'; lp.frequency.value = 2000; lp.Q.value = .5; g.gain.value = .9;
      lp.connect(g).connect(AC.destination); AC.out = lp;
    } catch (e) { return null; }
  }
  if (AC.state === 'suspended') AC.resume().catch(() => {});
  return AC;
}
['touchstart','pointerdown','keydown'].forEach(ev => document.addEventListener(ev, () => ac(), {passive:true}));
function tone(f, dur, type = 'sine', vol = .15, when = 0, slide) {
  const a = ac(); if (!a) return;
  const t = a.currentTime + when, o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
  g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + .012); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  o.connect(g).connect(a.out || a.destination); o.start(t); o.stop(t + dur + .02);
}
function noise(dur, vol = .12, when = 0, f1 = 800, f2 = 3000) {
  const a = ac(); if (!a) return;
  const t = a.currentTime + when, n = Math.floor(a.sampleRate * dur), buf = a.createBuffer(1, n, a.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
  s.buffer = buf; f.type = 'bandpass'; f.frequency.setValueAtTime(f1, t); f.frequency.exponentialRampToValueAtTime(f2, t + dur); g.gain.value = vol;
  s.connect(f).connect(g).connect(a.out || a.destination); s.start(t);
}
/* warm and low: soft sine tones, paper rustles and a woody basket thunk */
const SFX = {
  tap() { tone(300, .06, 'sine', .07, 0, 240); },
  pop() { tone(240, .1, 'sine', .09, 0, 380); },
  paper() { noise(.12, .07, 0, 380, 900); tone(330, .08, 'sine', .04, .03, 420); },
  scratch() { noise(.16, .05, 0, 1100, 520); },
  thunk() { tone(150, .16, 'sine', .16, 0, 92); noise(.07, .06, 0, 300, 160); },
  flap() { noise(.09, .06, 0, 260, 700); },
  swish() { noise(.2, .06, 0, 350, 1300); },
  error() { tone(196, .16, 'sine', .08, 0, 165); tone(147, .24, 'sine', .07, .14); },
  stamp() { tone(90, .12, 'sine', .2, 0, 55); noise(.06, .08, 0, 250, 180); },
  clink() { tone(659, .07, 'sine', .045); tone(988, .26, 'sine', .028, .05); },
  sparkle() { [392, 494, 587, 784].forEach((f, i) => tone(f, .38, 'sine', .045, i * .08)); },
  done() { noise(.1, .04, 0, 500, 1400); tone(330, .5, 'sine', .07, .05); tone(415, .6, 'sine', .06, .12); tone(494, .7, 'sine', .055, .2); tone(659, .8, 'sine', .04, .3); },
};
function sfx(n) { if (S.settings.sound === false) return; try { SFX[n](); } catch (e) {} }

/* ---------------- motion helpers ---------------- */
const calm = () => S.settings.motion === 'calm';
const fx = () => $('#fx');
function center(el) { const r = el.getBoundingClientRect(); return {x:r.left + r.width / 2, y:r.top + r.height / 2}; }
/* a little paper slip with the item's name flies from one spot to another */
function slip(from, to, text, {delay = 0, dur = 620, color = '#fffaf0'} = {}) {
  if (calm()) return wait(delay);
  const n = document.createElement('div'); n.className = 'fslip'; n.textContent = text; n.style.setProperty('--c', color);
  fx().appendChild(n);
  const mx = (from.x + to.x) / 2 + (Math.random() - .5) * 60, my = Math.min(from.y, to.y) - 60 - Math.random() * 50, r = (Math.random() - .5) * 40;
  const a = n.animate([
    {transform:`translate(${from.x}px,${from.y}px) translate(-50%,-50%) rotate(0deg) scale(1)`, opacity:1, easing:'ease-out'},
    {transform:`translate(${mx}px,${my}px) translate(-50%,-50%) rotate(${r}deg) scale(.9)`, offset:.45, easing:'ease-in'},
    {transform:`translate(${to.x}px,${to.y}px) translate(-50%,-50%) rotate(${r * 2}deg) scale(.25)`, opacity:.7}
  ], {duration:dur, delay, fill:'both'});
  return a.finished.then(() => n.remove(), () => n.remove());
}
function popText(pt, text, c = '') {
  if (calm()) return;
  const n = document.createElement('div'); n.className = 'fpop ' + c; n.textContent = text; fx().appendChild(n);
  n.animate([
    {transform:`translate(${pt.x}px,${pt.y}px) translate(-50%,-50%) scale(.6) rotate(-6deg)`, opacity:0},
    {transform:`translate(${pt.x}px,${pt.y - 20}px) translate(-50%,-50%) scale(1.15) rotate(-6deg)`, opacity:1, offset:.2},
    {transform:`translate(${pt.x}px,${pt.y - 26}px) translate(-50%,-50%) scale(1) rotate(-6deg)`, opacity:1, offset:.7},
    {transform:`translate(${pt.x}px,${pt.y - 70}px) translate(-50%,-50%) scale(.95) rotate(-6deg)`, opacity:0}
  ], {duration:1600, easing:'ease-out', fill:'both'}).finished.then(() => n.remove(), () => n.remove());
}
function sparkle(el, n = 10) {
  if (calm() || !el) return;
  const c = el.x != null ? el : center(el), cols = ['#ffd23f', '#fff3b0', '#ffffff', '#ffb000'];
  for (let i = 0; i < n; i++) {
    const s = document.createElement('div'); s.className = 'fspark'; s.textContent = i % 3 ? '✦' : '✧';
    s.style.color = cols[i % cols.length]; s.style.fontSize = (12 + Math.random() * 14) + 'px'; fx().appendChild(s);
    const a = (i / n) * Math.PI * 2 + Math.random() * .5, d = 36 + Math.random() * 46, x = c.x + Math.cos(a) * d, y = c.y + Math.sin(a) * d * .75;
    s.animate([
      {transform:`translate(${c.x}px,${c.y}px) translate(-50%,-50%) scale(.2) rotate(0deg)`, opacity:0},
      {transform:`translate(${(c.x + x) / 2}px,${(c.y + y) / 2}px) translate(-50%,-50%) scale(1.3) rotate(90deg)`, opacity:1, offset:.35},
      {transform:`translate(${x}px,${y - 14}px) translate(-50%,-50%) scale(.4) rotate(200deg)`, opacity:0}
    ], {duration:650 + Math.random() * 300, delay:Math.random() * 90, easing:'cubic-bezier(.2,.8,.3,1)', fill:'both'}).finished.then(() => s.remove(), () => s.remove());
  }
}
function reward(el, big = false) { sparkle(el, big ? 18 : 10); sfx(big ? 'sparkle' : 'clink'); }
function cls(el, c, ms = 600) { if (!el) return; el.classList.remove(c); void el.offsetWidth; el.classList.add(c); setTimeout(() => el.classList.remove(c), ms); }
function confetti(n = 110) {
  if (calm()) return;
  const cv = $('#confetti'), dpr = window.devicePixelRatio || 1;
  cv.width = innerWidth * dpr; cv.height = innerHeight * dpr;
  const g = cv.getContext && cv.getContext('2d'); if (!g) return; g.scale(dpr, dpr);
  const cols = ['#ffcf4a','#8fd694','#ff8fab','#8ecdf7','#c9b2ff','#fff','#ffa98a'];
  const P = Array.from({length:n}, () => ({x:innerWidth / 2 + (Math.random() - .5) * 80, y:innerHeight * .4, vx:(Math.random() - .5) * 15, vy:-Math.random() * 15 - 6,
    r:Math.random() * 6.28, vr:(Math.random() - .5) * .4, w:6 + Math.random() * 8, h:4 + Math.random() * 6, c:cols[Math.floor(Math.random() * cols.length)]}));
  const t0 = performance.now();
  const step = now => {
    g.clearRect(0, 0, innerWidth, innerHeight);
    const age = now - t0;
    P.forEach(p => {
      p.vy += .45; p.vx *= .99; p.x += p.vx; p.y += p.vy; p.r += p.vr;
      g.save(); g.translate(p.x, p.y); g.rotate(p.r); g.globalAlpha = clamp(1 - (age - 2000) / 800, 0, 1);
      g.fillStyle = p.c; g.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); g.restore();
    });
    if (age < 2800) requestAnimationFrame(step); else g.clearRect(0, 0, innerWidth, innerHeight);
  };
  requestAnimationFrame(step);
}
let toastT = null;
function toast(msg, ms = 2600, act) {
  const t = $('#toast');
  t.innerHTML = `<span>${esc(msg)}</span>` + (act ? `<button type="button" class="tact">${esc(act.label)}</button>` : '');
  t.classList.toggle('has-act', !!act);
  t.onclick = act ? ev => { if (ev.target.closest('.tact')) { t.classList.remove('on'); clearTimeout(toastT); t.onclick = null; act.fn(); } } : null;
  t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), ms);
}

/* ---------------- list changes ---------------- */
/* amounts with a unit stay with the thing: "2 lb ground beef" is one Ground beef, 2 lb (kept in its note) */
const UNITS = {lb:'lb', lbs:'lb', pound:'lb', pounds:'lb', oz:'oz', ounce:'oz', ounces:'oz', kg:'kg', kgs:'kg', kilo:'kg', kilos:'kg', kilogram:'kg', kilograms:'kg',
  g:'g', gram:'g', grams:'g', gal:'gal', gals:'gal', gallon:'gal', gallons:'gal', dozen:'dozen', doz:'dozen', qt:'qt', quart:'qt', quarts:'qt', pt:'pt', pint:'pt', pints:'pt',
  l:'L', liter:'L', liters:'L', litre:'L', litres:'L', ml:'ml'};
const U_RE = '(' + Object.keys(UNITS).sort((a, b) => b.length - a.length).join('|') + ')';
const N_RE = '(\\d+(?:\\.\\d+)?(?:\\s+\\d+\\/\\d+)?|\\d+\\/\\d+|½|¼|¾|an?)';
const AMT_FRONT = new RegExp(`^${N_RE}\\s*${U_RE}\\.?(?:\\s+of)?\\s+(.+)$`, 'i');
const AMT_BACK = new RegExp(`^(.+?)[\\s,(]+${N_RE}\\s*${U_RE}\\.?\\)?$`, 'i');
const AMT_ONLY = new RegExp(`^${N_RE}\\s*${U_RE}\\.?$`, 'i');
const amtText = (n, u) => `${/^an?$/i.test(n) ? '1' : n} ${UNITS[u.toLowerCase()]}`;
function amtNum(a) {
  const m = String(a || '').match(/^(\d+(?:\.\d+)?|\d+\/\d+|½|¼|¾) (lb|oz|kg|g|gal|dozen|qt|pt|L|ml)$/);
  if (!m) return null;
  const n = m[1] === '½' ? .5 : m[1] === '¼' ? .25 : m[1] === '¾' ? .75 : m[1].includes('/') ? m[1].split('/')[0] / m[1].split('/')[1] : +m[1];
  return n > 0 && isFinite(n) ? {n, u:m[2]} : null;
}
/* same unit adds up ("1 lb" + "2 lb" = "3 lb"); anything else is kept side by side */
function addAmt(a, b) {
  if (!a) return b || ''; if (!b) return a;
  const x = amtNum(a), y = amtNum(b);
  if (x && y && x.u === y.u) return `${+(x.n + y.n).toFixed(2)} ${x.u}`;
  return `${a} + ${b}`.slice(0, 60);
}
/* a list that says "ground beef, 2 lb": the bare amount belongs to the thing before it */
function joinAmounts(list) {
  const out = [];
  for (const p of list) { if (!p.name && p.amt && out.length) out[out.length - 1].amt = addAmt(out[out.length - 1].amt, p.amt); else if (p.name) out.push(p); }
  return out;
}
/* put an amount into a row's note without losing what was written there */
function noteWithAmt(note, amt) {
  if (!amt) return note || '';
  if (!note) return amt;
  if (amtNum(note)) return addAmt(note, amt);
  return `${note}, ${amt}`.slice(0, 120);
}
/* "2 milk", "milk x2", "shampoo!" (don't forget), "towels $12" (about how much), "2 lb ground beef" (an amount) */
function parseEntry(raw) {
  let s = String(raw || '').trim().replace(/\s+/g, ' ');
  let qty = 1, pin = false, est = 0, amt = '';
  if (/^!|!$/.test(s)) { pin = true; s = s.replace(/^!+|!+$/g, '').trim(); }
  const money = s.match(/\$\s?(\d+(?:\.\d{1,2})?)/);
  if (money) { est = parseMoney(money[1]); s = s.replace(money[0], '').trim(); }
  s = s.replace(/^[-•*,\s]+|[,\s]+$/g, '');
  let m = s.match(AMT_ONLY);
  if (m) return {name:'', qty:1, pin, est, amt:amtText(m[1], m[2])};
  if ((m = s.match(AMT_FRONT))) { amt = amtText(m[1], m[2]); s = m[3]; }
  else if ((m = s.match(/^dozen\s+(.+)$/i))) { amt = '1 dozen'; s = m[1]; }
  m = s.match(/^(\d{1,2})\s*x?\s+(.+)$/i);
  if (m && !AMT_FRONT.test(s)) { qty = +m[1]; s = m[2]; }
  else if ((m = s.match(/^(.+?)\s*(?:x\s*(\d{1,2})|\((\d{1,2})\))$/i))) { qty = +(m[2] || m[3]); s = m[1]; }
  if (!amt && (m = s.match(AMT_BACK))) { amt = amtText(m[2], m[3]); s = m[1]; }
  s = s.replace(/^[-•*,\s]+|[,(\s]+$/g, '');
  return {name:cap1(s).slice(0, 80), qty:clamp(qty || 1, 1, 99), pin, est, amt};
}
function dueFor(sec) { const d = secById(sec)?.due; return d ? addDays(today(), d) : ''; }
function addItem({name, qty = 1, sec, pin = false, est = 0, due = null, note = '', meal = null, amt = ''}) {
  name = String(name || '').trim(); if (!name) return null;
  const k = keyOf(name);
  const same = openByKey(k);
  if (same) {
    /* already on the list: bump it instead of adding a twin. An amount ("2 lb") adds to the note, not the count. */
    if (amt) { same.note = noteWithAmt(same.note, amt); if (qty > 1) same.qty = clamp(same.qty + qty, 1, 99); }
    else if (qty > 1 || same.qty > 1) same.qty = clamp(same.qty + qty, 1, 99);
    if (pin) same.pin = true;
    if (est && !same.est) same.est = est;
    if (note && !same.note) same.note = note;
    save(); return {item:same, dup:true};
  }
  sec = sec && secById(sec) ? sec : guessSec(name);
  const it = {id:uid(), name:cap1(name), qty, sec, pin, due:due == null ? dueFor(sec) : due, note:noteWithAmt(note, amt).slice(0, 120), est, at:Date.now(), done:false, doneAt:0, meal};
  S.items.push(it); save();
  return {item:it, dup:false};
}
function setDone(id, on) {
  const it = itemById(id); if (!it) return null;
  it.done = !!on; it.doneAt = on ? Date.now() : 0; save(); return it;
}
function removeItem(id) { const i = S.items.findIndex(x => x.id === id); if (i < 0) return null; const [it] = S.items.splice(i, 1); save(); return it; }
function putAway(ids = null) {
  const list = doneItems().filter(i => !ids || ids.includes(i.id));
  list.forEach(gotForMeals);
  list.forEach(it => {
    const k = keyOf(it.name), h = S.hist[k] || {name:it.name, sec:it.sec, n:0, last:0};
    h.name = it.name; h.sec = it.sec; h.n++; h.last = Date.now(); if (it.est) h.est = it.est; S.hist[k] = h;
  });
  const gone = new Set(list.map(i => i.id));
  S.items = S.items.filter(i => !gone.has(i.id));
  tidyUnknown();
  /* keep the memory small */
  const keys = Object.keys(S.hist);
  if (keys.length > 400) keys.sort((a, b) => S.hist[a].last - S.hist[b].last).slice(0, keys.length - 400).forEach(k => delete S.hist[k]);
  save(); return list;
}
function learnSec(name, sec) { const k = keyOf(name); if (!k) return; S.learn[k] = sec; const ks = Object.keys(S.learn); if (ks.length > 500) delete S.learn[ks[0]]; }
function buyAgain(filter = '', max = 8) {
  const f = keyOf(filter);
  return Object.entries(S.hist)
    .filter(([k]) => !openByKey(k) && !S.items.some(i => i.done && keyOf(i.name) === k) && (!f || k.includes(f)) && k !== f)
    .sort((a, b) => (f ? (b[0].startsWith(f) - a[0].startsWith(f)) : 0) || b[1].n - a[1].n || b[1].last - a[1].last)
    .slice(0, max).map(([, h]) => h);
}
function sortItems(list) {
  return list.slice().sort((a, b) => (a.due || '9999') .localeCompare(b.due || '9999') || a.at - b.at);
}
function dueTag(it) {
  if (!it.due) return '';
  const t = today(), d = Math.round((Date.parse(it.due + 'T12:00:00') - Date.parse(t + 'T12:00:00')) / 864e5);
  if (d < 0) return `<span class="tag late">was due ${shortDay(it.due)}</span>`;
  if (d === 0) return `<span class="tag soon">today</span>`;
  if (d === 1) return `<span class="tag soon">tomorrow</span>`;
  if (d < 7) return `<span class="tag">by ${shortDay(it.due)}</span>`;
  return `<span class="tag">by ${monDay(it.due)}</span>`;
}

/* ---------------- header ---------------- */
function renderHeader(bump = false) {
  const open = openItems(), done = doneItems().length;
  const est = open.reduce((a, i) => a + i.est * i.qty, 0);
  const bits = [open.length ? `${open.length} thing${open.length === 1 ? '' : 's'} to get` : 'All caught up'];
  if (est) bits.push(`about ${fmt(est)}`);
  $('#sub').textContent = bits.join(' · ');
  const n = $('#basketN'); n.textContent = done; $('#basketBtn').classList.toggle('empty', !done);
  if (bump && !calm()) cls($('#basketBtn'), 'wiggle', 600);
}

/* ---------------- list view ---------------- */
function itemHTML(it, i = 0, opts = {}) {
  const s = secById(it.sec);
  const bits = [];
  if (opts.showSec && s) bits.push(`<span class="tag sec">${s.emoji} ${esc(s.name)}</span>`);
  if (it.note) bits.push(`<span class="tag note">${esc(it.note)}</span>`);
  if (it.est) bits.push(`<span class="tag">~${fmt(it.est * it.qty)}</span>`);
  const due = dueTag(it); if (due) bits.push(due);
  return `<div class="it${it.done ? ' done' : ''}${opts.enter ? ' enter' : ''}" data-id="${it.id}" style="--i:${i}" role="button" tabindex="0">
    <span class="ck" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.2 4.2L19 7"/></svg></span>
    <span class="nm"><span class="tx">${esc(it.name)}</span>${it.qty > 1 ? `<b class="q">×${it.qty}</b>` : ''}</span>
    ${bits.length ? `<span class="tags">${bits.join('')}</span>` : ''}
  </div>`;
}
let collapsed = new Set();
let justAdded = null;
function renderList(enter = false) {
  const open = openItems();
  const pins = sortItems(open.filter(i => i.pin));
  $('#pinned').innerHTML = moveCardHTML() + (pins.length ? `<div class="sticky${enter ? ' enter' : ''}"><div class="st-h"><span class="pinpin">📌</span>Don't forget</div>
    <div class="items">${pins.map((it, i) => itemHTML(it, i, {showSec:true, enter:it.id === justAdded})).join('')}</div></div>` : '');
  let k = 0;
  const cards = S.secs.map(s => {
    const list = sortItems(open.filter(i => !i.pin && i.sec === s.id));
    if (!list.length) return '';
    const shut = collapsed.has(s.id);
    return `<div class="pad${shut ? ' shut' : ''}${enter ? ' enter' : ''}" data-sec="${s.id}" style="--c:${s.color};--k:${k++}">
      <button type="button" class="pad-h" data-a="fold"><span class="pe">${s.emoji}</span><span class="pn">${esc(s.name)}</span><span class="pc">${list.length}</span><span class="pf">⌄</span></button>
      <div class="items">${list.map((it, i) => itemHTML(it, i, {enter:it.id === justAdded})).join('')}</div>
      ${s.id === 'unknown' ? '<button type="button" class="pad-add" data-a="sort">Sort these</button>' : s.id === 'moving' ? '<button type="button" class="pad-add" data-a="move">🚚 Moving plan</button>' : '<button type="button" class="pad-add" data-a="addto">＋ add</button>'}
    </div>`;
  }).join('');
  const empty = S.secs.filter(s => s.id !== 'unknown' && !open.some(i => !i.pin && i.sec === s.id));
  $('#secList').innerHTML = cards || (pins.length || S.move?.on ? '' : emptyHTML());
  $('#empties').innerHTML = (cards || pins.length) && empty.length ? `<div class="empties"><div class="em-h">Nothing on these yet</div>
    <div class="chips">${empty.map(s => `<button type="button" class="chip" data-sec="${s.id}" style="--c:${s.color}">${s.emoji} ${esc(s.name)}</button>`).join('')}</div></div>` : '';
  justAdded = null;
}
function emptyHTML() {
  const done = doneItems().length;
  return `<div class="empty-state">
    <div class="es-art">🧺</div>
    <h2>${done ? 'Everything is in the basket' : 'Your list is empty'}</h2>
    <p>${done ? 'Tap the basket up top to put it all away.' : 'Type anything you need below: shampoo, milk, socks, microfiber towels. Basket sorts it for you.'}</p>
    <div class="es-tips"><span>2 milk</span><span>face wash!</span><span>clay bar $25</span></div>
    <p class="small">A number in front sets how many. A ! means don't forget. A $ amount is about what it costs.</p>
  </div>`;
}
function renderAll(enter = false) {
  renderHeader();
  if (view === 'list') renderList(enter);
  if (view === 'shop') renderShop();
  if (view === 'meals') renderMeals();
  if (view === 'more') renderMore();
}

/* checking things off: the line gets crossed out, then a slip drops into the basket */
const checking = new Set();
async function checkOff(id, el) {
  const it = itemById(id); if (!it || it.done || checking.has(id)) return;
  checking.add(id);
  const secBefore = openItems().filter(i => !i.pin && i.sec === it.sec).length;
  setDone(id, true);
  sfx('scratch');
  if (el) { el.classList.add('checking'); }
  if (!calm()) await wait(330);
  if (el && el.isConnected) {
    const from = center(el.querySelector('.tx') || el);
    el.classList.add('leaving');
    slip(from, center($('#basketBtn')), it.name, {color:secById(it.sec)?.color}).then(() => { sfx('thunk'); renderHeader(true); });
    if (!calm()) await wait(240);
  } else { sfx('thunk'); }
  checking.delete(id);
  const pad = el?.closest('.pad');
  if (!it.pin && secBefore === 1 && pad) { const c = center(pad); popText(c, 'Got it all!', 'stamp'); setTimeout(() => reward(c, true), 150); }
  renderHeader(calm()); renderList();
  toast(`${it.name} is in the basket`, 2400, {label:'Undo', fn:() => { setDone(id, false); sfx('pop'); renderAll(); }});
  if (!openItems().length && doneItems().length) setTimeout(() => { confetti(); sfx('done'); }, 400);
}

/* tap to check, hold to edit */
function bindItems(root, onTap) {
  let t = null, held = false, x0 = 0, y0 = 0, tgt = null;
  root.addEventListener('pointerdown', e => {
    const el = e.target.closest('.it'); if (!el) return;
    held = false; tgt = el; x0 = e.clientX; y0 = e.clientY;
    el.classList.add('press');
    clearTimeout(t); t = setTimeout(() => { held = true; el.classList.remove('press'); sfx('pop'); editItem(el.dataset.id); }, 460);
  });
  const cancel = () => { clearTimeout(t); tgt?.classList.remove('press'); };
  root.addEventListener('pointermove', e => { if (tgt && Math.hypot(e.clientX - x0, e.clientY - y0) > 9) cancel(); });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(n => root.addEventListener(n, cancel));
  root.addEventListener('contextmenu', e => { if (e.target.closest('.it')) e.preventDefault(); });
  root.addEventListener('click', e => {
    const el = e.target.closest('.it'); if (!el) return;
    if (held) { held = false; return; }
    onTap(el.dataset.id, el);
  });
}

/* ---------------- quick add ---------------- */
let adSec = null, adPinned = false;
const adIn = () => $('#adIn');
function renderAdPanel() {
  const v = adIn().value, parsed = parseEntry(v), guess = parsed.name ? guessSec(parsed.name) : null, cur = adSec || guess;
  const again = buyAgain(parsed.name, v ? 5 : 10);
  const p = $('#adPanel');
  p.innerHTML = `${again.length ? `<div class="ad-l">${v ? 'Had it before' : 'Buy again'}</div><div class="chips again">${again.map(h => `<button type="button" class="chip ag" data-again="${esc(h.name)}">${secById(h.sec)?.emoji || '📦'} ${esc(h.name)}</button>`).join('')}</div>` : ''}
    ${v.trim() ? `<div class="ad-l">Goes in</div><div class="chips secs">${S.secs.filter(s => s.id !== 'unknown').map(s => `<button type="button" class="chip${s.id === cur ? ' on' : ''}" data-sec="${s.id}" style="--c:${s.color}">${s.emoji} ${esc(s.name)}</button>`).join('')}</div>` : ''}
    ${!v.trim() && !again.length ? `<div class="ad-hint">Type what you need. <b>2 milk</b> sets how many, <b>!</b> means don't forget, <b>$12</b> is about what it costs. Commas or a pasted list add several at once.</div>` : ''}
    ${!v.trim() ? `<div class="chips"><button type="button" class="chip" id="adTalk">🎙️ Talk a list</button><button type="button" class="chip" id="adPasteList">📋 Paste a list</button></div>` : ''}`;
  const on = $('.chips.secs .chip.on', p); if (on && !calm()) on.scrollIntoView({block:'nearest', inline:'center'});
  $('#adPin').classList.toggle('on', adPinned || parsed.pin);
}
function commitAdd() {
  const raw = adIn().value.trim(); if (!raw) { adIn().focus(); return; }
  const parts = raw.split(/\s*[,\n;]\s*/).filter(Boolean);
  const added = [], before = batchMark();
  for (const p of joinAmounts(parts.map(parseEntry))) {
    const sec = adSec || guessSec(p.name);
    if (adSec && adSec !== guessSec(p.name)) learnSec(p.name, adSec);
    const r = addItem({name:p.name, qty:p.qty, sec, pin:p.pin || adPinned, est:p.est, amt:p.amt});
    if (r) added.push(r);
  }
  if (!added.length) return;
  adIn().value = ''; adSec = null; adPinned = false;
  const from = center(adIn());
  justAdded = added[added.length - 1].item.id;
  renderHeader(); renderList(); renderAdPanel();
  sfx('paper');
  added.forEach((r, i) => {
    const el = $(`#view-list .it[data-id="${r.item.id}"]`);
    if (el) { const to = center(el); slip(from, to, r.item.name, {delay:i * 90, dur:520, color:secById(r.item.sec)?.color}); }
  });
  const first = added[0];
  if (added.length === 1) {
    const s = secById(first.item.sec);
    toast(first.dup ? `${first.item.name} was already on the list${first.item.qty > 1 ? `, now ×${first.item.qty}` : ''}` : `Added to ${s.emoji} ${s.name}`, 2200,
      first.dup ? null : {label:'Undo', fn:() => { removeItem(first.item.id); renderAll(); }});
  } else toast(`Added ${added.length} things`, 6000, {label:'Undo', fn:batchUndo(before)});
  const el = $(`#view-list .it[data-id="${first.item.id}"]`);
  if (el) { const r = el.getBoundingClientRect(); if (r.top < 60 || r.bottom > innerHeight - 200) el.scrollIntoView({block:'center', behavior:calm() ? 'auto' : 'smooth'}); }
}
function quickAddTo(sec) {
  setView('list'); adSec = sec; adIn().focus(); renderAdPanel();
}
/* ---------------- pasting a list ----------------
   A pasted list (one thing per line, or commas) becomes separate items.
   The add box is a single line, and phones join pasted lines into one,
   so the paste is caught first and shown as a preview to confirm. */
const PASTE_MAX = 60;
const BULLET = /^(?:[-*+•·▪◦‣–—>]+|\[[ xX✓✔]?\]|[☐☑☒✓✔✗]|\(?\d{1,2}[.)](?=\s)|\(\d{1,2}\)(?=\s))\s*/;
const VERB = /^(?:(?:we |i )?need to (?:buy|get|grab|pick up)|pick up|grab|buy)\s+(?=\S)/i;
function secByHeading(h) {
  const k = keyOf(h); if (!k) return null;
  const s = S.secs.find(x => keyOf(x.name) === k || x.id === k || keyOf(x.name).replace(/s$/, '') === k.replace(/s$/, ''));
  return s ? s.id : null;
}
/* text -> [{name, qty, pin, est, sec, key, times}] with in-paste repeats merged */
function parsePasteList(text, {sec = null, unknown = false} = {}) {
  const lines = String(text || '').replace(/\r\n?/g, '\n').split('\n');
  const out = [], byKey = new Map();
  let heading = null, cut = 0, parts = 0;
  const cutNames = [];
  for (let line of lines) {
    line = line.replace(/[\u200b\ufeff]/g, '').trim();
    if (!line) continue;
    /* "Detailing:" or "## Snacks" sets the section for the lines under it */
    const hm = line.match(/^#{1,6}\s+(.+?)\s*:?$/) || line.match(/^([^,;:$!]{1,30}):$/);
    if (hm) { heading = secByHeading(hm[1].replace(/^[^\p{L}\p{N}]+/u, '')); continue; }
    let lineSec = null, rest = line;
    const inline = line.match(/^([^,;:$!]{1,30}):\s*(.+)$/);
    if (inline && secByHeading(inline[1])) { lineSec = secByHeading(inline[1]); rest = inline[2]; }
    rest = rest.replace(BULLET, '');
    const found = joinAmounts(rest.split(/\s*(?:;|,(?!\d{3}\b))\s*/).map(part => parseEntry(part.replace(BULLET, '').replace(VERB, '').trim())));
    for (const p of found) {
      const k = keyOf(p.name); if (!k) continue;
      parts++;
      const have = byKey.get(k);
      if (have) {
        /* an amount adds to the amount; a plain repeat adds to the count */
        if (p.amt) have.amt = addAmt(have.amt, p.amt); else have.qty = clamp(have.qty + p.qty, 1, 99);
        if (p.amt && p.qty > 1) have.qty = clamp(have.qty + p.qty, 1, 99);
        have.times++;
        have.pin = have.pin || p.pin; if (!have.est && p.est) have.est = p.est;
        continue;
      }
      if (out.length >= PASTE_MAX) { if (!cutNames.some(n => keyOf(n) === k)) { cut++; cutNames.push(p.name); } continue; }
      const row = {...p, key:k, times:1, sec:sec || lineSec || heading || (unknown ? knownSec(p.name) || 'unknown' : guessSec(p.name))};
      byKey.set(k, row); out.push(row);
    }
  }
  /* parts counts every thing before repeats are merged, so "Milk, Milk" still reads as a list */
  out.cut = cut; out.cutNames = cutNames; out.parts = parts;
  return out;
}
/* where each row would land: new, already on the list, or already in the basket */
function pasteStatus(row) {
  const open = openByKey(row.key);
  if (open) return {kind:'open', item:open};
  if (S.items.some(i => i.done && keyOf(i.name) === row.key)) return {kind:'basket'};
  return {kind:'new'};
}
/* remember enough to put everything back with one Undo */
function batchMark() { return new Map(S.items.map(i => [i.id, {qty:i.qty, pin:i.pin, est:i.est, note:i.note}])); }
function batchUndo(before) {
  /* taken right after the batch, so later changes to other things are left alone */
  const fresh = new Set(S.items.filter(i => !before.has(i.id)).map(i => i.id));
  const bumped = S.items.filter(i => { const b = before.get(i.id); return b && (b.qty !== i.qty || b.pin !== i.pin || b.est !== i.est || b.note !== i.note); })
    .map(i => [i.id, before.get(i.id)]);
  let used = false;
  return () => {
    if (used) return; used = true;
    S.items = S.items.filter(i => !fresh.has(i.id));
    for (const [id, b] of bumped) { const it = itemById(id); if (it) Object.assign(it, b); }
    tidyUnknown();
    save(); sfx('flap'); renderAll(); toast('Put back how it was', 1800);
  };
}
function addPasted(rows, {pinAll = false} = {}) {
  const before = batchMark(), added = [];
  for (const r of rows) {
    const st = pasteStatus(r);
    if (st.kind === 'open') {
      const it = st.item;
      if (r.amt) { it.note = noteWithAmt(it.note, r.amt); if (r.qty > 1) it.qty = clamp(it.qty + r.qty, 1, 99); }
      else it.qty = clamp(it.qty + r.qty, 1, 99);
      if (r.pin || pinAll) it.pin = true; if (r.est && !it.est) it.est = r.est;
      added.push({item:it, dup:true}); continue;
    }
    if (r.sec && !secById(r.sec)) ensureSec(r.sec);
    const res = addItem({name:r.name, qty:r.qty, sec:r.sec, pin:r.pin || pinAll, est:r.est, amt:r.amt});
    if (res) added.push(res);
  }
  save();
  return {added, undo:batchUndo(before)};
}
function showPasted(added, undo) {
  if (!added.length) return;
  const from = center(adIn());
  justAdded = added[added.length - 1].item.id;
  renderAll(); sfx('paper');
  added.forEach((r, i) => {
    const el = $(`#view-list .it[data-id="${r.item.id}"]`);
    if (el && i < 12) slip(from, center(el), r.item.name, {delay:i * 70, dur:520, color:secById(r.item.sec)?.color});
  });
  const fresh = added.filter(r => !r.dup).length, more = added.length - fresh;
  const unk = added.filter(r => !r.dup && r.item.sec === 'unknown').length;
  const msg = (fresh && more ? `Added ${fresh} thing${fresh === 1 ? '' : 's'}, ${more} more of what you had` : fresh ? `Added ${fresh} thing${fresh === 1 ? '' : 's'}` : `Added more of ${more} thing${more === 1 ? '' : 's'}`) +
    (unk ? `. ${unk} in Unknown to sort later` : '');
  toast(msg, 6000, {label:'Undo', fn:undo});
}
let pasteRows = [];
function previewPaste(text, {voice = false} = {}) {
  const rows = voice ? parsePasteList(spokenToLines(text), {sec:adSec, unknown:true}) : parsePasteList(text, {sec:adSec});
  if (!rows.length) { toast(voice ? "Didn't catch anything to add. Try again?" : "Couldn't find anything to add in that"); return false; }
  const pinAll = adPinned;
  pasteRows = rows.map(r => { const st = pasteStatus(r); return {...r, st, on:st.kind === 'new'}; });
  const leftOut = rows.cut;
  const rowHTML = (r, i) => {
    const s = secById(r.sec) || OPTIONAL[r.sec];
    const why = r.st.kind === 'open' ? `Already on your list${r.st.item.qty > 1 ? ` (×${r.st.item.qty})` : ''}${r.st.item.note ? ` (${esc(r.st.item.note)})` : ''}. Tick to add ${r.amt ? esc(r.amt) : r.qty} more.`
      : r.st.kind === 'basket' ? 'Already in your basket. Tick to get it again.'
      : `${r.amt ? esc(r.amt) + ' · ' : ''}${s ? s.emoji + ' ' + esc(s.name) : ''}${r.sec === 'unknown' ? ', sort it later' : ''}${r.times > 1 ? ` · ${voice ? 'said' : 'listed'} ${r.times} times` : ''}`;
    return `<label class="pv-row${r.on ? ' on' : ''}${r.st.kind !== 'new' ? ' dup' : ''}"><input type="checkbox" data-pv="${i}"${r.on ? ' checked' : ''}>
      <span class="pv-t"><b>${esc(r.name)}${r.qty > 1 ? ` <i>×${r.qty}</i>` : ''}${r.pin || pinAll ? ' 📌' : ''}${r.est ? ` <i>${fmt(r.est)}</i>` : ''}</b><small>${why}</small></span></label>`;
  };
  const sh = openSheet(`<h2>${voice ? 'Here\'s what I heard' : 'Add from what you pasted'}</h2>
    <p class="small muted">${voice ? 'One line per thing. Untick anything that came out wrong.' : 'One line per thing. Untick anything you don\'t want.'}${adSec ? ` Everything goes in ${esc(secById(adSec)?.name || '')}.` : ''}</p>
    <div class="pv-tools"><button type="button" class="chip" data-pv-all="1">Tick all</button><button type="button" class="chip" data-pv-all="0">Untick all</button></div>
    <div class="pv-list">${pasteRows.map(rowHTML).join('')}</div>
    ${rows.cut ? `<p class="small pv-cut">Only the first ${PASTE_MAX} different things fit in one go. Left out (${rows.cut}): ${esc(rows.cutNames.slice(0, 8).join(', '))}${rows.cut > 8 ? `, and ${rows.cut - 8} more` : ''}. ${voice ? 'Say' : 'Paste'} those again after adding these.</p>` : ''}
    <div class="row gap"><button type="button" class="btn ghost" data-a="close">Cancel</button><button type="button" class="btn" id="pvGo"></button></div>`);
  const count = () => {
    const n = pasteRows.filter(r => r.on).length, b = $('#pvGo', sh);
    b.textContent = n ? `Add ${n} thing${n === 1 ? '' : 's'}` : 'Nothing ticked'; b.disabled = !n;
  };
  count();
  sh.onchange = e => {
    const c = e.target.closest('[data-pv]'); if (!c) return;
    pasteRows[+c.dataset.pv].on = c.checked; c.closest('.pv-row').classList.toggle('on', c.checked); sfx('tap'); count();
  };
  sh.onclick = e => {
    const all = e.target.closest('[data-pv-all]');
    if (all) { const on = all.dataset.pvAll === '1'; $$('[data-pv]', sh).forEach(c => { c.checked = on; pasteRows[+c.dataset.pv].on = on; c.closest('.pv-row').classList.toggle('on', on); }); count(); return; }
    if (e.target.closest('#pvGo')) {
      const pick = pasteRows.filter(r => r.on); if (!pick.length) return;
      const {added, undo} = addPasted(pick, {pinAll});
      adIn().value = ''; adSec = null; adPinned = false; pasteRows = [];
      closeSheet().then(() => { showPasted(added, undo); if (leftOut) setTimeout(() => toast(`${leftOut} more weren't added. ${voice ? 'Say' : 'Paste'} them again.`, 4000), 6200); });
    }
  };
  return true;
}
/* for phones where pasting into the bar doesn't come through: a big box that keeps lines */
function pasteBox() {
  const sh = openSheet(`<h2>Paste a list</h2>
    <p class="small muted">One thing per line, or commas. You'll see it before anything is added.</p>
    <textarea id="pbIn" rows="8" spellcheck="false" autocapitalize="sentences" aria-label="List to add" placeholder="Milk&#10;2 bananas&#10;Paper towels"></textarea>
    <div class="row gap"><button type="button" class="btn ghost" data-a="close">Cancel</button><button type="button" class="btn" id="pbGo">Preview</button></div>`);
  sh.onclick = e => {
    if (!e.target.closest('#pbGo')) return;
    const v = $('#pbIn', sh).value; if (!v.trim()) { $('#pbIn', sh).focus(); return; }
    closeSheet().then(() => looksLikeSupplies(v) ? previewSupplies(v) : previewPaste(v));
  };
  setTimeout(() => $('#pbIn', sh)?.focus(), 250);
}
/* ---------------- talking a list ----------------
   Say a bunch of things at once. Basket splits them up, keeps amounts like "2 lb",
   sorts what it knows with its own word list (no internet needed for sorting)
   and puts anything it doesn't know in Unknown to sort later. */
const KEEP_AND = ['mac and cheese', 'macaroni and cheese', 'salt and pepper', 'peanut butter and jelly', 'half and half', 'chips and salsa', 'chips and dip',
  'rice and beans', 'beans and rice', 'pb and j', 'fish and chips', 'cookies and cream', 'sweet and sour', 'cheese and crackers', 'pork and beans', 'spaghetti and meatballs', 'shampoo and conditioner'];
const NUMS = {one:1, two:2, three:3, four:4, five:5, six:6, seven:7, eight:8, nine:9, ten:10, eleven:11, twelve:12, thirteen:13, fourteen:14, fifteen:15,
  sixteen:16, seventeen:17, eighteen:18, nineteen:19, twenty:20, 'a couple of':2, 'a couple':2, 'couple of':2, 'a pair of':2};
const NUM_RE = new RegExp(`^(${Object.keys(NUMS).sort((a, b) => b.length - a.length).join('|')})\\b\\s*`, 'i');
const FILLER = /^(?:(?:okay|ok|um+|uh+|hmm+|so|oh|alright|all right|yeah|well|let'?s see|let me see|and|also|plus|then|maybe|like)\b[\s,]*)+/i;
const LEAD = /^(?:(?:i|we)\s+(?:also\s+|still\s+)?(?:need|want|gotta get|got to get|have to get|should get|are out of|ran out of|are low on)|(?:we're|were|we are|i'm|im|i am)\s+(?:out of|low on|almost out of|running low on)|out of|low on|running low on|(?:we\s+|i\s+)?need(?:\s+to\s+(?:get|buy|grab|pick up))?|get|grab|buy|pick up|add|put|there'?s no)\b\s*/i;
const TAIL = /\s*\b(?:please|too|as well|again|on the list|to the list|for the house|for the week|if they have it|or something)\s*$/i;
const ARTICLE = new RegExp(`^(?:some|any|more|another|the|a|an)\\s+(?!(?:${Object.keys(UNITS).join('|')}|dozen|couple|pair)\\b)`, 'i');
function spokenToLines(text) {
  let t = String(text || '').replace(/\r\n?/g, '\n');
  /* foods with "and" in their name stay together */
  for (const p of KEEP_AND) t = t.replace(new RegExp('\\b' + p.split(' and ').join('\\s+(?:and|&|n)\\s+') + '\\b', 'gi'), m => m.replace(/\s+(?:and|&|n)\s+/gi, '\u0001'));
  t = t.replace(/(\d)\.(\d)/g, '$1\u0002$2');
  const parts = t.split(/\s*(?:[\n,;?.]+|\s&\s|\b(?:and\s+then|and\s+also|oh\s+and|and|also|plus|then|next)\b)\s*/i);
  const out = [];
  for (let p of parts) {
    p = (p || '').replace(/\u0001/g, ' and ').replace(/\u0002/g, '.').trim();
    if (!p) continue;
    let pin = false;
    for (let n = 0; n < 4; n++) {
      const was = p;
      if (/^don'?t forget(?:\s+(?:about|the))?\b/i.test(p)) { pin = true; p = p.replace(/^don'?t forget(?:\s+(?:about|the))?\b\s*/i, ''); }
      p = p.replace(FILLER, '').replace(LEAD, '').replace(TAIL, '').replace(ARTICLE, '').trim();
      if (p === was) break;
    }
    /* "two pounds of ground beef" -> "2 pounds of ground beef"; "half a gallon of milk" -> "1/2 gal milk" */
    p = p.replace(NUM_RE, m => NUMS[m.trim().toLowerCase()] + ' ');
    p = p.replace(/^half\s+(?:a\s+|of\s+a\s+)?(gallon|pound|dozen|lb|gal)\b(?:\s+of)?/i, (m, u) => `1/2 ${u}`);
    p = p.replace(/^(?:a\s+)?gallon\s+of\s+/i, '1 gal ').replace(/^(?:a\s+)?pound\s+of\s+/i, '1 lb ');
    p = p.replace(/^(\d{1,2})\s+(?:packs?|bags?|boxes|cans?|bottles?|jars?)\s+of\s+/i, '$1 ');
    p = p.replace(/[.\s]+$/, '').trim();
    if (!p || /^(?:that'?s it|that'?s all|done|nothing|stop)$/i.test(p)) continue;
    out.push(pin ? p + '!' : p);
  }
  return out.join('\n');
}
const SpeechRec = () => window.SpeechRecognition || window.webkitSpeechRecognition || null;
function talkSheet() {
  const SR = SpeechRec();
  let rec = null, listening = false, stopped = false, restarts = 0;
  const sh = openSheet(`<h2>🎙️ Talk a list</h2>
    <p class="small muted">Say everything you need, like "milk, two pounds of ground beef, paper towels and a clay bar". Pause or say "and" between things. Anything Basket doesn't know goes in ❔ Unknown, to sort later.</p>
    ${SR ? `<button type="button" class="btn talk-mic" id="tkMic"><span class="tk-dot"></span><b>Start talking</b></button>` : ''}
    <p class="small tk-help" id="tkHelp">${SR ? 'Or tap the box and use the 🎤 on your keyboard.' : 'Tap the box, then tap the 🎤 on your keyboard and talk. Tap Sort it when you\'re done.'}</p>
    <textarea id="tkIn" rows="6" spellcheck="false" autocapitalize="sentences" aria-label="What you said" placeholder="Milk, eggs, 2 pounds of ground beef, clay bar…"></textarea>
    <p class="small muted tk-live" id="tkLive" aria-live="polite"></p>
    <div class="row gap"><button type="button" class="btn ghost" data-a="close">Cancel</button><button type="button" class="btn" id="tkGo">Sort it</button></div>`, {onClose:() => stop()});
  const ta = $('#tkIn', sh), live = $('#tkLive', sh), mic = $('#tkMic', sh), help = $('#tkHelp', sh);
  const show = () => { if (!mic) return; mic.classList.toggle('on', listening); $('b', mic).textContent = listening ? 'Listening… tap to stop' : 'Start talking'; };
  const append = said => { said = String(said || '').trim(); if (!said) return; ta.value = ta.value.replace(/\s+$/, '') + (ta.value.trim() ? '\n' : '') + said; };
  const noMic = msg => { stopped = true; listening = false; if (mic) mic.hidden = true; help.textContent = msg; ta.focus(); };
  function stop() {
    stopped = true;
    if (rec && listening) { try { rec.stop(); } catch (e) {} }
    listening = false; show();
  }
  function start() {
    if (!SR) return;
    try {
      rec = new SR();
      rec.lang = navigator.language || 'en-US'; rec.continuous = true; rec.interimResults = true;
      rec.onresult = e => {
        let interim = '';
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const r = e.results[i];
          if (r.isFinal) append(r[0].transcript); else interim += r[0].transcript;
        }
        live.textContent = interim;
      };
      rec.onerror = e => {
        if (['not-allowed', 'service-not-allowed', 'audio-capture'].includes(e.error)) noMic('The mic isn\'t available here. Tap the box and use the 🎤 on your keyboard instead.');
      };
      rec.onend = () => {
        /* a phone stops listening after a quiet moment; keep going until you tap stop */
        if (!stopped && sheetOpen && restarts < 30) { restarts++; try { rec.start(); return; } catch (e) {} }
        listening = false; live.textContent = ''; show();
      };
      stopped = false; rec.start(); listening = true; show(); sfx('pop');
    } catch (e) { noMic('The mic isn\'t available here. Tap the box and use the 🎤 on your keyboard instead.'); }
  }
  if (mic) mic.onclick = () => { if (listening) { stop(); sfx('tap'); } else start(); };
  $('#tkGo', sh).onclick = () => {
    const extra = live.textContent;
    stop(); if (extra) append(extra);
    const v = ta.value; if (!v.trim()) { ta.focus(); toast('Say or type a few things first'); return; }
    closeSheet().then(() => previewPaste(v, {voice:true}));
  };
  if (!SR) setTimeout(() => ta.focus(), 250);
}
function onAdPaste(e) {
  const text = e.clipboardData?.getData('text/plain') || e.clipboardData?.getData('text') || '';
  if (!text) return;
  if (looksLikeSupplies(text)) { e.preventDefault(); previewSupplies(text); return; }
  /* one thing pasted: let the box take it as usual */
  /* decided before repeats merge: two lines of "Milk" are still a list and get the preview */
  const found = parsePasteList(text);
  if (found.parts < 2 && !found.cut) return;
  e.preventDefault();
  const inp = adIn(), typed = inp.value.trim();
  previewPaste(typed ? typed + '\n' + text : text);
}
function placeAdder() {
  /* keep the add bar sitting right on top of the keyboard */
  const vv = window.visualViewport, a = $('#adder');
  if (!vv || !document.body.classList.contains('typing')) { a.style.transform = ''; return; }
  const kb = Math.max(0, innerHeight - vv.height - vv.offsetTop);
  a.style.transform = `translateY(${-kb}px)`;
}
(() => {
  const inp = adIn();
  inp.addEventListener('focus', () => { document.body.classList.add('typing'); renderAdPanel(); placeAdder(); setTimeout(placeAdder, 300); });
  inp.addEventListener('blur', () => setTimeout(() => { if (document.activeElement !== inp) { document.body.classList.remove('typing'); placeAdder(); } }, 150));
  inp.addEventListener('input', () => { if (!inp.value.trim()) adSec = null; renderAdPanel(); });
  inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); commitAdd(); } });
  inp.addEventListener('paste', onAdPaste);
  window.visualViewport?.addEventListener('resize', placeAdder);
  window.visualViewport?.addEventListener('scroll', placeAdder);
  /* buttons in the panel shouldn't steal focus from the text box (keeps the keyboard up) */
  $('#adder').addEventListener('pointerdown', e => { if (e.target.closest('button')) e.preventDefault(); });
  $('#adder').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'adGo') { commitAdd(); return; }
    if (b.id === 'adPasteList') { pasteBox(); return; }
    if (b.id === 'adTalk') { talkSheet(); return; }
    if (b.id === 'adPin') { adPinned = !adPinned; sfx('tap'); renderAdPanel(); if (!calm()) cls(b, 'spin', 500); inp.focus(); return; }
    if (b.dataset.again != null) { inp.value = b.dataset.again; adSec = null; commitAdd(); return; }
    if (b.dataset.sec) { adSec = b.dataset.sec; sfx('tap'); renderAdPanel(); inp.focus(); }
  });
})();

/* ---------------- tabs ---------------- */
let view = 'list';
function setView(v) {
  if (v === view) { window.scrollTo({top:0, behavior:'smooth'}); return; }
  view = v; sfx('tap');
  $$('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.view === v));
  $$('.view').forEach(s => s.classList.toggle('active', s.id === 'view-' + v));
  document.body.dataset.view = v;
  renderAll(true);
  window.scrollTo(0, 0);
}
$('#tabs').addEventListener('click', e => { const b = e.target.closest('button'); if (b) setView(b.dataset.view); });

/* ---------------- sheets ---------------- */
let sheetOpen = false, sheetClose = null;
function openSheet(html, {onClose} = {}) {
  const w = $('#sheetWrap'), sh = $('#sheet');
  if (document.activeElement === adIn()) adIn().blur();
  sh.innerHTML = `<div class="grab"></div><button class="x" data-a="close" aria-label="Close">✕</button>` + html;
  sh.scrollTop = 0; w.classList.add('on'); w.setAttribute('aria-hidden', 'false'); sheetOpen = true; sheetClose = onClose || null;
  sfx('pop');
  return sh;
}
function closeSheet() {
  if (!sheetOpen) return Promise.resolve();
  const w = $('#sheetWrap'); w.classList.remove('on'); w.setAttribute('aria-hidden', 'true'); sheetOpen = false;
  if (document.activeElement && $('#sheet').contains(document.activeElement)) document.activeElement.blur();
  const f = sheetClose; sheetClose = null; if (f) f();
  maybeReload();
  return wait(calm() ? 60 : 260);
}
$('#sheetBg').addEventListener('click', () => closeSheet());
$('#sheet').addEventListener('click', e => { if (e.target.closest('[data-a="close"]')) closeSheet(); });
let tStart = null;
$('#sheet').addEventListener('touchstart', e => { const sh = $('#sheet'); tStart = sh.scrollTop <= 0 && !e.target.closest('input,textarea,.chips,.steps') ? e.touches[0].clientY : null; }, {passive:true});
$('#sheet').addEventListener('touchend', e => { if (tStart != null && e.changedTouches[0].clientY - tStart > 110) closeSheet(); tStart = null; }, {passive:true});

const secChips = (cur, attr = 'data-sec') => `<div class="chips wrap">${S.secs.map(s => `<button type="button" class="chip${s.id === cur ? ' on' : ''}" ${attr}="${s.id}" style="--c:${s.color}">${s.emoji} ${esc(s.name)}</button>`).join('')}</div>`;
const DUE_OPTS = [['', 'Anytime'], [0, 'Today'], [2, 'In 2 days'], [7, 'This week'], [14, '2 weeks']];
function dueChips(cur) {
  const t = today();
  const on = d => d === '' ? !cur : cur === addDays(t, d);
  const custom = cur && !DUE_OPTS.some(([d]) => d !== '' && cur === addDays(t, d));
  return `<div class="chips wrap due">${DUE_OPTS.map(([d, l]) => `<button type="button" class="chip${on(d) ? ' on' : ''}" data-due="${d}">${l}</button>`).join('')}${custom ? `<button type="button" class="chip on" data-due="keep">${monDay(cur)}</button>` : ''}</div>`;
}

function editItem(id) {
  const it = itemById(id); if (!it) return;
  const d = {...it};
  const sh = openSheet(`<h2>Edit</h2>
    <label class="field"><span>What</span><input id="eName" type="text" value="${esc(it.name)}" maxlength="80" autocomplete="off"></label>
    <div class="steps"><span class="sl">How many</span><button type="button" data-q="-1" aria-label="Fewer">−</button><b id="eQty">${it.qty}</b><button type="button" data-q="1" aria-label="More">＋</button></div>
    <h3>Goes in</h3>${secChips(it.sec)}
    <h3>Need it by</h3><div id="eDue">${dueChips(it.due)}</div>
    <button type="button" class="toggle${it.pin ? ' on' : ''}" id="ePin"><span>📌</span><b>Don't forget</b><i></i></button>
    <div class="two">
      <label class="field"><span>Note</span><input id="eNote" type="text" value="${esc(it.note)}" maxlength="120" placeholder="Brand, size, store…" autocomplete="off"></label>
      <label class="field sm"><span>About $</span><input id="eEst" type="text" inputmode="decimal" value="${it.est ? (it.est / 100).toFixed(2).replace(/\.00$/, '') : ''}" placeholder="0" autocomplete="off"></label>
    </div>
    <button type="button" class="btn" data-a="save">Save</button>
    <div class="row gap"><button type="button" class="btn ghost" data-a="got">✓ Got it</button><button type="button" class="btn ghost red" data-a="del">Remove</button></div>`);
  sh.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.q) { d.qty = clamp(d.qty + +b.dataset.q, 1, 99); $('#eQty', sh).textContent = d.qty; sfx('tap'); if (!calm()) cls($('#eQty', sh), 'pop', 200); return; }
    if (b.dataset.sec) { d.sec = b.dataset.sec; $$('[data-sec]', sh).forEach(x => x.classList.toggle('on', x === b)); sfx('tap'); return; }
    if (b.dataset.due != null) { if (b.dataset.due !== 'keep') d.due = b.dataset.due === '' ? '' : addDays(today(), +b.dataset.due); $('#eDue', sh).innerHTML = dueChips(d.due); sfx('tap'); return; }
    if (b.id === 'ePin') { d.pin = !d.pin; b.classList.toggle('on', d.pin); sfx('tap'); return; }
    const a = b.dataset.a;
    if (a === 'save') {
      const name = $('#eName', sh).value.trim(); if (!name) { cls($('#eName', sh), 'shake', 500); sfx('error'); return; }
      if (d.sec !== it.sec) learnSec(name, d.sec);
      Object.assign(it, {name:cap1(name).slice(0, 80), qty:d.qty, sec:d.sec, due:d.due, pin:d.pin, note:$('#eNote', sh).value.trim().slice(0, 120), est:parseMoney($('#eEst', sh).value)});
      tidyUnknown(); save(); closeSheet(); renderAll(); sfx('paper'); return;
    }
    if (a === 'got') { closeSheet().then(() => { const el = $(`.view.active .it[data-id="${id}"]`); if (view === 'list') checkOff(id, el); else { setDone(id, true); sfx('thunk'); renderAll(); } }); return; }
    if (a === 'del') { const gone = removeItem(id); closeSheet(); renderAll(); sfx('flap'); toast(`Removed ${gone.name}`, 2600, {label:'Undo', fn:() => { S.items.push(gone); save(); renderAll(); }}); }
  };
}

function basketSheet() {
  const list = doneItems().sort((a, b) => b.doneAt - a.doneAt);
  if (!list.length) { openSheet(`<h2>🧺 The basket</h2><p class="muted">Nothing in here yet. Tap things on your list as you get them and they drop in here.</p>`); return; }
  const sh = openSheet(`<h2>🧺 In the basket</h2><p class="muted">Tap one to put it back on the list.</p>
    <div class="bk-list">${list.map((it, i) => itemHTML(it, i, {showSec:true})).join('')}</div>
    <button type="button" class="btn" data-a="away">Put it all away</button>
    <p class="small muted center">Putting things away clears them and helps Basket suggest them next time.</p>`);
  sh.onclick = e => {
    const r = e.target.closest('.it');
    if (r) { setDone(r.dataset.id, false); sfx('pop'); r.classList.add('leaving'); setTimeout(() => { renderAll(); if (!doneItems().length) closeSheet(); else basketSheet(); }, calm() ? 0 : 220); return; }
    if (e.target.closest('[data-a="away"]')) doPutAway();
  };
}
/* Unknown: tap where each one goes. Basket learns it, so it knows next time. */
function sortSheet() {
  const list = sortItems(openItems().filter(i => i.sec === 'unknown'));
  if (!list.length) { tidyUnknown(); save(); closeSheet(); renderAll(); return; }
  const targets = S.secs.filter(s => s.id !== 'unknown');
  const sh = openSheet(`<h2>❔ Sort these</h2><p class="small muted">Tap where each one goes. Basket remembers for next time.</p>
    <div class="sort-list">${list.map(it => `<div class="sort-row" data-id="${it.id}"><b>${esc(it.name)}${it.qty > 1 ? ` <i>×${it.qty}</i>` : ''}${it.note ? ` <small>${esc(it.note)}</small>` : ''}</b>
      <div class="chips wrap">${targets.map(s => `<button type="button" class="chip" data-to="${s.id}" style="--c:${s.color}">${s.emoji} ${esc(s.name)}</button>`).join('')}</div></div>`).join('')}</div>
    <button type="button" class="btn ghost" data-a="close">Leave the rest for later</button>`);
  sh.onclick = e => {
    const b = e.target.closest('[data-to]'); if (!b) return;
    const row = b.closest('.sort-row'), it = itemById(row.dataset.id); if (!it || !secById(b.dataset.to)) return;
    it.sec = b.dataset.to; learnSec(it.name, it.sec); if (!it.due) it.due = dueFor(it.sec);
    sfx('paper');
    if (!openItems().some(i => i.sec === 'unknown')) { tidyUnknown(); save(); closeSheet(); renderAll(); toast('All sorted ✨'); return; }
    save(); row.remove(); renderAll();
  };
}
/* ---------------- moving ----------------
   Things to buy for the move sit in their own Moving section (off the weekly trip),
   and things to pack are a checklist by room. Both live only on this phone. */
const MOVE_BUY = ['Moving boxes', 'Packing tape', 'Bubble wrap', 'Markers', 'Trash bags', 'Box cutter', 'Shower curtain', 'Toilet paper', 'Cleaning supplies', 'Light bulbs'];
const MOVE_PACK = {kitchen:['Dishes', 'Pots and pans', 'Pantry food'], bedroom:['Clothes', 'Bedding'], kids:["Kids' clothes", 'Toys', 'Books'], bath:['Towels', 'Toiletries'],
  living:['TV and cables', 'Decorations'], garage:['Tools'], detailing:['Pressure washer', 'Polisher and pads', 'Chemicals, sealed and upright'], papers:['IDs and important papers']};
const roomOf = id => ROOMS.find(r => r[0] === id) || ROOMS[ROOMS.length - 1];
function daysTo(d) { return d ? Math.round((Date.parse(d + 'T12:00:00') - Date.parse(today() + 'T12:00:00')) / 864e5) : null; }
function moveLine() {
  const m = S.move; if (!m) return '';
  const n = daysTo(m.date), packed = m.pack.filter(x => x.done).length;
  const bits = [];
  if (n != null) bits.push(n > 1 ? `${n} days to go` : n === 1 ? 'tomorrow' : n === 0 ? 'today' : 'moved');
  bits.push(`${packed} of ${m.pack.length} packed`);
  return bits.join(' · ');
}
function moveCardHTML() {
  if (!S.move?.on) return '';
  const buy = openItems().filter(i => i.sec === 'moving').length;
  return `<button type="button" class="move-card" data-a="move"><span class="mc-i">🚚</span><span class="mc-t"><b>Moving</b><small>${esc(moveLine())}${buy ? ` · ${buy} to buy` : ''}</small></span><span class="mc-go">›</span></button>`;
}
function startMove() {
  if (!S.move) S.move = cleanMove({on:true, pack:[]}); else S.move.on = true;
  ensureSec('moving'); save();
}
function addPack(name, room) {
  name = cap1(String(name || '').trim()).slice(0, 80); if (!name || !S.move) return null;
  const k = keyOf(name), have = S.move.pack.find(x => keyOf(x.name) === k && x.room === room);
  if (have) { have.done = false; return have; }
  if (S.move.pack.length >= 300) { toast('The packing list is full (300 things)'); return null; }
  const x = {id:uid(), name, room, done:false, at:Date.now()}; S.move.pack.push(x); return x;
}
let moveRoom = 'kitchen';
function moveSheet() {
  if (!S.move?.on) {
    const sh = openSheet(`<h2>🚚 Plan a move</h2><p class="muted">Keep what to buy for the move and what to pack in one place, separate from your weekly groceries. Everything stays on this phone.</p>
      <button type="button" class="btn" data-a="start">Start a moving plan</button>`);
    sh.onclick = e => { if (e.target.closest('[data-a="start"]')) { startMove(); sfx('sparkle'); renderAll(); moveSheet(); } };
    return;
  }
  const m = S.move, buy = sortItems(S.items.filter(i => i.sec === 'moving'));
  const packed = m.pack.filter(x => x.done).length, pct = m.pack.length ? Math.round(packed / m.pack.length * 100) : 0;
  const n = daysTo(m.date);
  const onTrip = !S.settings.shopSkip.includes('moving');
  const sugg = MOVE_BUY.filter(x => !S.items.some(i => keyOf(i.name) === keyOf(x)));
  const rooms = ROOMS.filter(r => m.pack.some(x => x.room === r[0]));
  const sh = openSheet(`<h2>🚚 Moving</h2>
    <label class="field"><span>Move-out day</span><input type="date" id="mvDate" value="${m.date}" min="${addDays(today(), -60)}"></label>
    <p class="small mv-count">${n == null ? 'Pick a day to see the countdown.' : n > 1 ? `<b>${n} days</b> to go.` : n === 1 ? '<b>Tomorrow.</b>' : n === 0 ? '<b>Today.</b> You\'ve got this.' : 'Moved. Nice work.'}</p>
    <h3>To buy for the move <small>${buy.filter(i => !i.done).length} left</small></h3>
    <div class="mv-list">${buy.length ? buy.map(i => `<button type="button" class="mv-row${i.done ? ' done' : ''}" data-buy="${i.id}"><span class="mv-ck">${i.done ? '✓' : ''}</span><span>${esc(i.name)}${i.qty > 1 ? ` <i>×${i.qty}</i>` : ''}</span></button>`).join('') : '<p class="small muted">Nothing yet.</p>'}</div>
    ${sugg.length ? `<div class="chips wrap mv-sugg">${sugg.map(x => `<button type="button" class="chip" data-sugg="${esc(x)}">＋ ${esc(x)}</button>`).join('')}</div>` : ''}
    <div class="ing-add"><input id="mvBuyIn" type="text" placeholder="Something to buy" maxlength="80" autocomplete="off" enterkeyhint="enter"><button type="button" data-a="buy">＋</button></div>
    <button type="button" class="toggle${onTrip ? ' on' : ''}" id="mvTrip"><span>🛍️</span><b>Show these on the shopping trip</b><i></i></button>
    <h3>To pack <small>${packed} of ${m.pack.length}</small></h3>
    <div class="bar"><i style="width:${pct}%"></i></div>
    ${rooms.map(r => `<div class="mv-room"><div class="mv-rh">${r[2]} ${esc(r[1])}</div>${m.pack.filter(x => x.room === r[0]).map(x => `<div class="mv-row${x.done ? ' done' : ''}"><button type="button" class="mv-ck" data-pk="${x.id}" aria-label="Packed">${x.done ? '✓' : ''}</button><span>${esc(x.name)}</span><button type="button" class="mv-x" data-rmpk="${x.id}" aria-label="Remove">✕</button></div>`).join('')}</div>`).join('')}
    ${!m.pack.length ? '<button type="button" class="btn ghost" data-a="starter">Fill in a starter packing list</button>' : ''}
    <div class="chips wrap mv-rooms">${ROOMS.map(r => `<button type="button" class="chip${r[0] === moveRoom ? ' on' : ''}" data-room="${r[0]}">${r[2]} ${esc(r[1])}</button>`).join('')}</div>
    <div class="ing-add"><input id="mvPackIn" type="text" placeholder="Something to pack" maxlength="80" autocomplete="off" enterkeyhint="enter"><button type="button" data-a="pack">＋</button></div>
    <button type="button" class="btn ghost red" data-a="stop">Put the moving plan away</button>`);
  const redraw = () => { save(); renderAll(); const top = sh.scrollTop; moveSheet(); $('#sheet').scrollTop = top; };
  $('#mvDate', sh).addEventListener('change', e => { m.date = /^\d{4}-\d\d-\d\d$/.test(e.target.value) ? e.target.value : ''; redraw(); });
  const addBuy = () => {
    const parts = $('#mvBuyIn', sh).value.split(/\s*[,\n]\s*/).filter(Boolean); if (!parts.length) return;
    for (const p of joinAmounts(parts.map(parseEntry))) { learnSec(p.name, 'moving'); addItem({name:p.name, qty:p.qty, sec:'moving', est:p.est, amt:p.amt, pin:p.pin}); }
    sfx('paper'); redraw(); $('#mvBuyIn').focus();
  };
  const addPk = () => { const parts = $('#mvPackIn', sh).value.split(/\s*[,\n]\s*/).filter(Boolean); parts.forEach(p => addPack(p, moveRoom)); if (parts.length) { sfx('paper'); redraw(); $('#mvPackIn').focus(); } };
  $('#mvBuyIn', sh).addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); addBuy(); } });
  $('#mvPackIn', sh).addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); addPk(); } });
  sh.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.buy) { const it = itemById(b.dataset.buy); if (it) { setDone(it.id, !it.done); sfx(it.done ? 'thunk' : 'pop'); redraw(); } return; }
    if (b.dataset.sugg) { addItem({name:b.dataset.sugg, sec:'moving'}); sfx('paper'); redraw(); return; }
    if (b.dataset.pk) { const x = m.pack.find(y => y.id === b.dataset.pk); if (x) { x.done = !x.done; sfx(x.done ? 'clink' : 'pop'); if (x.done && m.pack.every(y => y.done)) setTimeout(() => { confetti(); sfx('done'); }, 200); redraw(); } return; }
    if (b.dataset.rmpk) { m.pack = m.pack.filter(y => y.id !== b.dataset.rmpk); sfx('flap'); redraw(); return; }
    if (b.dataset.room) { moveRoom = b.dataset.room; $$('[data-room]', sh).forEach(x => x.classList.toggle('on', x === b)); sfx('tap'); $('#mvPackIn', sh).focus(); return; }
    if (b.id === 'mvTrip') { const sk = S.settings.shopSkip, i = sk.indexOf('moving'); if (i >= 0) sk.splice(i, 1); else sk.push('moving'); sfx('tap'); redraw(); return; }
    const a = b.dataset.a;
    if (a === 'buy') { addBuy(); return; }
    if (a === 'pack') { addPk(); return; }
    if (a === 'starter') { for (const [room, list] of Object.entries(MOVE_PACK)) list.forEach(x => addPack(x, room)); sfx('sparkle'); redraw(); return; }
    if (a === 'stop') {
      if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Tap again to put it away (your lists are kept)'; sfx('error'); return; }
      m.on = false; save(); closeSheet(); renderAll(); toast('Moving plan put away. Start it again from More.', 2600);
    }
  };
}
async function doPutAway() {
  const n = putAway().length; if (!n) return;
  await closeSheet();
  renderAll();
  const c = center($('#basketBtn'));
  popText({x:clamp(c.x - 60, 80, innerWidth - 80), y:c.y + 50}, 'All put away!', 'stamp');
  reward(c, true); if (n >= 5) confetti(70);
  toast(`Put away ${n} thing${n === 1 ? '' : 's'}`);
}
$('#basketBtn').addEventListener('click', () => { sfx('tap'); basketSheet(); });

/* list view taps */
bindItems($('#view-list'), (id, el) => checkOff(id, el));
$('#view-list').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const pad = b.closest('.pad');
  if (b.dataset.a === 'fold' && pad) { const s = pad.dataset.sec; collapsed.has(s) ? collapsed.delete(s) : collapsed.add(s); pad.classList.toggle('shut'); sfx('flap'); return; }
  if (b.dataset.a === 'addto' && pad) { quickAddTo(pad.dataset.sec); return; }
  if (b.dataset.a === 'sort') { sortSheet(); return; }
  if (b.dataset.a === 'move') { moveSheet(); return; }
  if (b.dataset.sec) quickAddTo(b.dataset.sec);
});

/* ---------------- shop view: a shopping trip ---------------- */
function renderShop() {
  const skip = new Set(S.settings.shopSkip);
  const withItems = S.secs.filter(s => S.items.some(i => i.sec === s.id));
  const inTrip = S.items.filter(i => !skip.has(i.sec));
  const got = inTrip.filter(i => i.done).length, all = inTrip.length;
  const pct = all ? Math.round(got / all * 100) : 0;
  if (!S.items.length) { $('#shopBody').innerHTML = `<div class="empty-state"><div class="es-art">🛍️</div><h2>Nothing to shop for</h2><p>Add things on the List tab, then come here at the store. Tap each thing as it goes in your cart.</p></div>`; return; }
  const groups = S.secs.filter(s => !skip.has(s.id)).map(s => {
    const list = S.items.filter(i => i.sec === s.id); if (!list.length) return '';
    const open = sortItems(list.filter(i => !i.done)), done = list.filter(i => i.done).sort((a, b) => a.doneAt - b.doneAt);
    return `<div class="aisle${open.length ? '' : ' clear'}" style="--c:${s.color}"><div class="ai-h"><span>${s.emoji} ${esc(s.name)}</span><small>${open.length ? `${open.length} left` : 'all set ✓'}</small></div>
      <div class="items">${open.concat(done).map((it, i) => itemHTML(it, i)).join('')}</div></div>`;
  }).join('');
  $('#shopBody').innerHTML = `<div class="trip">
      <div class="tr-top"><b>${got === all && all ? 'Everything is in the cart!' : 'Shopping trip'}</b><span>${got} of ${all}</span></div>
      <div class="bar"><i style="width:${pct}%"></i></div>
      ${withItems.length > 1 ? `<div class="ad-l">Stops on this trip</div><div class="chips stops">${withItems.map(s => `<button type="button" class="chip${skip.has(s.id) ? '' : ' on'}" data-stop="${s.id}" style="--c:${s.color}">${s.emoji} ${esc(s.name)}</button>`).join('')}</div>` : ''}
      ${openItems().length ? '<button type="button" class="fc-launch" data-a="estimate"><span>✉️ Budget estimate</span><small>Envelopes ›</small></button>' : ''}
      ${got ? `<button type="button" class="fc-launch" data-a="receipt"><span>🧾 Record the receipt</span><small>Envelopes ›</small></button>` : ''}
    </div>
    ${groups || `<p class="muted center">Turn on a stop above to see its list.</p>`}
    <div class="shop-foot">
      ${doneItems().length ? `<button type="button" class="btn" data-a="away">Put it all away (${doneItems().length})</button>` : ''}
      <button type="button" class="btn ghost" data-a="share">Send the list as text</button>
    </div>`;
}
bindItems($('#view-shop'), (id, el) => {
  const it = itemById(id); if (!it) return;
  const on = !it.done; setDone(id, on);
  if (on) { sfx('scratch'); el.classList.add('checking'); setTimeout(() => sfx('thunk'), 200); }
  else sfx('pop');
  const skip = new Set(S.settings.shopSkip);
  const left = S.items.filter(i => !skip.has(i.sec) && !i.done).length;
  setTimeout(() => {
    renderShop(); renderHeader(on);
    if (on && !left) { confetti(); sfx('done'); }
    else if (on) { const s = S.items.filter(i => i.sec === it.sec); if (s.every(i => i.done)) { const a = $$('#shopBody .aisle').find(x => x.querySelector(`[data-id="${id}"]`)); if (a) { reward(center(a.querySelector('.ai-h')), false); } } }
  }, calm() ? 0 : 300);
});
$('#view-shop').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.stop) { const k = b.dataset.stop, sk = S.settings.shopSkip, i = sk.indexOf(k); if (i >= 0) sk.splice(i, 1); else sk.push(k); save(); sfx('tap'); renderShop(); return; }
  if (b.dataset.a === 'away') { doPutAway(); return; }
  if (b.dataset.a === 'estimate') { budgetEstimate(); return; }
  if (b.dataset.a === 'receipt') { receiptSheet(); return; }
  if (b.dataset.a === 'share') shareList();
});

/* Flapjack Core 0.1. Only selected quantities and prices reach the summary builder.
   Copy and Download share a revision until the date or selection changes. */
function budgetEstimate() {
  if (!window.FlapjackCore?.makeEstimate) { toast('Open More and check for an update first.'); return; }
  const open = openItems(), got = doneItems().length;
  if (!open.length) { toast('Nothing left to estimate.'); return; }
  const rows = [], planId = S.fcSource?.planId || uid();
  const groups = S.secs.map(s => {
    const list = sortItems(open.filter(i => i.sec === s.id));
    if (!list.length) return '';
    const selected = ['grocery','lunch','snacks'].includes(s.id) && !S.settings.shopSkip.includes(s.id);
    return `<h3>${esc(s.emoji)} ${esc(s.name)}</h3>` + list.map(i => {
      rows.push(i);
      return `<label class="fc-line"><input class="fc-pick" type="checkbox" ${selected ? 'checked' : ''}>
        <span>${esc(i.name)}${i.qty > 1 ? ` × ${i.qty}` : ''}</span>
        <b>${i.est ? fmt(i.est * i.qty) : 'No price'}</b></label>`;
    }).join('');
  }).join('');
  const sh = openSheet(`<h2>Budget estimate</h2>
    <div id="fcPlan">
      <div class="fc-slip" aria-live="polite">
        <div class="tr-top"><b id="fcAmount"></b><span id="fcCount"></span></div>
        <div id="fcPrices" class="small"></div>
      </div>
      ${got ? `<p class="small"><b>${got} checked off and excluded.</b> Uncheck anything you still need to pay for before sharing.</p>` : ''}
      <label class="field"><span>Estimate valid through</span>
        <input type="date" required id="fcThrough" min="${today()}" max="${addDays(today(),31)}" value="${addDays(today(),7)}"></label>
      <p class="small">Pick items below. Envelopes gets totals, counts, dates and an anonymous plan reference. Names and notes stay here.</p>
      <button class="btn" type="button" id="fcCopy">Copy for Envelopes</button>
      <button class="btn ghost" type="button" id="fcDownload">Save estimate file</button>
      <p id="fcStatus" class="small" role="status"></p>
      <details id="fcDetails" hidden><summary>Copy the text by hand</summary>
        <textarea readonly id="fcManual" rows="5" spellcheck="false" aria-label="Estimate text to paste into Envelopes"></textarea>
      </details>
      <div class="fc-head"><b>Include in this trip</b><button type="button" id="fcToggle"></button></div>
      ${groups}
    </div>`);
  const panel = $('#fcPlan', sh), picks = $$('.fc-pick', panel), through = $('#fcThrough', panel);
  const copy = $('#fcCopy', panel), download = $('#fcDownload', panel), toggle = $('#fcToggle', panel);
  const details = $('#fcDetails', panel), manual = $('#fcManual', panel), status = $('#fcStatus', panel);
  let packet = null;
  function build() {
    if (!through.value || through.value < today() || through.value > addDays(today(),31) || !through.validity.valid)
      throw new Error('Choose a date from today through the next 31 days.');
    const items = rows.filter((i, n) => picks[n].checked && !i.done).map(({qty, est}) => ({qty, est}));
    if (!items.length) throw new Error('Choose at least one item below.');
    return window.FlapjackCore.makeEstimate({planId, revision:(S.fcSource?.revision || 0) + 1, through:through.value, items});
  }
  function preview() {
    packet = null; manual.value = ''; details.hidden = true; details.open = false;
    const n = picks.filter(p => p.checked).length;
    toggle.textContent = n === picks.length ? 'Clear all' : 'Select all';
    $('#fcCount', panel).textContent = `${n} of ${rows.length} selected`;
    try {
      const estimate = build();
      $('#fcAmount', panel).textContent = (estimate.missing ? 'At least ' : 'About ') + fmt(estimate.amountCents);
      $('#fcPrices', panel).textContent = estimate.missing
        ? `${estimate.missing} missing ${estimate.missing === 1 ? 'price' : 'prices'}. Hold an item in Shop to set its price.` : 'Every selected item has a price.';
      status.textContent = 'Import in Envelopes to replace the last estimate. Send a new one whenever your list changes.';
      copy.disabled = download.disabled = false;
    } catch (error) {
      $('#fcAmount', panel).textContent = 'Check trip';
      $('#fcPrices', panel).textContent = error.message;
      status.textContent = ''; copy.disabled = download.disabled = true;
    }
  }
  function manualCopy(text) {
    if (!panel.isConnected || !sheetOpen || manual.value !== text) return;
    status.textContent = 'Select and copy the full text below, then paste it in Envelopes.';
    details.open = true; manual.focus(); manual.select(); manual.setSelectionRange(0, text.length);
  }
  function send(asFile) {
    let fresh;
    try { fresh = build(); } catch (error) { preview(); return; }
    if (!packet) {
      packet = fresh;
      S.fcSource = {planId, revision:packet.revision};
      S.updatedAt = Date.now(); saveNow();
    }
    const text = JSON.stringify(packet);
    manual.value = text; details.hidden = false; details.open = false;
    try {
      if (asFile) {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([text], {type:'application/json'}));
        a.download = `basket-estimate-${today()}-r${packet.revision}.json`;
        document.body.appendChild(a); a.click();
        setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 3000);
        status.textContent = 'Open the saved estimate in Envelopes.';
      } else {
        navigator.clipboard.writeText(text).then(() => {
          if (manual.value === text) status.textContent = 'Copied. Paste the estimate in Envelopes.';
        }).catch(() => manualCopy(text));
      }
    } catch (e) { manualCopy(text); }
  }
  sh.onclick = null;
  panel.addEventListener('change', preview);
  through.addEventListener('input', preview);
  toggle.onclick = () => { const all = picks.every(p => p.checked); picks.forEach(p => { p.checked = !all; }); preview(); };
  copy.onclick = () => send(false);
  download.onclick = () => send(true);
  preview();
}

/* ---------------- close the loop: the receipt ----------------
   After checkout, what you actually paid goes to Envelopes in place of the estimate, so the shop counts once.
   Only the total, the day and counts leave Basket: no item names, notes or store. Round 2 contract A (basket.receipt). */
function receiptFacts() {
  const got = doneItems();
  return {lines:got.length, estimatedCents:got.reduce((a, i) => a + i.est * i.qty, 0), missing:got.filter(i => !i.est).length};
}
function makeReceipt({paidCents, paidOn, tie = true}, now = Date.now()) {
  const H = window.FlapjackHandoffLite; if (!H) throw new Error('Open More and check for an update first.');
  const f = receiptFacts();
  if (!f.lines) throw new Error('Check off what you bought first.');
  if (!Number.isSafeInteger(paidCents) || paidCents < 1 || paidCents > 100000000) throw new Error('Enter what you paid, like 87.43.');
  if (!/^\d{4}-\d\d-\d\d$/.test(paidOn || '') || paidOn > dayStr(now) || paidOn < addDays(dayStr(now), -31)) throw new Error('Pick the day of the shop, up to 31 days back.');
  const id = 'rc_' + uid(), src = tie && S.fcSource ? S.fcSource : null;
  return H.wrap({kind:'basket.receipt', app:'basket', appVersion:VERSION, id, createdAt:new Date(now).toISOString(), data:{
    receiptId:id, currency:'USD', paidCents, paidOn, planId:src ? src.planId : null, estimateRevision:src ? src.revision : null,
    estimatedCents:f.estimatedCents, lines:f.lines, missing:f.missing}});
}
function keepReceipt(env) {
  S.receipts = (S.receipts || []).concat(env).slice(-50);
  /* the trip this receipt closes is finished: the next estimate starts a new plan */
  if (env.data.planId && S.fcSource && S.fcSource.planId === env.data.planId) S.fcSource = null;
  S.updatedAt = Date.now(); saveNow();
}
function receiptSheet() {
  const f = receiptFacts();
  if (!f.lines) { toast('Check off what you bought first'); return; }
  const recent = (S.receipts || []).slice(-3).reverse();
  const sh = openSheet(`<h2>🧾 Record the receipt</h2>
    <div class="fc-slip"><div class="tr-top"><b>${f.lines} thing${f.lines === 1 ? '' : 's'} in your basket</b><span>${f.estimatedCents ? `estimated ${f.missing ? 'at least ' : 'about '}${fmt(f.estimatedCents)}` : 'no prices'}</span></div>
      ${f.missing ? `<div class="small">${f.missing} without a price</div>` : ''}</div>
    <div class="two"><label class="field"><span>What you paid</span><input id="rcPaid" type="text" inputmode="decimal" placeholder="0.00" autocomplete="off"></label>
      <label class="field sm"><span>Day</span><input id="rcDay" type="date" value="${today()}" max="${today()}" min="${addDays(today(), -31)}"></label></div>
    ${S.fcSource ? `<button type="button" class="toggle on" id="rcTie"><span>✉️</span><b>This closes the estimate you sent Envelopes</b><i></i></button>` : '<p class="small muted">No estimate was sent for this trip, so Envelopes records it as a shop on its own.</p>'}
    <p class="small">Envelopes gets the total, the day and how many things. Names and notes stay here. It counts the shop once, even if you send it twice.</p>
    <button class="btn" type="button" id="rcCopy">Copy for Envelopes</button>
    <button class="btn ghost" type="button" id="rcSave">Save receipt file</button>
    <p id="rcStatus" class="small" role="status"></p>
    <details id="rcDetails" hidden><summary>Copy the text by hand</summary><textarea readonly id="rcManual" rows="5" spellcheck="false" aria-label="Receipt text to paste into Envelopes"></textarea></details>
    <button class="btn ghost" type="button" data-a="away" id="rcAway" hidden>Put it all away</button>
    ${recent.length ? `<h3>Recent receipts</h3>${recent.map(r => `<div class="rc-old"><span>${monDay(r.data.paidOn)} · ${fmt(r.data.paidCents)} · ${r.data.lines} thing${r.data.lines === 1 ? '' : 's'}</span><button type="button" class="chip" data-again="${esc(r.id)}">Copy again</button></div>`).join('')}` : ''}`);
  let tie = !!S.fcSource, env = null;
  const status = $('#rcStatus', sh), manual = $('#rcManual', sh), details = $('#rcDetails', sh);
  const deliver = (e, asFile) => {
    const text = FlapjackHandoffLite.stringify(e);
    manual.value = text; details.hidden = false;
    try {
      if (asFile) {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([text], {type:'application/json'}));
        a.download = `basket-receipt-${e.data.paidOn}.json`;
        document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 3000);
        status.textContent = 'Saved. Open the receipt file in Envelopes.';
      } else navigator.clipboard.writeText(text).then(() => { status.textContent = 'Copied. Paste the receipt in Envelopes.'; })
        .catch(() => { status.textContent = 'Select and copy the text below, then paste it in Envelopes.'; details.open = true; manual.select(); });
    } catch (err) { status.textContent = 'Select and copy the text below, then paste it in Envelopes.'; details.open = true; }
  };
  const send = asFile => {
    if (!env) {
      try { env = makeReceipt({paidCents:parseMoney($('#rcPaid', sh).value), paidOn:$('#rcDay', sh).value, tie}); }
      catch (err) { status.textContent = err.message; sfx('error'); cls($('#rcPaid', sh), 'shake', 500); return; }
      keepReceipt(env);
      $('#rcPaid', sh).disabled = $('#rcDay', sh).disabled = true; const t = $('#rcTie', sh); if (t) t.disabled = true;
      $('#rcAway', sh).hidden = false; sfx('stamp');
    }
    deliver(env, asFile);
  };
  sh.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'rcTie' && !env) { tie = !tie; b.classList.toggle('on', tie); sfx('tap'); return; }
    if (b.id === 'rcCopy') { send(false); return; }
    if (b.id === 'rcSave') { send(true); return; }
    if (b.dataset.again) { const r = (S.receipts || []).find(x => x.id === b.dataset.again); if (r) { deliver(r, false); sfx('tap'); } return; }
    if (b.dataset.a === 'away') doPutAway();
  };
}
/* ---------------- detailing supplies from Home Base ----------------
   Home Base sends what's low (round 2 contract B, homebase.supplies). Each one lands in Detailing,
   reusing the row already there: the count becomes the larger of the two, never both added together. */
const looksLikeSupplies = text => /^\s*\ufeff?\s*\{/.test(text) && /homebase\.supplies/.test(text);
function supplyRows(text) {
  const r = FlapjackHandoffLite.read(text, 'homebase.supplies');
  return {id:r.id, asOf:r.data.asOf, skipped:r.data.skipped, rows:r.data.items.map(x => {
    const linked = itemById(S.hbLinks[x.key]);
    const open = linked && !linked.done ? linked : openByKey(keyOf(x.name));
    const inBasket = !open && ((linked && linked.done) || S.items.some(i => i.done && keyOf(i.name) === keyOf(x.name)));
    const kind = open ? 'open' : inBasket ? 'basket' : 'new';
    const changes = kind === 'new' || (kind === 'open' && (x.need > open.qty || (x.level === 'out' && !open.pin) || (x.amount && !String(open.note).includes(x.amount)) || (x.estCents && !open.est)));
    return {...x, kind, item:open || null, on:kind === 'new' || (kind === 'open' && changes), changes};
  })};
}
function applySupplies(pack) {
  const before = batchMark(), links = {...S.hbLinks}, seen = S.hbSeen.slice(), secsBefore = S.secs.length;
  ensureSec('detailing');
  let added = 0, updated = 0;
  for (const r of pack.rows.filter(x => x.on)) {
    if (r.kind === 'basket') continue;
    if (r.kind === 'open' && r.item && itemById(r.item.id)) {
      const it = r.item;
      it.qty = clamp(Math.max(it.qty, r.need), 1, 99);
      if (r.amount && !String(it.note).includes(r.amount)) it.note = noteWithAmt(it.note, r.amount);
      if (r.estCents && !it.est) it.est = r.estCents;
      if (r.level === 'out') it.pin = true;
      S.hbLinks[r.key] = it.id; updated++; continue;
    }
    const note = [r.amount, r.note].filter(Boolean).join(', ');
    const res = addItem({name:r.name, qty:r.need, sec:'detailing', est:r.estCents, note, pin:r.level === 'out'});
    if (res) { S.hbLinks[r.key] = res.item.id; if (res.dup) updated++; else added++; }
  }
  S.hbSeen = S.hbSeen.concat(pack.id).slice(-50);
  save();
  const undoItems = batchUndo(before);
  let used = false;
  const undo = () => { if (used) return; used = true; S.hbLinks = links; S.hbSeen = seen; if (S.secs.length > secsBefore && !S.items.some(i => i.sec === 'detailing')) S.secs = S.secs.filter(s => s.id !== 'detailing'); undoItems(); };
  return {added, updated, undo};
}
function previewSupplies(text) {
  let pack;
  try { pack = supplyRows(text); } catch (e) { sfx('error'); toast(e.message, 3600); return false; }
  if (S.hbSeen.includes(pack.id)) { toast('You already added this supplies list. Nothing changed.', 3200); return false; }
  const why = r => r.kind === 'basket' ? 'Already in your basket' : r.kind === 'open'
    ? (r.changes ? `On your list ×${r.item.qty}. ${r.need > r.item.qty ? `Becomes ×${r.need}.` : 'Gets the size and price.'}` : `Already on your list ×${r.item.qty}`)
    : `${r.level === 'out' ? 'Out · ' : 'Low · '}need ${r.need}${r.amount ? ` · ${esc(r.amount)}` : ''}${r.estCents ? ` · about ${fmt(r.estCents)} each` : ''}`;
  const sh = openSheet(`<h2>🚗 Supplies from Home Base</h2>
    <p class="small muted">Low on ${pack.rows.length} thing${pack.rows.length === 1 ? '' : 's'} as of ${monDay(pack.asOf)}. They go in Detailing. Things already on your list aren't doubled.</p>
    <div class="pv-list">${pack.rows.map((r, i) => `<label class="pv-row${r.on ? ' on' : ''}${r.kind !== 'new' ? ' dup' : ''}"><input type="checkbox" data-sp="${i}"${r.on ? ' checked' : ''}${r.kind === 'basket' || (r.kind === 'open' && !r.changes) ? ' disabled' : ''}>
      <span class="pv-t"><b>${esc(r.name)}${r.need > 1 ? ` <i>×${r.need}</i>` : ''}${r.level === 'out' ? ' 📌' : ''}</b><small>${why(r)}</small></span></label>`).join('')}</div>
    ${pack.skipped ? `<p class="small pv-cut">${pack.skipped} line${pack.skipped === 1 ? '' : 's'} in the file couldn't be read and were left out.</p>` : ''}
    <div class="row gap"><button type="button" class="btn ghost" data-a="close">Cancel</button><button type="button" class="btn" id="spGo"></button></div>`);
  const count = () => { const n = pack.rows.filter(r => r.on && r.kind !== 'basket').length, b = $('#spGo', sh); b.textContent = n ? `Add ${n} to Detailing` : 'Nothing to add'; b.disabled = !n; };
  count();
  sh.onchange = e => { const c = e.target.closest('[data-sp]'); if (!c) return; pack.rows[+c.dataset.sp].on = c.checked; c.closest('.pv-row').classList.toggle('on', c.checked); sfx('tap'); count(); };
  sh.onclick = e => {
    if (!e.target.closest('#spGo')) return;
    const {added, updated, undo} = applySupplies(pack);
    closeSheet().then(() => {
      renderAll(); sfx('paper');
      toast([added && `Added ${added} to Detailing`, updated && `updated ${updated}`].filter(Boolean).join(', ') || 'Nothing changed', 6000, {label:'Undo', fn:undo});
    });
  };
  return true;
}
function suppliesSheet() {
  const sh = openSheet(`<h2>🚗 Supplies from Home Base</h2>
    <p class="small muted">In Home Base, copy or save the low supplies list. Paste it here or open the file. You'll see it before anything is added.</p>
    <textarea id="spIn" rows="5" spellcheck="false" aria-label="Supplies list from Home Base" placeholder="Paste from Home Base"></textarea>
    <label class="btn ghost file-btn">📂 Open a supplies file<input type="file" id="spFile" accept=".json,application/json" hidden></label>
    <div class="row gap"><button type="button" class="btn ghost" data-a="close">Cancel</button><button type="button" class="btn" id="spPrev">Preview</button></div>`);
  const go = v => { if (!v.trim()) { $('#spIn', sh)?.focus(); return; } closeSheet().then(() => previewSupplies(v)); };
  $('#spFile', sh).addEventListener('change', async e => { const f = e.target.files[0]; if (!f) return; if (f.size > 65536) { toast('That file is too large for this app.'); return; } go(await f.text()); });
  sh.onclick = e => { if (e.target.closest('#spPrev')) go($('#spIn', sh).value); };
}
function listText() {
  const open = openItems();
  return S.secs.map(s => {
    const l = sortItems(open.filter(i => i.sec === s.id)); if (!l.length) return '';
    return `${s.emoji} ${s.name}\n` + l.map(i => `- ${i.name}${i.qty > 1 ? ` ×${i.qty}` : ''}${i.note ? ` (${i.note})` : ''}`).join('\n');
  }).filter(Boolean).join('\n\n');
}
async function shareList() {
  const text = listText(); if (!text) { toast('Nothing left to get'); return; }
  try { if (navigator.share) { await navigator.share({text}); return; } } catch (e) { if (e && e.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(text); toast('Copied the list'); } catch (e) { toast("Couldn't copy on this phone"); }
}

/* ---------------- meals ---------------- */
const SLOTS = {breakfast:['Breakfast', '🥞'], lunch:['Lunch', '🥪'], school:['School lunch', '🍱'], dinner:['Dinner', '🍝'], snacks:['Snacks', '🍿']};
function slotsFor(d) {
  const w = dow(d);
  if (w === 0 || w === 6) return ['breakfast', 'lunch', 'dinner', 'snacks'];
  if (w === 5) return ['school', 'dinner', 'snacks'];
  return ['school', 'dinner'];
}
const slotSec = slot => slot === 'school' ? 'lunch' : slot === 'snacks' ? 'snacks' : 'grocery';
const IDEAS = {
  breakfast:[['Pancakes', 'pancake mix, eggs, milk, syrup'], ['Eggs and toast', 'eggs, bread, butter'], ['Cereal', 'cereal, milk, bananas'], ['Breakfast burritos', 'eggs, tortillas, cheese, sausage']],
  lunch:[['Grilled cheese', 'bread, cheese, butter'], ['Quesadillas', 'tortillas, cheese'], ['Hot dogs', 'hot dogs, buns, chips']],
  school:[['Sandwich and fruit', 'bread, lunch meat, cheese, apples'], ['PB&J', 'bread, peanut butter, jelly'], ['Lunchables', 'lunchables, juice boxes'], ['Wraps', 'tortillas, turkey slices, cheese']],
  dinner:[['Tacos', 'ground beef, tortillas, cheese, lettuce, salsa'], ['Spaghetti', 'pasta, pasta sauce, ground beef'], ['Chicken and rice', 'chicken, rice, broccoli'], ['Pizza night', 'frozen pizza']],
  snacks:[['Movie night', 'popcorn, juice boxes'], ['Fruit and crackers', 'apples, crackers, string cheese'], ['Trail mix', 'trail mix']],
};
const slotLabel = (d, slot) => `${DAYS[dow(d)]} ${SLOTS[slot][0].toLowerCase()}`;
/* where each ingredient stands. Only "have" (you said so), "got" (in the basket or put away) count as covered.
   "get" is any open row with that name, even one that was on the list before the meal.
   "check" is unknown: never added, or its row was deleted. Unknown is never called all set. */
const keyList = a => Array.isArray(a) ? a.filter(x => typeof x === 'string') : [];
function ingState(m, ing) {
  const k = keyOf(ing); if (!k) return 'check';
  if (keyList(m.have).includes(k)) return 'have';
  if (openByKey(k)) return 'get';
  if (S.items.some(i => i.done && keyOf(i.name) === k) || keyList(m.got).includes(k)) return 'got';
  return 'check';
}
function mealStatus(d, slot) {
  const m = S.plan[d]?.[slot]; if (!m) return null;
  const ings = Array.isArray(m.ings) ? m.ings : [];
  const st = ings.map(x => ingState(m, x));
  const get = st.filter(x => x === 'get').length, check = st.filter(x => x === 'check').length;
  return {m, open:get, get, check, total:ings.length, set:!!ings.length && !get && !check};
}
function mealLine(st) {
  if (!st.total) return '';
  if (st.get) return `🛒 ${st.get} to get${st.check ? ` · ${st.check} to check` : ''}`;
  if (st.check) return `❔ ${st.check} to check`;
  return '✓ all set';
}
/* a bought row counts for its own meal; an untagged row counts for every planned meal that lists it */
function gotForMeals(it) {
  const k = keyOf(it.name); if (!k) return;
  const mark = m => { if (!m || !Array.isArray(m.ings) || !m.ings.some(x => keyOf(x) === k)) return; const g = keyList(m.got); if (!g.includes(k)) m.got = g.concat(k); };
  if (it.meal) { mark(S.plan[it.meal.d]?.[it.meal.s]); return; }
  const t = today();
  Object.keys(S.plan).filter(d => d >= t).forEach(d => Object.values(S.plan[d] || {}).forEach(mark));
}
function renderMeals() {
  const t = today();
  const days = Array.from({length:8}, (_, i) => addDays(t, i));
  const planned = days.reduce((a, d) => a + slotsFor(d).filter(s => S.plan[d]?.[s]).length, 0);
  $('#mealsBody').innerHTML = `<div class="meals-top"><b>This week's meals</b><span>${planned ? `${planned} planned` : 'Tap a spot to plan it'}</span></div>` + days.map((d, i) => {
    const w = dow(d), wk = w === 0 || w === 6;
    return `<div class="day${wk ? ' wkend' : ''}${i === 0 ? ' today' : ''}" style="--k:${i}">
      <div class="dy-h"><b>${i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : DAYS[w]}</b><span>${monDay(d)}${wk ? ' · weekend' : ''}</span></div>
      <div class="slots">${slotsFor(d).map(s => {
        const st = mealStatus(d, s);
        return `<button type="button" class="slot${st ? ' set' : ''}" data-d="${d}" data-s="${s}">
          <span class="sl-k">${SLOTS[s][1]} ${SLOTS[s][0]}</span>
          ${st ? `<span class="sl-m">${esc(st.m.name)}</span><span class="sl-st${st.set ? ' ok' : ''}">${mealLine(st)}</span>` : `<span class="sl-plus">＋</span>`}
        </button>`;
      }).join('')}</div></div>`;
  }).join('');
}
$('#view-meals').addEventListener('click', e => { const b = e.target.closest('.slot'); if (b) mealSheet(b.dataset.d, b.dataset.s); });
function libFor(slot) {
  return Object.values(S.lib).sort((a, b) => (b.slot === slot) - (a.slot === slot) || b.n - a.n).slice(0, 12);
}
function mealSheet(d, slot) {
  const cur = S.plan[d]?.[slot];
  let ings = cur ? cur.ings.slice() : [];
  const have = new Set(cur ? keyList(cur.have) : []);
  let addToList = true;
  const saved = libFor(slot);
  const savedKeys = new Set(saved.map(m => keyOf(m.name)));
  const ideas = (IDEAS[slot] || []).filter(([n]) => !savedKeys.has(keyOf(n)));
  const sh = openSheet(`<h2>${SLOTS[slot][1]} ${cap1(slotLabel(d, slot))}</h2>
    <label class="field"><span>What's the plan?</span><input id="mName" type="text" value="${esc(cur?.name || '')}" placeholder="${slot === 'dinner' ? 'Tacos, spaghetti…' : slot === 'school' ? 'Sandwich and fruit…' : 'Pancakes, popcorn…'}" maxlength="60" autocomplete="off"></label>
    ${saved.length ? `<div class="ad-l">Your meals</div><div class="chips">${saved.map(m => `<button type="button" class="chip" data-lib="${esc(keyOf(m.name))}">${esc(m.name)}</button>`).join('')}</div>` : ''}
    ${ideas.length ? `<div class="ad-l">Ideas</div><div class="chips">${ideas.map(([n, l]) => `<button type="button" class="chip idea" data-idea="${esc(n)}" data-ings="${esc(l)}">${esc(n)}</button>`).join('')}</div>` : ''}
    <h3>What it takes</h3>
    <div id="ingList"></div>
    <div class="ing-add"><input id="ingIn" type="text" placeholder="Add an ingredient" maxlength="60" autocomplete="off" enterkeyhint="enter"><button type="button" data-a="ing">＋</button></div>
    <button type="button" class="toggle on" id="mAdd"><span>🛒</span><b>Put what's missing on the list</b><i></i></button>
    <button type="button" class="btn" data-a="save">Save the plan</button>
    ${cur ? `<button type="button" class="btn ghost red" data-a="clear">Clear this meal</button>` : ''}`);
  const drawIngs = () => {
    $('#ingList', sh).innerHTML = ings.length ? `<div class="ings">${ings.map((n, i) => {
      const k = keyOf(n), st = ingState({have:[...have], got:cur ? cur.got : []}, n);
      const label = st === 'have' ? 'have it' : st === 'get' ? 'on the list' : st === 'got' ? (S.items.some(x => x.done && keyOf(x.name) === k) ? 'in the basket' : 'got it') : '';
      return `<div class="ing${st === 'have' ? ' have' : ''}"><span>${esc(n)}</span><small>${label}</small><button type="button" class="ing-have${have.has(k) ? ' on' : ''}" data-have="${i}" aria-pressed="${have.has(k)}">Have it</button><button type="button" data-rm="${i}" aria-label="Remove">✕</button></div>`;
    }).join('')}</div><p class="muted small">Tap Have it for anything already at home, so it isn't added.</p>` : `<p class="muted small">Add what you'll need. Pick a meal above to fill this in.</p>`;
  };
  drawIngs();
  const addIng = () => {
    const inp = $('#ingIn', sh); const parts = inp.value.split(/\s*[,\n]\s*/).map(x => cap1(x.trim())).filter(Boolean);
    parts.forEach(p => { if (!ings.some(x => keyOf(x) === keyOf(p))) ings.push(p); });
    inp.value = ''; drawIngs(); if (parts.length) sfx('paper');
  };
  $('#ingIn', sh).addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); addIng(); } });
  sh.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.rm != null) { ings.splice(+b.dataset.rm, 1); drawIngs(); sfx('flap'); return; }
    if (b.dataset.have != null) { const k = keyOf(ings[+b.dataset.have]); if (have.has(k)) have.delete(k); else have.add(k); drawIngs(); sfx('tap'); return; }
    if (b.dataset.lib) { const m = S.lib[b.dataset.lib]; if (m) { $('#mName', sh).value = m.name; ings = m.ings.slice(); drawIngs(); sfx('paper'); $$('.chip', sh).forEach(x => x.classList.toggle('on', x === b)); } return; }
    if (b.dataset.idea) { $('#mName', sh).value = b.dataset.idea; ings = b.dataset.ings.split(/\s*,\s*/).map(cap1); drawIngs(); sfx('paper'); $$('.chip', sh).forEach(x => x.classList.toggle('on', x === b)); return; }
    if (b.id === 'mAdd') { addToList = !addToList; b.classList.toggle('on', addToList); sfx('tap'); return; }
    const a = b.dataset.a;
    if (a === 'ing') { addIng(); $('#ingIn', sh).focus(); return; }
    if (a === 'clear') { if (S.plan[d]) delete S.plan[d][slot]; S.items.forEach(i => { if (i.meal && i.meal.d === d && i.meal.s === slot) i.meal = null; }); save(); closeSheet(); renderMeals(); sfx('flap'); return; }
    if (a === 'save') {
      if ($('#ingIn', sh).value.trim()) addIng();
      const name = cap1($('#mName', sh).value.trim());
      if (!name) { cls($('#mName', sh), 'shake', 500); sfx('error'); $('#mName', sh).focus(); return; }
      planMeal(d, slot, name, ings, addToList, [...have]).then(n => {
        closeSheet().then(() => {
          renderMeals(); renderHeader();
          const el = $(`.slot[data-d="${d}"][data-s="${slot}"]`);
          if (el) { reward(el, false); if (n) { const to = center($('#tabs [data-view="list"]')); ings.slice(0, 5).forEach((x, i) => slip(center(el), to, x, {delay:i * 80, dur:560})); } }
          const st = mealStatus(d, slot), reused = lastPlan.reused;
          toast(n ? `Planned. ${n} thing${n === 1 ? '' : 's'} added to your list${reused ? `, ${reused} already on it` : ''}`
            : reused ? `Planned. ${reused} already on your list` : st && st.check ? `Planned. ${st.check} to check` : 'Planned', 2600);
        });
      });
    }
  };
}
let lastPlan = {added:0, reused:0, skipped:0};
async function planMeal(d, slot, name, ings, addToList = true, have = null) {
  ings = ings.slice(0, 30);
  const keys = new Set(ings.map(keyOf).filter(Boolean)), old = S.plan[d]?.[slot];
  const sameMeal = old && keyOf(old.name) === keyOf(name);
  const m = {name, ings, at:Date.now()};
  const h = (have ? have.map(keyOf) : sameMeal ? keyList(old.have) : []).filter(k => keys.has(k));
  const g = sameMeal ? keyList(old.got).filter(k => keys.has(k)) : [];
  if (h.length) m.have = [...new Set(h)];
  if (g.length) m.got = g;
  (S.plan[d] = S.plan[d] || {})[slot] = m;
  const k = keyOf(name), prev = S.lib[k];
  S.lib[k] = {name, ings, slot, n:(prev?.n || 0) + 1, last:Date.now()};
  /* rows this meal added earlier for things no longer in it stay on the list, just not tied to the meal */
  S.items.forEach(i => { if (i.meal && i.meal.d === d && i.meal.s === slot && !keys.has(keyOf(i.name))) i.meal = null; });
  let n = 0, reused = 0, skipped = 0;
  if (addToList) for (const ing of ings) {
    const st = ingState(m, ing);
    if (st === 'get') { reused++; continue; }            /* already an open row: count it, don't add a twin or change it */
    if (st === 'have' || st === 'got') { skipped++; continue; }  /* at home, in the basket, or bought for this meal */
    const r = addItem({name:ing, sec:S.learn[keyOf(ing)] || slotSec(slot), note:`for ${shortDay(d)} ${SLOTS[slot][0].toLowerCase()}`, meal:{d, s:slot}, due:d});
    if (r && !r.dup) n++;
  }
  lastPlan = {added:n, reused, skipped};
  save();
  return n;
}

/* ---------------- more ---------------- */
function standalone() { return navigator.standalone === true || (window.matchMedia && matchMedia('(display-mode: standalone)').matches); }
function renderMore() {
  const histN = Object.keys(S.hist).length, libN = Object.keys(S.lib).length;
  $('#moreBody').innerHTML = `
    ${standalone() ? '' : `<div class="install-tip">📲 <b>Put Basket on your home screen:</b> in Safari tap Share, then Add to Home Screen. Use that icon from then on, because Safari and the home screen app keep separate lists.</div>`}
    <div class="setlist">
      <button type="button" class="set" data-a="secs"><span>🗂️</span><b>Sections</b><i>${S.secs.length}</i></button>
      <button type="button" class="set" data-a="lib"><span>🍳</span><b>Saved meals</b><i>${libN}</i></button>
      <button type="button" class="set" data-a="hist"><span>🔁</span><b>Buy again memory</b><i>${histN}</i></button>
      <button type="button" class="set" data-a="supplies"><span>🚗</span><b>Supplies from Home Base</b></button>
      <button type="button" class="set" data-a="move"><span>🚚</span><b>Moving</b><i>${S.move?.on ? moveLine() : 'Plan a move'}</i></button>
    </div>
    <div class="setlist">
      <button type="button" class="set" data-a="motion"><span>✨</span><b>Animations</b><i>${calm() ? 'Calm' : 'Full'}</i></button>
      <button type="button" class="set" data-a="sound"><span>${S.settings.sound ? '🔊' : '🔈'}</span><b>Sounds</b><i>${S.settings.sound ? 'On' : 'Off'}</i></button>
    </div>
    <div class="setlist">
      <button type="button" class="set" data-a="backup"><span>💾</span><b>Save a backup file</b></button>
      <label class="set"><span>📂</span><b>Restore from a backup file</b><input type="file" id="restoreIn" accept=".json,application/json" hidden></label>
      <button type="button" class="set" data-a="update"><span>🔄</span><b>Check for updates</b><i>${VERSION}</i></button>
    </div>
    <div class="setlist"><button type="button" class="set danger" data-a="erase"><span>🧹</span><b>Erase everything</b></button></div>
    <p class="small muted center">Basket ${VERSION}. Your list stays on this phone. Nothing is sent anywhere.</p>`;
}
$('#view-more').addEventListener('click', e => {
  const b = e.target.closest('[data-a]'); if (!b) return;
  const a = b.dataset.a;
  if (a === 'secs') sectionsSheet();
  else if (a === 'lib') libSheet();
  else if (a === 'hist') histSheet();
  else if (a === 'move') moveSheet();
  else if (a === 'supplies') suppliesSheet();
  else if (a === 'motion') { S.settings.motion = calm() ? 'full' : 'calm'; document.body.classList.toggle('calm', calm()); save(); renderMore(); sfx('tap'); }
  else if (a === 'sound') { S.settings.sound = !S.settings.sound; save(); renderMore(); sfx('done'); }
  else if (a === 'backup') exportBackup();
  else if (a === 'update') checkUpdate();
  else if (a === 'erase') eraseSheet();
});
$('#view-more').addEventListener('change', e => { if (e.target.id === 'restoreIn' && e.target.files[0]) readBackup(e.target.files[0]); });

function sectionsSheet() {
  const sh = openSheet(`<h2>Sections</h2><p class="muted">Tap one to rename it or change its look. The arrows set the order.</p>
    <div class="seclist">${S.secs.map((s, i) => `<div class="secrow" style="--c:${s.color}"><button type="button" class="sr-main" data-edit="${s.id}"><span class="sr-e">${s.emoji}</span><b>${esc(s.name)}</b><small>${S.items.filter(x => x.sec === s.id && !x.done).length || ''}</small></button>
      <button type="button" class="sr-mv" data-up="${i}" ${i ? '' : 'disabled'} aria-label="Move up">↑</button><button type="button" class="sr-mv" data-down="${i}" ${i < S.secs.length - 1 ? '' : 'disabled'} aria-label="Move down">↓</button></div>`).join('')}</div>
    <button type="button" class="btn ghost" data-a="new">＋ New section</button>`);
  sh.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.up || b.dataset.down) { const i = +(b.dataset.up ?? b.dataset.down), j = b.dataset.up ? i - 1 : i + 1; [S.secs[i], S.secs[j]] = [S.secs[j], S.secs[i]]; save(); sfx('tap'); sectionsSheet(); renderAll(); return; }
    if (b.dataset.edit) { editSection(b.dataset.edit); return; }
    if (b.dataset.a === 'new') editSection(null);
  };
}
function editSection(id) {
  const s = id ? secById(id) : {id:'s' + uid(), name:'', emoji:EMOJIS[S.secs.length % EMOJIS.length], color:COLORS[S.secs.length % COLORS.length], due:0};
  const d = {...s};
  const sh = openSheet(`<h2>${id ? 'Edit section' : 'New section'}</h2>
    <label class="field"><span>Name</span><input id="sName" type="text" value="${esc(s.name)}" maxlength="30" placeholder="Pet stuff, Car, Gifts…" autocomplete="off"></label>
    <h3>Icon</h3><div class="emojis">${EMOJIS.map(x => `<button type="button" data-emo="${x}" class="${x === s.emoji ? 'on' : ''}">${x}</button>`).join('')}</div>
    <h3>Color</h3><div class="colors">${COLORS.map(c => `<button type="button" data-col="${c}" style="background:${c}" class="${c === s.color ? 'on' : ''}" aria-label="Color"></button>`).join('')}</div>
    <h3>New things here are needed by</h3><div class="chips wrap">${[[0, 'Anytime'], [7, 'A week'], [14, '2 weeks'], [30, 'A month']].map(([v, l]) => `<button type="button" class="chip${(+s.due || 0) === v ? ' on' : ''}" data-sdue="${v}">${l}</button>`).join('')}</div>
    <button type="button" class="btn" data-a="save">Save</button>
    ${id && S.secs.length > 1 ? `<button type="button" class="btn ghost red" data-a="del">Remove this section</button>` : ''}`);
  sh.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.emo) { d.emoji = b.dataset.emo; $$('[data-emo]', sh).forEach(x => x.classList.toggle('on', x === b)); sfx('tap'); return; }
    if (b.dataset.col) { d.color = b.dataset.col; $$('[data-col]', sh).forEach(x => x.classList.toggle('on', x === b)); sfx('tap'); return; }
    if (b.dataset.sdue != null) { d.due = +b.dataset.sdue; $$('[data-sdue]', sh).forEach(x => x.classList.toggle('on', x === b)); sfx('tap'); return; }
    if (b.dataset.a === 'save') {
      const name = $('#sName', sh).value.trim(); if (!name) { cls($('#sName', sh), 'shake', 500); sfx('error'); return; }
      d.name = name.slice(0, 30);
      if (id) Object.assign(s, d); else S.secs.push(d);
      save(); sfx('paper'); renderAll(); sectionsSheet(); return;
    }
    if (b.dataset.a === 'del') {
      const n = S.items.filter(i => i.sec === id).length, to = S.secs.find(x => x.id !== id);
      if (n && !b.dataset.sure) { b.dataset.sure = 1; b.textContent = `Remove it and move ${n} thing${n === 1 ? '' : 's'} to ${to.name}`; sfx('error'); return; }
      S.items.forEach(i => { if (i.sec === id) i.sec = to.id; });
      S.secs = S.secs.filter(x => x.id !== id); collapsed.delete(id);
      save(); renderAll(); sectionsSheet(); sfx('flap');
    }
  };
}
function libSheet() {
  const list = Object.entries(S.lib).sort((a, b) => b[1].n - a[1].n);
  const sh = openSheet(`<h2>Saved meals</h2><p class="muted">Every meal you plan is saved here so it's one tap next time.</p>
    ${list.length ? `<div class="ings">${list.map(([k, m]) => `<div class="ing"><span><b>${esc(m.name)}</b><br><small>${esc(m.ings.join(', ') || 'no ingredients')}</small></span><small>${m.n}×</small><button type="button" data-rm="${esc(k)}" aria-label="Forget">✕</button></div>`).join('')}</div>` : '<p class="muted">None yet. Plan a meal on the Meals tab.</p>'}`);
  sh.onclick = e => { const b = e.target.closest('[data-rm]'); if (b) { delete S.lib[b.dataset.rm]; save(); sfx('flap'); libSheet(); renderMore(); } };
}
function histSheet() {
  const list = Object.entries(S.hist).sort((a, b) => b[1].n - a[1].n);
  const sh = openSheet(`<h2>Buy again memory</h2><p class="muted">Things you've put away. They show up as one-tap chips when you add.</p>
    ${list.length ? `<div class="ings">${list.slice(0, 120).map(([k, h]) => `<div class="ing"><span>${secById(h.sec)?.emoji || '📦'} ${esc(h.name)}</span><small>${h.n}×</small><button type="button" data-rm="${esc(k)}" aria-label="Forget">✕</button></div>`).join('')}</div>
    <button type="button" class="btn ghost red" data-a="all">Forget all of them</button>` : '<p class="muted">Nothing yet.</p>'}`);
  sh.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.rm) { delete S.hist[b.dataset.rm]; save(); sfx('flap'); histSheet(); renderMore(); return; }
    if (b.dataset.a === 'all') { if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Tap again to forget them all'; sfx('error'); return; } S.hist = {}; save(); sfx('flap'); closeSheet(); renderMore(); }
  };
}
function exportBackup() {
  const blob = new Blob([JSON.stringify({app:'basket', version:VERSION, saved:new Date().toISOString(), state:S}, null, 1)], {type:'application/json'});
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `basket-backup-${today()}.json`;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
  toast('Backup file saved 💾');
}
async function readBackup(file) {
  try {
    const j = JSON.parse(await file.text());
    const st = j && j.app === 'basket' ? j.state : j;
    if (!st || !Array.isArray(st.items)) throw new Error('not a backup');
    const restored = normalize(st);
    // Restoring an older list on the same device must not rewind exported revisions.
    if (S.fcSource && (S.fcSource.planId !== restored.fcSource?.planId || S.fcSource.revision > restored.fcSource.revision))
      restored.fcSource = S.fcSource;
    S = restored; await saveNow(); applyLook(); renderAll(); sfx('done'); toast('Restored ✨');
  } catch (e) { sfx('error'); toast("That file isn't a Basket backup"); }
}
function eraseSheet() {
  const sh = openSheet(`<h2>Erase everything?</h2><p>This clears your list, meal plans, sections and memory on this phone. Save a backup file first if you might want it back.</p>
    <button type="button" class="btn red" data-a="go">Erase everything</button><button type="button" class="btn ghost" data-a="close">Keep it</button>`);
  sh.onclick = async e => { if (e.target.closest('[data-a="go"]')) { S = blank(); await saveNow(); closeSheet(); applyLook(); renderAll(); toast('Fresh start'); } };
}

/* ---------------- updates (service worker) ---------------- */
let swReg = null, pendingReload = false, reloading = false;
function maybeReload() { if (pendingReload && !sheetOpen && !reloading && document.activeElement !== adIn()) doReload(); }
async function doReload() { reloading = true; await saveNow(); location.reload(); }
async function checkUpdate() {
  if (!swReg) { toast('Updates work once the app is on its website'); return; }
  toast('Checking…');
  try { await swReg.update(); } catch (e) { toast("Couldn't check right now. Try again with internet."); return; }
  await wait(1200);
  if (swReg.installing || swReg.waiting || pendingReload) toast('Updating… ✨'); else toast(`You're on the newest version (${VERSION})`);
}
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  let hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController) { hadController = true; return; }
    pendingReload = true; maybeReload();
  });
  navigator.serviceWorker.register('sw.js', {updateViaCache:'none'}).then(r => { swReg = r; }).catch(() => {});
}
adIn().addEventListener('blur', () => setTimeout(maybeReload, 400));

/* ---------------- look: themes, day and night, simple mode ---------------- */
const THEMES = [['kraft', 'Paper bag', '#b98a5a', '#fffaf0', 'Paper bag'], ['legal', 'Legal pad', '#3d6187', '#fff3a6', 'Legal pad'], ['market', 'Market', '#2f6b45', '#ff8a6b', 'Market'], ['mint', 'Fresh mint', '#7fdcbc', '#ffffff', 'Mint']];
const darkMQ = window.matchMedia ? matchMedia('(prefers-color-scheme: dark)') : null;
const themeName = () => (THEMES.find(t => t[0] === S.settings.theme) || THEMES[0])[1];
function isNight(st = S.settings) { return st.mode === 'night' || (st.mode !== 'day' && !!darkMQ?.matches); }
function applyLook(st = S.settings) {
  const b = document.body, th = THEMES.some(t => t[0] === st.theme) ? st.theme : 'kraft', night = isNight(st);
  THEMES.forEach(t => b.classList.toggle('th-' + t[0], t[0] === th));
  b.classList.toggle('night', night); b.classList.toggle('lt', !night && (th === 'kraft' || th === 'mint')); b.classList.toggle('simple', !!st.simple);
  b.classList.toggle('calm', st.motion === 'calm');
  const m = $('meta[name="theme-color"]'), c = getComputedStyle(b).getPropertyValue('--meta').trim();
  if (m && c) m.setAttribute('content', c);
  const bg = getComputedStyle(b).getPropertyValue('--bg1').trim(); if (bg) document.documentElement.style.background = bg;
  try { localStorage.setItem('basket-look', JSON.stringify({theme:th, mode:st.mode, simple:!!st.simple, motion:st.motion})); } catch (e) {}
}
try { const l = JSON.parse(localStorage.getItem('basket-look') || 'null'); if (l) applyLook(Object.assign({}, blank().settings, l)); } catch (e) {}
darkMQ?.addEventListener?.('change', () => { applyLook(); if (shelfOpen) renderShelf(); });
function changeLook(fn) {
  const go = () => { fn(); save(); applyLook(); renderShelf(); if (view === 'more') renderMore(); };
  if (!calm() && document.startViewTransition) document.startViewTransition(go); else go();
}
let shelfOpen = false;
function renderShelf() {
  const p = $('#shelfPanel'); if (!p) return;
  const st = S.settings, night = isNight(), t = THEMES.find(x => x[0] === st.theme) || THEMES[0];
  p.innerHTML = `<div class="lookrow">
    <button type="button" class="look mode" data-l="mode"><span class="lk-i"><span class="sun">☀️</span><span class="moon">🌙</span></span><b>${night ? 'Night' : 'Day'}</b><small>${st.mode === 'auto' ? 'Auto' : 'Hold for auto'}</small></button>
    <button type="button" class="look" data-l="theme"><span class="lk-i sw" style="--a:${t[2]};--b:${t[3]}"></span><b>${t[4]}</b><small>${THEMES.map(x => `<i class="${x === t ? 'on' : ''}"></i>`).join('')}</small></button>
    <button type="button" class="look${st.simple ? ' on' : ''}" data-l="simple"><span class="lk-i aa">Aa</span><b>Simple</b><small>${st.simple ? 'On' : 'Off'}</small></button>
    <button type="button" class="look${st.sound ? ' on' : ''}" data-l="sound"><span class="lk-i">${st.sound ? '🔊' : '🔈'}</span><b>Sound</b><small>${st.sound ? 'On' : 'Off'}</small></button>
  </div><button type="button" class="shelf-grab" data-l="close" aria-label="Close"><i></i></button>`;
}
function openShelf() {
  if (shelfOpen) return;
  if (document.activeElement === adIn()) adIn().blur();
  shelfOpen = true; renderShelf(); const sh = $('#shelf'); sh.classList.remove('hidden'); void sh.offsetWidth; sh.classList.add('on'); sh.setAttribute('aria-hidden', 'false'); sfx('flap');
}
function closeShelf() {
  if (!shelfOpen) return; shelfOpen = false; const sh = $('#shelf'); sh.classList.remove('on'); sh.setAttribute('aria-hidden', 'true');
  setTimeout(() => { if (!shelfOpen) sh.classList.add('hidden'); }, calm() ? 0 : 320);
}
(() => {
  const sh = $('#shelf'), tab = $('#shelfTab');
  tab.addEventListener('click', () => { sfx('tap'); shelfOpen ? closeShelf() : openShelf(); });
  $('#shelfBg').addEventListener('click', closeShelf);
  /* pull the tab (or the title) down to open, push the shelf up to close */
  let y0 = null;
  const down = ev => { y0 = ev.touches ? ev.touches[0].clientY : null; };
  const move = ev => { if (y0 == null || !ev.touches) return; const dy = ev.touches[0].clientY - y0; if (!shelfOpen && dy > 36 && window.scrollY <= 2) { y0 = null; openShelf(); } else if (shelfOpen && dy < -36) { y0 = null; closeShelf(); } };
  [tab, $('#hello')].forEach(el => { el.addEventListener('touchstart', down, {passive:true}); el.addEventListener('touchmove', move, {passive:true}); });
  sh.addEventListener('touchstart', down, {passive:true}); sh.addEventListener('touchmove', move, {passive:true});
  document.addEventListener('keydown', ev => { if (ev.key === 'Escape') { closeShelf(); closeSheet(); } });
  let holdT = null, held = false;
  const p = $('#shelfPanel');
  p.addEventListener('pointerdown', ev => {
    if (!ev.target.closest('[data-l="mode"]')) return; held = false;
    holdT = setTimeout(() => { held = true; changeLook(() => { S.settings.mode = 'auto'; }); sfx('clink'); toast(`Day and night now follow your phone ${isNight() ? '🌙' : '☀️'}`, 2600); }, 650);
  });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(n => p.addEventListener(n, () => clearTimeout(holdT)));
  p.addEventListener('click', ev => {
    const b = ev.target.closest('[data-l]'); if (!b) return;
    const k = b.dataset.l, st = S.settings;
    if (k === 'close') { closeShelf(); return; }
    if (k === 'mode') { if (held) { held = false; return; } const n = !isNight(); changeLook(() => { st.mode = n ? 'night' : 'day'; }); sfx(n ? 'flap' : 'pop'); }
    else if (k === 'theme') { const i = THEMES.findIndex(t => t[0] === st.theme); changeLook(() => { st.theme = THEMES[(i + 1) % THEMES.length][0]; }); sfx('swish'); toast(themeName(), 1400); }
    else if (k === 'simple') { changeLook(() => { st.simple = !st.simple; }); sfx('pop'); }
    else if (k === 'sound') { st.sound = !st.sound; save(); renderShelf(); if (view === 'more') renderMore(); if (st.sound) sfx('done'); }
    if (!calm()) cls($(`[data-l="${k}"] .lk-i`, p), 'spin', 500);
  });
})();

/* ---------------- start ---------------- */
(async () => {
  const saved = await load();
  S = normalize(saved);
  applyLook();
  document.body.dataset.view = view;
  try { navigator.storage?.persist?.(); } catch (e) {}
  const last = localStorage.getItem('basket-version');
  if (last && last !== VERSION) setTimeout(() => toast(`Updated to ${VERSION} ✨`), 900);
  try { localStorage.setItem('basket-version', VERSION); } catch (e) {}
  renderAll(true);
  /* a new day: let the meal plans and due dates catch up when the app comes back */
  let lastDay = today();
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && today() !== lastDay) { lastDay = today(); S = normalize(S); renderAll(); } });
})();

// tiny hook for tests
window.__basket = {get S() { return S; }, set S(v) { S = v; }, parseEntry, guessSec, addItem, setDone, removeItem, putAway, buyAgain, planMeal, mealStatus, mealLine, get lastPlan() { return lastPlan; }, normalize, listText, renderAll, setView, checkOff, commitAdd, parsePasteList, previewPaste, addPasted, pasteBox, applyLook, openShelf, closeShelf,
  knownSec, ensureSec, spokenToLines, talkSheet, sortSheet, moveSheet, startMove, addPack, cleanMove, moveLine, makeReceipt, keepReceipt, receiptSheet, receiptFacts,
  supplyRows, applySupplies, previewSupplies, suppliesSheet, VERSION};
})();
