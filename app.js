/* 준비앱 — 화면 로직 (저장·집계·렌더링·모달·카테고리 관리)
   데이터는 data.js (TRIP_START · TRIP_END · CATS_DEFAULT · LEGACY_CAT · ITEMS · TODOS), 스타일은 style.css 에 있다. */
(function(){
'use strict';

var LS = window.localStorage, SS = window.sessionStorage;
var MIGRATE_KEY = 'pack_migrated_v3';

/* 기본 데이터(여행 기간·카테고리·준비물·할 일)는 data.js 에 있다. */

/* ---------- helpers ---------- */
function $(id){ return document.getElementById(id); }
function get(k){ return LS.getItem(k); }
function set(k,v){ LS.setItem(k,v); }
function rem(k){ LS.removeItem(k); }
function one(k){ return LS.getItem(k) === '1'; }
function has(o,k){ return Object.prototype.hasOwnProperty.call(o,k); }
function normName(s){ return String(s || '').replace(/\s+/g,'').toLowerCase(); }
function normBag(b){ return (b === 'cabin' || b === 'both') ? b : 'checked'; }

function getCats(){
  try{
    var raw = get('pack_cats_v2');
    if (raw){
      var a = JSON.parse(raw);
      if (Array.isArray(a)){
        var out = [];
        a.forEach(function(c){
          if (c && typeof c.id === 'string' && typeof c.name === 'string' && c.name){
            out.push({id:c.id, name:c.name});
          }
        });
        if (out.length) return out;
      }
    }
  }catch(e){}
  return CATS_DEFAULT.map(function(c){ return {id:c.id, name:c.name}; });
}
function setCats(a){ set('pack_cats_v2', JSON.stringify(a)); }

function getEdits(){
  try{
    var o = JSON.parse(get('pack_edits') || '{}');
    if (!o || typeof o !== 'object' || Array.isArray(o)) return {};
    return o;
  }catch(e){ return {}; }
}
function setEdits(o){ set('pack_edits', JSON.stringify(o)); }

function getCustom(){
  try{
    var a = JSON.parse(get('pack_custom_items') || '[]');
    if (!Array.isArray(a)) return [];
    var out = [];
    a.forEach(function(x){
      if (!x || typeof x.id !== 'string' || typeof x.name !== 'string' || !x.name) return;
      out.push({
        id:x.id, name:x.name,
        group:(typeof x.group === 'string') ? x.group : '',
        groupName:(typeof x.groupName === 'string') ? x.groupName : '',
        note:(typeof x.note === 'string') ? x.note : '',
        buy:(typeof x.buy === 'string') ? x.buy : '',
        bag:normBag(x.bag)
      });
    });
    return out;
  }catch(e){ return []; }
}
function setCustom(a){ set('pack_custom_items', JSON.stringify(a)); }

function getTEdits(){
  try{
    var o = JSON.parse(get('pack_t_edits') || '{}');
    if (!o || typeof o !== 'object' || Array.isArray(o)) return {};
    return o;
  }catch(e){ return {}; }
}
function setTEdits(o){ set('pack_t_edits', JSON.stringify(o)); }

function getTCustom(){
  try{
    var a = JSON.parse(get('pack_t_custom') || '[]');
    if (!Array.isArray(a)) return [];
    var out = [];
    a.forEach(function(x){
      if (!x || typeof x.id !== 'string' || typeof x.name !== 'string' || !x.name) return;
      out.push({
        id:x.id, name:x.name,
        note:(typeof x.note === 'string') ? x.note : '',
        g:(typeof x.g === 'string' ? x.g : 'before'),
        dt:(typeof x.dt === 'string') ? x.dt : ''
      });
    });
    return out;
  }catch(e){ return []; }
}
function setTCustom(a){ set('pack_t_custom', JSON.stringify(a)); }

function mapCat(c){
  if (!c) return '';
  if (has(LEGACY_CAT, c)) return LEGACY_CAT[c];
  return c;
}
function catIdSet(){
  var o = {};
  getCats().forEach(function(c){ o[c.id] = 1; });
  return o;
}
/* 항목에 저장된 카테고리. 지금 카테고리 id가 먼저고, 예전 id 'bag'(가방)은 'luggage'로 옮긴다.
   그 밖의 예전 id는 8개 분류로 다시 배치했으므로 무시하고 기본값을 쓴다. */
function itemCat(e, defCat){
  if (!e || !has(e,'cat')) return defCat;
  var v = e.cat;
  var ids = catIdSet();
  if (ids[v] || v === 'none') return v;
  if (v === 'bag' && ids['luggage']) return 'luggage';
  return defCat;
}
function mapG(g){
  if (g === 'trip' || g === 'back' || g === 'after' || g === 'before') return g;
  return 'before';
}

/* ---------- item state ---------- */
function qtyOf(id){
  var v = parseInt(get('pack_qty_' + id) || '1', 10);
  if (!isFinite(v) || v < 1) v = 1;
  return Math.min(v, 99);
}
function essOf(it){
  var v = get('pack_ess_' + it.id);
  if (v === '0') return false;
  if (v === '1') return true;
  return !!it.ess;
}
function dayOf(it){
  var v = get('pack_day_' + it.id);
  if (v === '0') return false;
  if (v === '1') return true;
  return !!it.day;
}
function done1(it){
  var v = get('pack_done_' + it.id);
  if (v === '1') return true;
  if (v === '0') return false;
  if (it.from && one('pack_done_' + it.from)) return true;
  return false;
}
function locDone(it, loc){
  var v = get('pack_done_' + loc + '_' + it.id);
  if (v === '1') return true;
  if (v === '0') return false;
  if (it.from && one('pack_done_' + it.from)) return true;
  if (one('pack_done_' + it.id)) return true;
  return false;
}
function isDoneOf(it){
  return it.bag === 'both' ? (locDone(it,'cabin') && locDone(it,'checked')) : done1(it);
}
/* 지금 보고 있는 탭 기준의 완료 여부.
   기내 탭은 기내 체크, 위탁 탭은 위탁 체크, 전체 탭은 양쪽 모두 체크해야 완료. */
function rowDone(it){
  if (it.bag === 'both'){
    if (state.tab === 'cabin') return locDone(it,'cabin');
    if (state.tab === 'checked') return locDone(it,'checked');
    return locDone(it,'cabin') && locDone(it,'checked');
  }
  return done1(it);
}
function setDone1(it, on){ set('pack_done_' + it.id, on ? '1' : '0'); }
function setLoc(it, loc, on){ set('pack_done_' + loc + '_' + it.id, on ? '1' : '0'); }
function tDone(id, from){
  var v = get('pack_t_done_' + id);
  if (v === '1') return true;
  if (v === '0') return false;
  if (from && one('pack_t_done_' + from)) return true;
  return false;
}

function buildData(){
  var cats = getCats();
  var ok = {};
  cats.forEach(function(c){ ok[c.id] = 1; });
  var edits = getEdits();
  var items = [];

  ITEMS.forEach(function(it){
    var e = edits[it.id];
    if (!e || typeof e !== 'object') e = {};
    /* 예전 카테고리 id는 새 8개 분류로 다시 배치했으므로 무시하고,
       이 앱에서 새로 고른 카테고리만 따른다 */
    var cat = itemCat(e, it.cat);
    if (!ok[cat]) cat = 'none';
    var name = (typeof e.name === 'string' && e.name) ? e.name : it.name;
    var note = has(e,'note') ? (typeof e.note === 'string' ? e.note : '') : (it.note || '');
    var buy  = has(e,'buy')  ? (typeof e.buy === 'string' ? e.buy : '') : (it.buy || '');
    var bag  = normBag(has(e,'bag') ? e.bag : it.bag);
    items.push({
      id:it.id, cat:cat, name:name, note:note, buy:buy, bag:bag,
      from:it.from || '', custom:false,
      deleted:one('pack_del_' + it.id),
      skipped:one('pack_skip_' + it.id)
    });
  });

  getCustom().forEach(function(c){
    var cat = mapCat(c.group);
    if (!ok[cat]) cat = 'none';
    items.push({
      id:c.id, cat:cat, name:c.name, note:c.note, buy:c.buy, bag:normBag(c.bag),
      from:'', custom:true, deleted:false,
      skipped:one('pack_skip_' + c.id)
    });
  });

  return {cats:cats, items:items, edits:edits};
}

function getTodos(){
  var edits = getTEdits();
  var out = [];
  TODOS.forEach(function(t){
    if (one('pack_t_hide_' + t.id)) return;
    var e = edits[t.id];
    if (!e || typeof e !== 'object') e = {};
    out.push({
      id:t.id,
      name:(typeof e.name === 'string' && e.name) ? e.name : t.name,
      note:has(e,'note') ? (typeof e.note === 'string' ? e.note : '') : (t.note || ''),
      g:has(e,'g') ? mapG(e.g) : t.g,
      dt:has(e,'dt') ? (typeof e.dt === 'string' ? e.dt : '') : (t.dt || ''),
      from:t.from || '',
      custom:false,
      skipped:one('pack_t_skip_' + t.id)
    });
  });
  getTCustom().forEach(function(t){
    if (one('pack_t_hide_' + t.id)) return;
    out.push({
      id:t.id, name:t.name, note:t.note, g:mapG(t.g), dt:t.dt,
      from:'', custom:true,
      skipped:one('pack_t_skip_' + t.id)
    });
  });
  return out;
}

/* ---------- view state ---------- */
var state = {
  view:'pack',
  tab:'all',
  cat:'all',
  todoTab:'before',
  pkMode:'add',
  pkId:null,
  pkBag:'checked',
  pkCat:null,
  pkQtyV:1,
  pkEss:false,
  pkDay:false,
  tdMode:'add',
  tdId:null,
  tdG:'before',
  moreId:null,
  qtyId:null,
  qtyV:1,
  cfFn:null,
  cdId:null,
  cdTarget:'none'
};
var lastFocus = null;
var toastTimer = null;
var undoAction = null;

function defaultTodoTab(){
  var now = new Date();
  if (now < TRIP_START) return 'before';
  if (now > TRIP_END) return 'after';
  var day = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  var last = new Date(2026, 11, 11);
  return day >= last ? 'back' : 'trip';
}

var savedView = SS.getItem('prep_view');
if (savedView === 'todo' || savedView === 'pack') state.view = savedView;
var savedTab = SS.getItem('prep_tab');
if (savedTab === 'cabin' || savedTab === 'checked' || savedTab === 'all') state.tab = savedTab;
var savedTodo = SS.getItem('prep_todo_tab');
if (savedTodo === 'before' || savedTodo === 'trip' || savedTodo === 'back' || savedTodo === 'after') state.todoTab = savedTodo;
else state.todoTab = defaultTodoTab();
var savedCat = SS.getItem('prep_cat');
if (savedCat) state.cat = savedCat;

/* ---------- icons ---------- */
var CHECK_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.6l4.1 4.1L19 7" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
var EDIT_SVG  = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.6 19.4l4.3-.9L19.6 7.8a1.7 1.7 0 0 0 0-2.4l-1-1a1.7 1.7 0 0 0-2.4 0L5.5 15.1l-.9 4.3z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>';
var SKIP_SVG  = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.3" fill="none" stroke="currentColor" stroke-width="2"/><path d="M6.2 6.2l11.6 11.6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
var RESTORE_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.9 9.4A8 8 0 1 1 4 14.2" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><path d="M4.5 4.8v4.8h4.8" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
var TRASH_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7.2h14M9.6 7.2V5.6A1.5 1.5 0 0 1 11.1 4.1h1.8a1.5 1.5 0 0 1 1.5 1.5v1.6M7.6 7.2l.7 11.1a1.8 1.8 0 0 0 1.8 1.7h3.8a1.8 1.8 0 0 0 1.8-1.7l.7-11.1" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>';
var QTY_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h10" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';

/* ---------- elements ---------- */
var listEl = $('list'), emptyEl = $('empty'), chipsEl = $('chips');
var moreModal = $('moreModal'), qtyModal = $('qtyModal'), cfModal = $('cfModal');
var setModal = $('setModal'), cdModal = $('cdModal');
var pkModal = $('pkModal'), tdModal = $('tdModal');

/* ---------- modal plumbing ---------- */
var zTop = 80;
function openModal(el){
  lastFocus = document.activeElement;
  el.style.zIndex = String(++zTop);   /* 나중에 연 시트가 위에 오도록 */
  el.classList.add('open');
  document.documentElement.classList.add('lock');
}
function closeModal(el){
  el.classList.remove('open');
  if (!document.querySelector('.scrim.open')) document.documentElement.classList.remove('lock');
  if (lastFocus && lastFocus.focus){ try{ lastFocus.focus(); }catch(e){} }
  lastFocus = null;
}
Array.prototype.forEach.call(document.querySelectorAll('.scrim'), function(sc){
  sc.addEventListener('click', function(e){ if (e.target === sc) closeModal(sc); });
  Array.prototype.forEach.call(sc.querySelectorAll('[data-close]'), function(b){
    b.addEventListener('click', function(){ closeModal(sc); });
  });
});
document.addEventListener('keydown', function(e){
  if (e.key !== 'Escape') return;
  var open = document.querySelectorAll('.scrim.open');
  for (var i = open.length - 1; i >= 0; i--) closeModal(open[i]);
});

/* ---------- toast ---------- */
function toast(msg, keepUndo){
  $('toastMsg').textContent = msg;
  $('undoBtn').hidden = !keepUndo;
  $('toast').classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(function(){
    $('toast').classList.remove('show');
    undoAction = null;
  }, keepUndo ? 5000 : 2200);
}
$('undoBtn').addEventListener('click', function(){
  if (!undoAction) return;
  var fn = undoAction;
  undoAction = null;
  $('toast').classList.remove('show');
  fn();
});

/* ---------- header / nav ---------- */
function paintDay(){
  var now = new Date();
  var el = $('dday');
  var s = new Date(TRIP_START.getFullYear(), TRIP_START.getMonth(), TRIP_START.getDate());
  var t = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  el.classList.remove('live','past');
  if (now > TRIP_END){ el.textContent = '여행 후'; el.classList.add('past'); }
  else if (now >= s){ el.textContent = '여행 중'; el.classList.add('live'); }
  else { el.textContent = 'D-' + Math.round((s - t) / 86400000); }
}

function paintProgress(done, total){
  var pct = total ? Math.round(done / total * 100) : 0;
  $('pDone').textContent = done;
  $('pTotal').textContent = total;
  $('pPct').textContent = pct + '%';
  $('pFill').style.width = pct + '%';
  $('bar').setAttribute('aria-valuenow', String(pct));
}

function paintNav(d){
  var packView = state.view === 'pack';
  document.body.dataset.view = state.view;
  $('tabPack').classList.toggle('on', packView);
  $('tabTodo').classList.toggle('on', !packView);
  $('tabPack').setAttribute('aria-selected', packView ? 'true' : 'false');
  $('tabTodo').setAttribute('aria-selected', packView ? 'false' : 'true');
  $('subPack').hidden = !packView;
  $('subTodo').hidden = packView;
  $('addLabel').textContent = packView ? '준비물 추가' : '할 일 추가';

  if (packView){
    var items = d.items.filter(function(it){ return !it.deleted && !it.skipped; });
    var nAll = items.length;
    var nCabin = items.filter(function(it){ return it.bag === 'cabin' || it.bag === 'both'; }).length;
    var nChecked = items.filter(function(it){ return it.bag === 'checked' || it.bag === 'both'; }).length;
    $('nAll').textContent = nAll;
    $('nCabin').textContent = nCabin;
    $('nChecked').textContent = nChecked;
    Array.prototype.forEach.call($('subPack').children, function(b){
      var on = b.dataset.tab === state.tab;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    paintChips(d, items);
  } else {
    var todos = getTodos().filter(function(t){ return !t.skipped; });
    Array.prototype.forEach.call($('subTodo').children, function(b){
      var g = b.dataset.g;
      var n = todos.filter(function(t){ return t.g === g; }).length;
      b.querySelector('.n').textContent = n;
      var on = g === state.todoTab;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }
}

function paintChips(d, items){
  var inTab = function(it){ return state.tab === 'all' || it.bag === state.tab || it.bag === 'both'; };
  var scope = items.filter(inTab);
  var counts = {};
  scope.forEach(function(it){ counts[it.cat] = (counts[it.cat] || 0) + 1; });

  var valid = state.cat === 'all' || state.cat === 'none' || !!counts[state.cat];
  if (!valid) state.cat = 'all';

  chipsEl.innerHTML = '';
  chipsEl.appendChild(chipBtn('전체', scope.length, 'all', state.cat === 'all'));
  d.cats.forEach(function(c){
    var n = counts[c.id] || 0;
    if (!n && state.cat !== c.id) return;
    chipsEl.appendChild(chipBtn(c.name, n, c.id, state.cat === c.id));
  });
  if (counts['none']) chipsEl.appendChild(chipBtn('미분류', counts['none'], 'none', state.cat === 'none'));
}
function chipBtn(label, n, key, on){
  var b = document.createElement('button');
  b.type = 'button';
  b.className = 'chip' + (on ? ' on' : '');
  b.dataset.cat = key;
  b.setAttribute('aria-pressed', on ? 'true' : 'false');
  b.appendChild(document.createTextNode(label));
  var s = document.createElement('span');
  s.className = 'n';
  s.textContent = n;
  b.appendChild(s);
  return b;
}

/* ---------- row builders ---------- */
function tagEl(txt, cls){
  var s = document.createElement('span');
  s.className = 'tag ' + cls;
  s.textContent = txt;
  return s;
}

function makeRow(it, catName){
  var both = it.bag === 'both';
  var showBoth = both && state.tab === 'all';
  var done = rowDone(it);
  var el = document.createElement('div');
  el.className = 'row' + (done ? ' done' : '') + (it.skipped ? ' skiprow' : '');
  el.dataset.id = it.id;
  el.setAttribute('role', 'checkbox');
  el.setAttribute('aria-checked', done ? 'true' : 'false');
  el.setAttribute('tabindex', '0');
  el.setAttribute('aria-label', it.name + (done ? ', 완료' : ', 미완료'));

  var chk = document.createElement('span');
  chk.className = 'chk';
  chk.innerHTML = CHECK_SVG;
  el.appendChild(chk);

  var main = document.createElement('div');
  main.className = 'main';

  var line = document.createElement('div');
  line.className = 'line';
  var nm = document.createElement('span');
  nm.className = 'nm';
  nm.textContent = it.name;
  line.appendChild(nm);
  if (essOf(it)) line.appendChild(tagEl('필수','ess'));
  if (dayOf(it)) line.appendChild(tagEl('당일','day'));
  if (it.skipped) line.appendChild(tagEl('필요 없음','skip'));
  main.appendChild(line);

  if (it.buy || it.note){
    var meta = document.createElement('div');
    meta.className = 'meta';
    if (it.buy){
      var b = document.createElement('span');
      b.className = 'buy';
      b.textContent = it.buy;
      meta.appendChild(b);
    }
    if (it.note){
      if (it.buy) meta.appendChild(document.createTextNode(' · '));
      meta.appendChild(document.createTextNode(it.note));
    }
    main.appendChild(meta);
  }

  if (showBoth){
    var locs = document.createElement('div');
    locs.className = 'locs';
    [['cabin','기내'],['checked','위탁']].forEach(function(p){
      var on = locDone(it, p[0]);
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'loc' + (on ? ' on' : '');
      b.dataset.loc = p[0];
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      b.innerHTML = CHECK_SVG + '<span>' + p[1] + '</span>';
      locs.appendChild(b);
    });
    main.appendChild(locs);
  }
  el.appendChild(main);

  var side = document.createElement('div');
  side.className = 'side';
  if (it.skipped){
    var rb = document.createElement('button');
    rb.type = 'button';
    rb.className = 'restore';
    rb.dataset.act = 'restore';
    rb.textContent = '되살리기';
    side.appendChild(rb);
  } else {
    var q = qtyOf(it.id);
    if (q > 1){
      var qb = document.createElement('button');
      qb.type = 'button';
      qb.className = 'qty';
      qb.dataset.act = 'qty';
      qb.textContent = '×' + q;
      qb.setAttribute('aria-label', '수량 ' + q + '개, 바꾸기');
      side.appendChild(qb);
    }
  }
  var more = document.createElement('button');
  more.type = 'button';
  more.className = 'more';
  more.dataset.act = 'more';
  more.setAttribute('aria-label', it.name + ' 메뉴');
  more.textContent = '⋯';
  side.appendChild(more);
  el.appendChild(side);

  return el;
}

function makeTodoRow(t, groupName){
  var done = tDone(t.id, t.from);
  var el = document.createElement('div');
  el.className = 'row' + (done ? ' done' : '');
  el.dataset.tid = t.id;
  el.setAttribute('role', 'checkbox');
  el.setAttribute('aria-checked', done ? 'true' : 'false');
  el.setAttribute('tabindex', '0');
  el.setAttribute('aria-label', t.name + (done ? ', 완료' : ', 미완료'));

  var chk = document.createElement('span');
  chk.className = 'chk';
  chk.innerHTML = CHECK_SVG;
  el.appendChild(chk);

  var main = document.createElement('div');
  main.className = 'main';

  var line = document.createElement('div');
  line.className = 'line';
  var nm = document.createElement('span');
  nm.className = 'nm';
  nm.textContent = t.name;
  line.appendChild(nm);
  if (t.skipped) line.appendChild(tagEl('필요 없음','skip'));
  main.appendChild(line);

  var metaBits = [];
  var when = fmtDt(t.dt);
  if (when) metaBits.push(when);
  if (t.note) metaBits.push(t.note);
  if (metaBits.length){
    var meta = document.createElement('div');
    meta.className = 'meta';
    if (when){
      var w = document.createElement('span');
      w.className = 'when';
      w.textContent = when;
      meta.appendChild(w);
      if (t.note) meta.appendChild(document.createTextNode(' · '));
    }
    if (t.note) meta.appendChild(document.createTextNode(t.note));
    main.appendChild(meta);
  }
  el.appendChild(main);

  var side = document.createElement('div');
  side.className = 'side';
  if (t.skipped){
    var rb = document.createElement('button');
    rb.type = 'button';
    rb.className = 'restore';
    rb.dataset.tact = 'restore';
    rb.textContent = '되살리기';
    side.appendChild(rb);
  }
  var more = document.createElement('button');
  more.type = 'button';
  more.className = 'more';
  more.dataset.tact = 'more';
  more.setAttribute('aria-label', t.name + ' 메뉴');
  more.textContent = '⋯';
  side.appendChild(more);
  el.appendChild(side);

  return el;
}

function fmtDt(dt){
  if (!dt) return '';
  var m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/.exec(dt);
  if (!m) return dt;
  var wd = ['일','월','화','수','목','금','토'][new Date(+m[1], +m[2]-1, +m[3]).getDay()];
  var s = (+m[2]) + '/' + (+m[3]) + '(' + wd + ')';
  if (m[4]) s += ' ' + m[4] + ':' + m[5];
  return s;
}

/* ---------- folds ---------- */
function foldOpen(key){ return SS.getItem('prep_fold_' + key) === '1'; }
function setFold(key, on){ SS.setItem('prep_fold_' + key, on ? '1' : '0'); }

function makeFold(key, label, n, rows){
  var sec = document.createElement('section');
  sec.className = 'fold' + (foldOpen(key) ? ' open' : '');
  var h = document.createElement('button');
  h.type = 'button';
  h.className = 'fold-h';
  h.dataset.fold = key;
  h.setAttribute('aria-expanded', foldOpen(key) ? 'true' : 'false');
  var chev = document.createElement('span');
  chev.className = 'chev';
  chev.textContent = '▶';
  h.appendChild(chev);
  h.appendChild(document.createTextNode(label));
  var c = document.createElement('span');
  c.className = 'cnt';
  c.textContent = n;
  h.appendChild(c);
  sec.appendChild(h);

  var body = document.createElement('div');
  body.className = 'fold-body';
  body.hidden = !foldOpen(key);
  rows.forEach(function(r){ body.appendChild(r); });
  sec.appendChild(body);
  return sec;
}

/* ---------- render: pack ---------- */
function renderPack(d){
  var items = d.items.filter(function(it){ return !it.deleted; });
  var active = items.filter(function(it){ return !it.skipped; });
  var skipped = items.filter(function(it){ return it.skipped; });
  var inTab = function(it){ return state.tab === 'all' || it.bag === state.tab || it.bag === 'both'; };
  var scope = active.filter(inTab);
  var skipScope = skipped.filter(inTab);
  var match = function(it){ return state.cat === 'all' || it.cat === state.cat; };
  var shown = scope.filter(match);
  var skShown = skipScope.filter(match);

  var doneTotal = scope.filter(rowDone).length;
  paintProgress(doneTotal, scope.length);

  listEl.innerHTML = '';
  emptyEl.hidden = true;

  var leftArr = shown.filter(function(it){ return !rowDone(it); });
  var doneArr = shown.filter(rowDone);

  var catOrder = {};
  d.cats.forEach(function(c,i){ catOrder[c.id] = i; });
  var orderIdx = {};
  ITEMS.forEach(function(it,i){ orderIdx[it.id] = i; });

  if (state.cat === 'all'){
    var names = {};
    d.cats.forEach(function(c){ names[c.id] = c.name; });
    names['none'] = '미분류';
    var seq = d.cats.map(function(c){ return c.id; }).concat(['none']);
    seq.forEach(function(cid){
      var arr = leftArr.filter(function(it){ return it.cat === cid; });
      if (!arr.length) return;
      var grp = document.createElement('div');
      grp.className = 'grp';
      var h = document.createElement('div');
      h.className = 'cat-h';
      var b = document.createElement('b');
      b.textContent = names[cid] || '미분류';
      var n = document.createElement('span');
      n.className = 'n';
      n.textContent = arr.length;
      h.appendChild(b); h.appendChild(n);
      grp.appendChild(h);
      var rows = document.createElement('div');
      rows.className = 'rows';
      arr.forEach(function(it){ rows.appendChild(makeRow(it, names[it.cat])); });
      grp.appendChild(rows);
      listEl.appendChild(grp);
    });
  } else {
    if (leftArr.length){
      var rows2 = document.createElement('div');
      rows2.className = 'rows';
      rows2.style.marginTop = '8px';
      leftArr.forEach(function(it){ rows2.appendChild(makeRow(it, '')); });
      listEl.appendChild(rows2);
    }
  }

  if (doneArr.length) listEl.appendChild(makeFold('done', '완료', doneArr.length, doneArr.map(function(it){ return makeRow(it, ''); })));
  if (skShown.length) listEl.appendChild(makeFold('skip', '필요 없음', skShown.length, skShown.map(function(it){ return makeRow(it, ''); })));

  if (!scope.length && !skipScope.length){
    emptyEl.hidden = false;
    $('emptyMsg').textContent = '이곳에 준비물이 없어요.';
    $('emptySub').textContent = '아래 ＋ 준비물 추가로 담을 수 있어요.';
  } else if (!shown.length && !skShown.length){
    emptyEl.hidden = false;
    $('emptyMsg').textContent = state.cat === 'all' ? '이 탭에 준비물이 없어요.' : '이 카테고리에 준비물이 없어요.';
    $('emptySub').textContent = '';
  }

  $('live').textContent = '준비물 ' + scope.length + '개 중 ' + doneTotal + '개 완료';
}

/* ---------- render: todo ---------- */
function renderTodo(){
  var all = getTodos();
  var group = all.filter(function(t){ return t.g === state.todoTab; });
  var scopeLeft = group.filter(function(t){ return !t.skipped && !tDone(t.id, t.from); });
  var scopeDone = group.filter(function(t){ return !t.skipped && tDone(t.id, t.from); });
  var scopeSkip = group.filter(function(t){ return t.skipped; });

  /* 진행률은 지금 보고 있는 시점 탭 기준으로 센다(준비물 탭과 같은 규칙). */
  var liveGroup = group.filter(function(t){ return !t.skipped; }).length;
  var doneGroup = scopeDone.length;
  paintProgress(doneGroup, liveGroup);

  listEl.innerHTML = '';
  emptyEl.hidden = true;

  if (scopeLeft.length){
    var rows = document.createElement('div');
    rows.className = 'rows';
    rows.style.marginTop = '8px';
    scopeLeft.forEach(function(t){ rows.appendChild(makeTodoRow(t)); });
    listEl.appendChild(rows);
  }
  if (scopeDone.length) listEl.appendChild(makeFold('td_done', '완료', scopeDone.length, scopeDone.map(function(t){ return makeTodoRow(t); })));
  if (scopeSkip.length) listEl.appendChild(makeFold('td_skip', '필요 없음', scopeSkip.length, scopeSkip.map(function(t){ return makeTodoRow(t); })));

  if (!group.length){
    emptyEl.hidden = false;
    $('emptyMsg').textContent = '이 시점에 할 일이 없어요.';
    $('emptySub').textContent = '';
  }

  $('live').textContent = '할 일 ' + liveGroup + '개 중 ' + doneGroup + '개 완료';
}

function render(){
  var d = buildData();
  paintNav(d);
  if (state.view === 'pack') renderPack(d);
  else renderTodo();
  paintDay();
}

/* ---------- toggles ---------- */
function findItem(id){
  var d = buildData();
  for (var i = 0; i < d.items.length; i++){ if (d.items[i].id === id) return d.items[i]; }
  return null;
}
function togglePack(it){
  if (it.bag === 'both'){
    if (state.tab === 'cabin'){ setLoc(it, 'cabin', !locDone(it,'cabin')); }
    else if (state.tab === 'checked'){ setLoc(it, 'checked', !locDone(it,'checked')); }
    else {
      var on = !(locDone(it,'cabin') && locDone(it,'checked'));
      setLoc(it, 'cabin', on);
      setLoc(it, 'checked', on);
    }
  } else {
    setDone1(it, !done1(it));
  }
  render();
}

/* ---------- list events ---------- */
listEl.addEventListener('click', function(e){
  var foldBtn = e.target.closest('.fold-h');
  if (foldBtn){
    var k = foldBtn.dataset.fold;
    setFold(k, !foldOpen(k));
    render();
    return;
  }

  var tRow = e.target.closest('.row[data-tid]');
  if (tRow){
    var tid = tRow.dataset.tid;
    if (e.target.closest('[data-tact="restore"]')){
      e.preventDefault(); e.stopPropagation();
      rem('pack_t_skip_' + tid);
      render();
      toast('다시 목록에 넣었어요', false);
      return;
    }
    if (e.target.closest('[data-tact="more"]')){
      e.preventDefault(); e.stopPropagation();
      openTodoMore(tid);
      return;
    }
    var todo = null;
    var arr = getTodos();
    for (var i = 0; i < arr.length; i++){ if (arr[i].id === tid){ todo = arr[i]; break; } }
    if (!todo || todo.skipped) return;
    var on = !tDone(tid, todo.from);
    set('pack_t_done_' + tid, on ? '1' : '0');
    render();
    return;
  }

  var row = e.target.closest('.row[data-id]');
  if (!row) return;
  var id = row.dataset.id;

  var locBtn = e.target.closest('.loc');
  if (locBtn){
    e.preventDefault(); e.stopPropagation();
    var it0 = findItem(id);
    if (!it0) return;
    setLoc(it0, locBtn.dataset.loc, !locDone(it0, locBtn.dataset.loc));
    render();
    return;
  }
  if (e.target.closest('[data-act="restore"]')){
    e.preventDefault(); e.stopPropagation();
    rem('pack_skip_' + id);
    render();
    toast('다시 목록에 넣었어요', false);
    return;
  }
  if (e.target.closest('[data-act="qty"]')){
    e.preventDefault(); e.stopPropagation();
    openQty(id);
    return;
  }
  if (e.target.closest('[data-act="more"]')){
    e.preventDefault(); e.stopPropagation();
    openMore(id);
    return;
  }
  var it = findItem(id);
  if (!it || it.skipped) return;
  togglePack(it);
});

listEl.addEventListener('keydown', function(e){
  if (e.key !== ' ' && e.key !== 'Enter' && e.key !== 'Spacebar') return;
  if (e.target.closest('button')) return;
  var row = e.target.closest('.row');
  if (!row) return;
  e.preventDefault();
  if (row.dataset.tid){
    var arr = getTodos(), todo = null;
    for (var i = 0; i < arr.length; i++){ if (arr[i].id === row.dataset.tid){ todo = arr[i]; break; } }
    if (!todo || todo.skipped) return;
    set('pack_t_done_' + todo.id, tDone(todo.id, todo.from) ? '0' : '1');
    render();
    return;
  }
  var it = findItem(row.dataset.id);
  if (!it || it.skipped) return;
  togglePack(it);
});

/* ---------- nav events ---------- */
$('tabPack').addEventListener('click', function(){
  if (state.view === 'pack') return;
  state.view = 'pack';
  SS.setItem('prep_view', 'pack');
  render();
  window.scrollTo(0, 0);
});
$('tabTodo').addEventListener('click', function(){
  if (state.view === 'todo') return;
  state.view = 'todo';
  SS.setItem('prep_view', 'todo');
  render();
  window.scrollTo(0, 0);
});
$('subPack').addEventListener('click', function(e){
  var b = e.target.closest('.sub');
  if (!b) return;
  state.tab = b.dataset.tab;
  SS.setItem('prep_tab', state.tab);
  render();
});
$('subTodo').addEventListener('click', function(e){
  var b = e.target.closest('.sub');
  if (!b) return;
  state.todoTab = b.dataset.g;
  SS.setItem('prep_todo_tab', state.todoTab);
  render();
});
chipsEl.addEventListener('click', function(e){
  var b = e.target.closest('.chip');
  if (!b) return;
  state.cat = b.dataset.cat;
  SS.setItem('prep_cat', state.cat);
  render();
});

/* ---------- pack sheet ---------- */
function paintPkChips(cats){
  var wrap = $('pkCat');
  wrap.innerHTML = '';
  cats.forEach(function(c){
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'cbtn' + (state.pkCat === c.id ? ' on' : '');
    b.dataset.cat = c.id;
    b.textContent = c.name;
    wrap.appendChild(b);
  });
  var nb = document.createElement('button');
  nb.type = 'button';
  nb.className = 'cbtn dash' + (state.pkCat === '__new' ? ' on' : '');
  nb.dataset.cat = '__new';
  nb.textContent = '＋ 새 카테고리';
  wrap.appendChild(nb);
  $('pkNewWrap').hidden = state.pkCat !== '__new';

  Array.prototype.forEach.call($('pkBag').children, function(b){
    var on = b.dataset.bag === state.pkBag;
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
  $('pkQty').textContent = state.pkQtyV;
  $('pkEss').classList.toggle('on', state.pkEss);
  $('pkEss').setAttribute('aria-pressed', state.pkEss ? 'true' : 'false');
  $('pkDay').classList.toggle('on', state.pkDay);
  $('pkDay').setAttribute('aria-pressed', state.pkDay ? 'true' : 'false');
}

function openPackSheet(mode, it){
  state.pkMode = mode;
  state.pkId = it ? it.id : null;
  state.pkBag = it ? normBag(it.bag) : normBag(SS.getItem('prep_add_bag') || 'checked');
  state.pkQtyV = it ? qtyOf(it.id) : 1;
  state.pkEss = it ? essOf(it) : false;
  state.pkDay = it ? dayOf(it) : false;

  var cats = buildData().cats;
  var cid = it ? it.cat : (SS.getItem('prep_add_cat') || '');
  if (cid && cid !== 'none' && !cats.some(function(c){ return c.id === cid; })) cid = '';
  state.pkCat = cid || null;

  $('pkTitle').textContent = mode === 'edit' ? '준비물 수정' : '준비물 추가';
  $('pkSave').textContent = mode === 'edit' ? '저장' : '추가';
  $('pkName').value = it ? it.name : '';
  $('pkNote').value = it ? (it.note || '') : '';
  $('pkBuy').value = it ? (it.buy || '') : '';
  $('pkNewCat').value = '';
  $('pkErr').classList.remove('show');
  paintPkChips(cats);

  openModal(pkModal);
  setTimeout(function(){ try{ $('pkName').focus(); }catch(e){} }, 160);
}

$('pkCat').addEventListener('click', function(e){
  var b = e.target.closest('.cbtn');
  if (!b) return;
  state.pkCat = (state.pkCat === b.dataset.cat) ? null : b.dataset.cat;
  if (state.pkCat !== '__new') $('pkNewCat').value = '';
  paintPkChips(buildData().cats);
  if (state.pkCat === '__new') setTimeout(function(){ try{ $('pkNewCat').focus(); }catch(e){} }, 40);
});
$('pkBag').addEventListener('click', function(e){
  var b = e.target.closest('.cbtn');
  if (!b) return;
  state.pkBag = normBag(b.dataset.bag);
  SS.setItem('prep_add_bag', state.pkBag);
  paintPkChips(buildData().cats);
});
$('pkMinus').addEventListener('click', function(){
  if (state.pkQtyV > 1) state.pkQtyV--;
  $('pkQty').textContent = state.pkQtyV;
});
$('pkPlus').addEventListener('click', function(){
  if (state.pkQtyV < 99) state.pkQtyV++;
  $('pkQty').textContent = state.pkQtyV;
});
$('pkEss').addEventListener('click', function(){
  state.pkEss = !state.pkEss;
  paintPkChips(buildData().cats);
});
$('pkDay').addEventListener('click', function(){
  state.pkDay = !state.pkDay;
  paintPkChips(buildData().cats);
});
$('pkName').addEventListener('input', function(){ $('pkErr').classList.remove('show'); });

function addCategory(name){
  var nm = String(name || '').trim().replace(/\s+/g,' ').slice(0, 14);
  if (!nm) return '';
  var cats = getCats();
  for (var i = 0; i < cats.length; i++){
    if (normName(cats[i].name) === normName(nm)) return cats[i].id;
  }
  var id = 'u' + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36);
  cats.push({id:id, name:nm});
  setCats(cats);
  return id;
}

$('pkSave').addEventListener('click', function(){
  var name = $('pkName').value.trim().replace(/\s+/g,' ');
  if (!name){
    $('pkErr').classList.add('show');
    try{ $('pkName').focus(); }catch(e){}
    return;
  }
  name = name.slice(0, 40);

  var cats = getCats();
  var cat = state.pkCat;
  if (cat === '__new'){
    var newName = $('pkNewCat').value.trim().replace(/\s+/g,' ');
    if (!newName){
      state.pkCat = '__new';
      try{ $('pkNewCat').focus(); }catch(e){}
      toast('새 카테고리 이름을 적어 주세요', false);
      return;
    }
    cat = addCategory(newName);
    cats = getCats();
  }
  if (cat && cat !== 'none' && !cats.some(function(c){ return c.id === cat; })) cat = '';
  if (!cat) cat = 'none';

  var note = $('pkNote').value.trim().replace(/\s+/g,' ').slice(0, 80);
  var buy  = $('pkBuy').value.trim().replace(/\s+/g,' ').slice(0, 30);

  if (state.pkMode === 'add'){
    var arr = getCustom();
    var id = 'c' + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36);
    arr.push({id:id, name:name, group:cat, note:note, buy:buy, bag:state.pkBag});
    setCustom(arr);
    if (state.pkQtyV > 1) set('pack_qty_' + id, String(state.pkQtyV));
    set('pack_ess_' + id, state.pkEss ? '1' : '0');
    set('pack_day_' + id, state.pkDay ? '1' : '0');
    SS.setItem('prep_add_cat', cat === 'none' ? '' : cat);
    closeModal(pkModal);
    state.cat = 'all';
    SS.setItem('prep_cat', 'all');
    if (state.tab !== 'all' && state.pkBag !== 'both' && state.pkBag !== state.tab){
      state.tab = 'all';
      SS.setItem('prep_tab', 'all');
    }
    render();
    toast('추가했어요', false);
    return;
  }

  var target = findItem(state.pkId);
  if (!target){ closeModal(pkModal); render(); return; }

  if (target.custom){
    var cs = getCustom();
    for (var j = 0; j < cs.length; j++){
      if (cs[j].id !== target.id) continue;
      cs[j].name = name;
      cs[j].bag = state.pkBag;
      cs[j].note = note;
      cs[j].buy = buy;
      if (cat === 'none'){ delete cs[j].group; delete cs[j].groupName; }
      else { cs[j].group = cat; delete cs[j].groupName; }
      break;
    }
    setCustom(cs);
  } else {
    var edits = getEdits();
    var e = edits[target.id];
    if (!e || typeof e !== 'object') e = {};
    e.name = name;
    e.note = note;
    e.buy = buy;
    e.cat = cat;
    e.bag = state.pkBag;
    delete e.catName;
    edits[target.id] = e;
    setEdits(edits);
  }
  set('pack_qty_' + target.id, String(state.pkQtyV));
  set('pack_ess_' + target.id, state.pkEss ? '1' : '0');
  set('pack_day_' + target.id, state.pkDay ? '1' : '0');

  closeModal(pkModal);
  if (state.tab !== 'all' && state.pkBag !== 'both' && state.pkBag !== state.tab){
    state.tab = 'all';
    SS.setItem('prep_tab', 'all');
  }
  render();
  toast('수정했어요', false);
});

/* ---------- todo sheet ---------- */
function paintTdChips(){
  Array.prototype.forEach.call($('tdGroup').children, function(b){
    var on = b.dataset.g === state.tdG;
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
}
$('tdGroup').addEventListener('click', function(e){
  var b = e.target.closest('.cbtn');
  if (!b) return;
  state.tdG = b.dataset.g;
  paintTdChips();
});

function openTodoSheet(mode, t){
  state.tdMode = mode;
  state.tdId = t ? t.id : null;
  state.tdG = t ? mapG(t.g) : state.todoTab;
  $('tdTitle').textContent = mode === 'edit' ? '할 일 수정' : '할 일 추가';
  $('tdSave').textContent = mode === 'edit' ? '저장' : '추가';
  $('tdName').value = t ? t.name : '';
  $('tdNote').value = t ? (t.note || '') : '';
  var dt = t ? (t.dt || '') : '';
  $('tdDate').value = dt ? dt.slice(0,10) : '';
  $('tdTime').value = (dt && dt.length >= 16) ? dt.slice(11,16) : '';
  $('tdErr').classList.remove('show');
  paintTdChips();
  openModal(tdModal);
  setTimeout(function(){ try{ $('tdName').focus(); }catch(e){} }, 150);
}

$('tdName').addEventListener('input', function(){ $('tdErr').classList.remove('show'); });

function readDt(){
  var d = $('tdDate').value;
  var t = $('tdTime').value;
  if (!d) return '';
  return t ? d + 'T' + t : d;
}

$('tdSave').addEventListener('click', function(){
  var name = $('tdName').value.trim().replace(/\s+/g,' ');
  if (!name){
    $('tdErr').classList.add('show');
    try{ $('tdName').focus(); }catch(e){}
    return;
  }
  name = name.slice(0, 40);
  var note = $('tdNote').value.trim().replace(/\s+/g,' ').slice(0, 80);
  var dt = readDt();

  if (state.tdMode === 'add'){
    var arr = getTCustom();
    arr.push({id:'t' + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36), name:name, note:note, g:state.tdG, dt:dt});
    setTCustom(arr);
    state.todoTab = state.tdG;
    SS.setItem('prep_todo_tab', state.todoTab);
    closeModal(tdModal);
    render();
    toast('추가했어요', false);
    return;
  }

  var id = state.tdId;
  var cs = getTCustom();
  var hit = false;
  for (var i = 0; i < cs.length; i++){
    if (cs[i].id !== id) continue;
    cs[i].name = name;
    cs[i].note = note;
    cs[i].g = state.tdG;
    cs[i].dt = dt;
    hit = true;
    break;
  }
  if (hit){
    setTCustom(cs);
  } else {
    var edits = getTEdits();
    edits[id] = {name:name, note:note, g:state.tdG, dt:dt};
    setTEdits(edits);
  }
  state.todoTab = state.tdG;
  SS.setItem('prep_todo_tab', state.todoTab);
  closeModal(tdModal);
  render();
  toast('수정했어요', false);
});

/* ---------- add button ---------- */
$('addBtn').addEventListener('click', function(){
  if (state.view === 'todo') openTodoSheet('add', null);
  else openPackSheet('add', null);
});

/* ---------- more sheet ---------- */
function actBtn(label, icon, cls, fn){
  var b = document.createElement('button');
  b.type = 'button';
  b.className = 'act ' + cls;
  if (icon) b.innerHTML = icon;
  var sp = document.createElement('span');
  sp.textContent = label;
  b.appendChild(sp);
  b.addEventListener('click', fn);
  return b;
}

function openMore(id){
  var it = findItem(id);
  if (!it) return;
  state.moreId = id;
  $('moreTitle').textContent = it.name;
  var body = $('moreBody');
  body.innerHTML = '';

  body.appendChild(actBtn('수정', EDIT_SVG, '', function(){
    closeModal(moreModal);
    openPackSheet('edit', it);
  }));
  if (!it.skipped){
    body.appendChild(actBtn('수량 바꾸기', QTY_SVG, '', function(){
      closeModal(moreModal);
      openQty(id);
    }));
    body.appendChild(actBtn(essOf(it) ? '필수 해제' : '필수 표시', '', '', function(){
      set('pack_ess_' + id, essOf(it) ? '0' : '1');
      closeModal(moreModal);
      render();
    }));
    body.appendChild(actBtn(dayOf(it) ? '당일 챙김 해제' : '당일 챙김 표시', '', '', function(){
      set('pack_day_' + id, dayOf(it) ? '0' : '1');
      closeModal(moreModal);
      render();
    }));
    body.appendChild(actBtn('필요 없음 처리', SKIP_SVG, '', function(){
      set('pack_skip_' + id, '1');
      closeModal(moreModal);
      render();
      undoAction = function(){ rem('pack_skip_' + id); render(); };
      toast('필요 없음으로 뺐어요', true);
    }));
  } else {
    body.appendChild(actBtn('다시 챙기기', RESTORE_SVG, 'ok', function(){
      rem('pack_skip_' + id);
      closeModal(moreModal);
      render();
      toast('다시 목록에 넣었어요', false);
    }));
  }
  body.appendChild(actBtn('삭제', TRASH_SVG, 'danger', function(){
    closeModal(moreModal);
    confirmSheet('‘' + it.name + '’를 삭제할까요?', '목록에서 완전히 빠져요.', function(){
      if (it.custom){
        var arr = getCustom();
        var idx = -1;
        for (var i = 0; i < arr.length; i++){ if (arr[i].id === id){ idx = i; break; } }
        if (idx >= 0){
          var rec = arr[idx];
          arr.splice(idx, 1);
          setCustom(arr);
          undoAction = function(){
            var a = getCustom();
            a.splice(Math.min(idx, a.length), 0, rec);
            setCustom(a);
            render();
          };
        }
      } else {
        set('pack_del_' + id, '1');
        undoAction = function(){ rem('pack_del_' + id); render(); };
      }
      render();
      toast('삭제했어요', true);
    });
  }));

  openModal(moreModal);
}

function openTodoMore(id){
  var list = getTodos();
  var t = null;
  for (var i = 0; i < list.length; i++){ if (list[i].id === id){ t = list[i]; break; } }
  if (!t) return;
  state.moreId = id;
  $('moreTitle').textContent = t.name;
  var body = $('moreBody');
  body.innerHTML = '';

  body.appendChild(actBtn('수정', EDIT_SVG, '', function(){
    closeModal(moreModal);
    openTodoSheet('edit', t);
  }));

  if (!t.skipped){
    body.appendChild(actBtn('필요 없음 처리', SKIP_SVG, '', function(){
      set('pack_t_skip_' + id, '1');
      closeModal(moreModal);
      render();
      undoAction = function(){ rem('pack_t_skip_' + id); render(); };
      toast('필요 없음으로 뺐어요', true);
    }));
  } else {
    body.appendChild(actBtn('다시 하기', RESTORE_SVG, 'ok', function(){
      rem('pack_t_skip_' + id);
      closeModal(moreModal);
      render();
      toast('다시 목록에 넣었어요', false);
    }));
  }

  body.appendChild(actBtn('삭제', TRASH_SVG, 'danger', function(){
    closeModal(moreModal);
    confirmSheet('‘' + t.name + '’를 삭제할까요?', '목록에서 완전히 빠져요.', function(){
      if (t.custom){
        var arr = getTCustom();
        var idx = -1;
        for (var i = 0; i < arr.length; i++){ if (arr[i].id === id){ idx = i; break; } }
        if (idx >= 0){
          var rec = arr[idx];
          arr.splice(idx, 1);
          setTCustom(arr);
          undoAction = function(){
            var a = getTCustom();
            a.splice(Math.min(idx, a.length), 0, rec);
            setTCustom(a);
            render();
          };
        }
      } else {
        set('pack_t_hide_' + id, '1');
        undoAction = function(){ rem('pack_t_hide_' + id); render(); };
      }
      render();
      toast('삭제했어요', true);
    });
  }));

  openModal(moreModal);
}

/* ---------- confirm ---------- */
function confirmSheet(title, body, fn, okLabel){
  $('cfTitle').textContent = title;
  $('cfBody').textContent = body;
  $('cfOk').textContent = okLabel || '삭제';
  $('cfOk').className = okLabel ? 'btn primary' : 'btn danger';
  state.cfFn = fn;
  openModal(cfModal);
}
$('cfOk').addEventListener('click', function(){
  var fn = state.cfFn;
  state.cfFn = null;
  closeModal(cfModal);
  if (fn) fn();
});

/* ---------- qty ---------- */
function openQty(id){
  var it = findItem(id);
  if (!it) return;
  state.qtyId = id;
  state.qtyV = qtyOf(id);
  $('qtyName').textContent = it.name;
  $('qVal').textContent = state.qtyV;
  openModal(qtyModal);
}
$('qMinus').addEventListener('click', function(){
  if (state.qtyV > 1) state.qtyV--;
  $('qVal').textContent = state.qtyV;
});
$('qPlus').addEventListener('click', function(){
  if (state.qtyV < 99) state.qtyV++;
  $('qVal').textContent = state.qtyV;
});
$('qSave').addEventListener('click', function(){
  if (state.qtyId) set('pack_qty_' + state.qtyId, String(state.qtyV));
  closeModal(qtyModal);
  render();
});

/* ---------- settings / categories ---------- */
function countByCat(items){
  var c = {};
  items.forEach(function(it){ if (!it.deleted && !it.skipped) c[it.cat] = (c[it.cat] || 0) + 1; });
  return c;
}

function renderSettings(){
  var d = buildData();
  var counts = countByCat(d.items);
  var body = $('setBody');
  body.innerHTML = '';

  d.cats.forEach(function(c){ body.appendChild(setRow(c, counts[c.id] || 0, false)); });
  if (counts['none']) body.appendChild(setRow({id:'none', name:'미분류'}, counts['none'], true));

  var add = document.createElement('div');
  add.className = 'set-add';
  var inp = document.createElement('input');
  inp.type = 'text';
  inp.maxLength = 14;
  inp.placeholder = '새 카테고리 이름';
  inp.autocomplete = 'off';
  var btn = document.createElement('button');
  btn.type = 'button';
  btn.textContent = '추가';
  btn.addEventListener('click', function(){
    var nm = inp.value.trim();
    if (!nm){ try{ inp.focus(); }catch(e){} return; }
    addCategory(nm);
    renderSettings();
    render();
  });
  add.appendChild(inp);
  add.appendChild(btn);
  body.appendChild(add);

  /* 데이터 백업 · 복원 */
  var secB = document.createElement('div');
  secB.className = 'set-sec';
  var lb = document.createElement('div');
  lb.className = 'set-lb';
  lb.textContent = '데이터 백업 · 복원';
  secB.appendChild(lb);
  var autoAt = autoBackupStamp();
  var note = document.createElement('p');
  note.className = 'set-note';
  note.textContent = autoAt ? ('자동 백업 ' + autoAt + ' · 앱을 고치기 전 상태를 한 번 저장해 둔 것') : '아직 자동 백업이 없어요.';
  secB.appendChild(note);

  var rowA = document.createElement('div');
  rowA.className = 'set-btns';
  rowA.appendChild(setBtnEl('백업 파일 저장', exportBackup));
  rowA.appendChild(setBtnEl('복사', copyBackup));
  secB.appendChild(rowA);

  var rowB = document.createElement('div');
  rowB.className = 'set-btns';
  rowB.appendChild(setBtnEl('백업 불러오기', function(){ $('bakFile').click(); }));
  if (autoAt) rowB.appendChild(setBtnEl('자동 백업로 되돌리기', function(){ askRestore(autoBackupKeys(), '자동 백업 ' + autoAt); }));
  secB.appendChild(rowB);
  body.appendChild(secB);

  var foot = document.createElement('div');
  foot.className = 'set-foot';
  var rb = document.createElement('button');
  rb.type = 'button';
  rb.textContent = '체크 초기화';
  rb.addEventListener('click', function(){
    var doneN = 0;
    for (var i = 0; i < LS.length; i++){
      var k = LS.key(i);
      if (!k) continue;
      if ((k.indexOf('pack_done_') === 0 || k.indexOf('pack_t_done_') === 0) && LS.getItem(k) === '1') doneN++;
    }
    confirmSheet('체크를 초기화할까요?', '완료 표시 ' + doneN + '개를 지워요. 목록과 메모는 그대로예요.', function(){
      var kill = [];
      for (var j = 0; j < LS.length; j++){
        var k2 = LS.key(j);
        if (k2 && (k2.indexOf('pack_done_') === 0 || k2.indexOf('pack_t_done_') === 0)) kill.push(k2);
      }
      kill.forEach(function(k3){ rem(k3); });
      closeModal(setModal);
      render();
      toast('체크를 초기화했어요', false);
    });
  });
  foot.appendChild(rb);
  body.appendChild(foot);
}

function setRow(c, n, locked){
  var row = document.createElement('div');
  row.className = 'set-row';

  var nm = document.createElement('span');
  nm.className = 'nm2';
  nm.textContent = c.name;
  row.appendChild(nm);

  var ct = document.createElement('span');
  ct.className = 'ct';
  ct.textContent = n;
  row.appendChild(ct);

  if (!locked){
    var rn = document.createElement('button');
    rn.type = 'button';
    rn.className = 'sm';
    rn.textContent = '이름';
    rn.addEventListener('click', function(){
      row.innerHTML = '';
      var inp = document.createElement('input');
      inp.type = 'text';
      inp.maxLength = 14;
      inp.value = c.name;
      inp.autocomplete = 'off';
      var ok = document.createElement('button');
      ok.type = 'button';
      ok.className = 'sm';
      ok.textContent = '저장';
      var cancel = document.createElement('button');
      cancel.type = 'button';
      cancel.className = 'sm';
      cancel.style.color = 'var(--muted)';
      cancel.textContent = '취소';
      function save(){
        var v = inp.value.trim().replace(/\s+/g,' ');
        if (!v) return;
        var cats = getCats();
        for (var i = 0; i < cats.length; i++){ if (cats[i].id === c.id) cats[i].name = v; }
        setCats(cats);
        renderSettings();
        render();
      }
      ok.addEventListener('click', save);
      cancel.addEventListener('click', renderSettings);
      inp.addEventListener('keydown', function(e){ if (e.key === 'Enter'){ e.preventDefault(); save(); } });
      row.appendChild(inp);
      row.appendChild(ok);
      row.appendChild(cancel);
      try{ inp.focus(); inp.select(); }catch(e){}
    });
    row.appendChild(rn);

    var rm = document.createElement('button');
    rm.type = 'button';
    rm.className = 'sm rm';
    rm.textContent = '삭제';
    rm.addEventListener('click', function(){ askDeleteCat(c); });
    row.appendChild(rm);
  }
  return row;
}

function askDeleteCat(c){
  var dd = buildData();
  var real = 0;
  dd.items.forEach(function(it){ if (!it.deleted && it.cat === c.id) real++; });
  state.cdId = c.id;
  state.cdTarget = 'none';
  $('cdTitle').textContent = '‘' + c.name + '’ 삭제';
  $('cdBody').textContent = real ? '항목 ' + real + '개를 옮길 곳을 골라 주세요.' : '빈 카테고리예요. 지워도 항목은 없어요.';

  var wrap = $('cdTargets');
  wrap.innerHTML = '';
  var cats = getCats().filter(function(x){ return x.id !== c.id; });
  var opts = cats.map(function(x){ return {id:x.id, name:x.name}; });
  opts.push({id:'none', name:'미분류'});

  function paint(){
    wrap.innerHTML = '';
    opts.forEach(function(o){
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'cbtn' + (state.cdTarget === o.id ? ' on' : '');
      b.textContent = o.name;
      b.addEventListener('click', function(){ state.cdTarget = o.id; paint(); });
      wrap.appendChild(b);
    });
  }
  paint();

  $('cdOk').onclick = function(){
    deleteCategory(c.id, state.cdTarget);
    closeModal(cdModal);
    renderSettings();
    if (state.cat === c.id) state.cat = 'all';
    render();
  };
  openModal(cdModal);
}

function deleteCategory(cid, target){
  var d = buildData();

  if (target === 'none'){
    var cs = getCustom();
    cs.forEach(function(c){ if (mapCat(c.group) === cid){ delete c.group; delete c.groupName; } });
    setCustom(cs);
  } else {
    var cs2 = getCustom();
    cs2.forEach(function(c){ if (mapCat(c.group) === cid){ c.group = target; delete c.groupName; } });
    setCustom(cs2);
  }

  var edits = getEdits();
  d.items.forEach(function(it){
    if (it.custom) return;
    if (it.cat !== cid) return;
    var e = edits[it.id];
    if (!e || typeof e !== 'object') e = {};
    e.cat = target;
    delete e.catName;
    edits[it.id] = e;
  });
  setEdits(edits);

  var cats = getCats().filter(function(c){ return c.id !== cid; });
  setCats(cats);
}

/* ---------- backup ---------- */
function snapshotKeys(){
  var keys = {}, n = 0;
  for (var i = 0; i < LS.length; i++){
    var k = LS.key(i);
    if (!k || k.indexOf('pack_') !== 0) continue;
    if (k.indexOf('pack_backup') === 0) continue;
    if (k === MIGRATE_KEY) continue;
    keys[k] = LS.getItem(k);
    n++;
  }
  return {keys:keys, count:n};
}
function ensureAutoBackup(){
  if (get('pack_backup_v1')) return;
  var snap = snapshotKeys();
  if (!snap.count) return;
  set('pack_backup_v1', JSON.stringify({
    app:'준비앱', version:3, ts:new Date().toISOString(),
    note:'자동 백업 · 데이터를 고치기 전 상태', keys:snap.keys
  }));
}
function parseBackup(raw){
  try{
    var o = JSON.parse(raw);
    if (!o || typeof o !== 'object') return null;
    return (o.keys && typeof o.keys === 'object') ? o : null;
  }catch(e){ return null; }
}
function autoBackup(){ return parseBackup(get('pack_backup_v1') || ''); }
function autoBackupKeys(){ var o = autoBackup(); return o ? o.keys : null; }
function autoBackupStamp(){ var o = autoBackup(); return o ? fmtStamp(o.ts) : ''; }
function fmtStamp(ts){
  if (!ts) return '';
  var d = new Date(ts);
  if (!d || !isFinite(d.getTime())) return '';
  function p2(n){ return (n < 10 ? '0' : '') + n; }
  return d.getFullYear() + '.' + p2(d.getMonth()+1) + '.' + p2(d.getDate()) + ' ' + p2(d.getHours()) + ':' + p2(d.getMinutes());
}
function fileStamp(){
  var d = new Date();
  function p2(n){ return (n < 10 ? '0' : '') + n; }
  return '' + d.getFullYear() + p2(d.getMonth()+1) + p2(d.getDate()) + '-' + p2(d.getHours()) + p2(d.getMinutes());
}
function exportBackup(){
  var snap = snapshotKeys();
  var text = JSON.stringify({app:'준비앱', version:3, ts:new Date().toISOString(), keys:snap.keys}, null, 2);
  try{
    var blob = new Blob([text], {type:'application/json'});
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = '준비앱-백업-' + fileStamp() + '.json';
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    setTimeout(function(){
      try{ URL.revokeObjectURL(url); }catch(e){}
      if (a.parentNode) a.parentNode.removeChild(a);
    }, 1500);
    toast('백업 파일을 만들었어요', false);
  }catch(e){
    toast('이 화면에서는 파일 저장이 안 돼요', false);
  }
}
function copyBackup(){
  var snap = snapshotKeys();
  var text = JSON.stringify({app:'준비앱', version:3, ts:new Date().toISOString(), keys:snap.keys});
  if (navigator.clipboard && navigator.clipboard.writeText){
    navigator.clipboard.writeText(text).then(function(){
      toast('백업 내용을 복사했어요', false);
    }, function(){
      toast('복사가 막혀 있어요. 파일 저장을 써 주세요', false);
    });
  } else {
    toast('복사가 막혀 있어요. 파일 저장을 써 주세요', false);
  }
}
function snapshotFromFile(o){
  if (!o || typeof o !== 'object') return null;
  var src = (o.keys && typeof o.keys === 'object' && !Array.isArray(o.keys)) ? o.keys : o;
  var keys = {}, n = 0;
  Object.keys(src).forEach(function(k){
    if (typeof k !== 'string' || k.indexOf('pack_') !== 0) return;
    if (k.indexOf('pack_backup') === 0) return;
    if (typeof src[k] !== 'string') return;
    keys[k] = src[k];
    n++;
  });
  return n ? keys : null;
}
function askRestore(keys, label){
  if (!keys || !Object.keys(keys).length){ toast('되돌릴 백업이 없어요', false); return; }
  confirmSheet('백업을 불러올까요?', '「' + label + '」 상태로 바꿔요. 지금 데이터는 자동으로 한 번 더 저장해 둬요.', function(){
    applySnapshot(keys);
  }, '불러오기');
}
function applySnapshot(keys){
  var cur = snapshotKeys();
  if (cur.count){
    set('pack_backup_last', JSON.stringify({
      app:'준비앱', version:3, ts:new Date().toISOString(),
      note:'복원 직전 자동 저장', keys:cur.keys
    }));
  }
  var kill = [];
  for (var i = 0; i < LS.length; i++){
    var k = LS.key(i);
    if (!k || k.indexOf('pack_') !== 0) continue;
    if (k.indexOf('pack_backup') === 0) continue;
    kill.push(k);
  }
  kill.forEach(function(x){ rem(x); });
  Object.keys(keys).forEach(function(x){
    if (x.indexOf('pack_') !== 0) return;
    if (x.indexOf('pack_backup') === 0) return;
    set(x, keys[x]);
  });
  migrateOnce();
  closeModal(setModal);
  if (state.cat !== 'all'){
    var ids = catIdSet();
    if (state.cat !== 'none' && !ids[state.cat]) state.cat = 'all';
  }
  render();
  toast('백업을 불러왔어요', false);
}

/* ---------- migration (한 번만) ---------- */
var SPLIT_MAP = {
  /* 예전에 한 항목으로 묶여 있던 것 → 나눠진 항목들 */
  'clothes':       ['underwear','socks','sleepwear'],
  'toiletries':    ['shampoo','conditioner','bodywash','showerball'],
  'skincare':      ['cleansing','skincare-base','sunscreen'],
  'hair-ties':     ['hair-tie','hair-clip','comb'],
  'hygiene-extra': ['cotton-swab','feminine','floss'],
  'towel':         ['towel-main','hygiene-bag'],
  'glasses-lens':  ['glasses','contacts','eye-drops'],
  'lip-hand':      ['lipbalm','handcream'],
  'meds':          ['meds-main','glucose-meter'],
  'sleep-kit':     ['earplug','neckpillow','eyemask'],
  'foldbag':       ['shopping-bag'],
  'wipes':         ['tissue'],
  'outerwear':     ['outerwear','scarf','sneakers'],
  /* 이번에 나눈 항목들 */
  'docs':          ['vouchers'],
  'insurance':     ['emergency-contacts'],
  'clinic-receipt':['clinic-prescription'],
  'charger':       ['multitap'],
  'tooth':         ['toothpaste'],
  'blister':       ['foot-patch'],
  'nametag':       ['luggage-ribbon']
};

function migrateOnce(){
  if (get(MIGRATE_KEY) === '1') return;
  var edits = getEdits();
  var byId = {};
  ITEMS.forEach(function(it){ byId[it.id] = it; });
  var changed = false;

  Object.keys(SPLIT_MAP).forEach(function(src){
    if (one('pack_del_' + src)) return;   /* 지운 묶음의 상태는 옮기지 않는다 */
    var e0 = edits[src];
    if (!e0 || typeof e0 !== 'object') e0 = {};
    /* 아직 남아 있는 항목의 이름이 예전 묶음 이름('A · B')이면 새 이름으로 바꾼다 */
    var self = byId[src];
    if (self && edits[src] && typeof edits[src].name === 'string' && edits[src].name.indexOf('·') >= 0){
      edits[src].name = self.name;
      if (self.note) edits[src].note = self.note; else delete edits[src].note;
      e0 = edits[src];
      changed = true;
    }
    var srcNote = has(e0,'note') ? e0.note : ((byId[src] && byId[src].note) || '');
    var srcBuy  = has(e0,'buy')  ? e0.buy  : ((byId[src] && byId[src].buy)  || '');
    SPLIT_MAP[src].forEach(function(cid){
      var child = byId[cid];
      if (!child) return;
      var dv = get('pack_done_' + src);
      if (dv !== null && get('pack_done_' + cid) === null){ set('pack_done_' + cid, dv); changed = true; }
      var sv = get('pack_skip_' + src);
      if (sv !== null && get('pack_skip_' + cid) === null){ set('pack_skip_' + cid, sv); changed = true; }
      var qv = get('pack_qty_' + src);
      if (qv !== null && parseInt(qv,10) > 1 && get('pack_qty_' + cid) === null){ set('pack_qty_' + cid, qv); changed = true; }
      var ev = get('pack_ess_' + src);
      if (ev !== null && get('pack_ess_' + cid) === null){ set('pack_ess_' + cid, ev); changed = true; }
      var yv = get('pack_day_' + src);
      if (yv !== null && get('pack_day_' + cid) === null){ set('pack_day_' + cid, yv); changed = true; }
      var ce = edits[cid];
      if (!ce || typeof ce !== 'object') ce = {};
      var dirty = false;
      if (srcBuy && !(typeof ce.buy === 'string' && ce.buy) && !(child.buy)){ ce.buy = srcBuy; dirty = true; }
      if (srcNote && !(typeof ce.note === 'string' && ce.note) && !(child.note)){ ce.note = srcNote; dirty = true; }
      if (dirty){ edits[cid] = ce; changed = true; }
    });
  });
  if (changed) setEdits(edits);

  /* 예전 카테고리 id 'bag' → 'luggage' 로 정리 */
  var cats = null;
  try{ cats = JSON.parse(get('pack_cats_v2') || 'null'); }catch(e){}
  if (Array.isArray(cats)){
    var seen = {}, out = [];
    cats.forEach(function(c){
      if (!c || typeof c.id !== 'string' || typeof c.name !== 'string' || !c.name) return;
      var id = (c.id === 'bag') ? 'luggage' : c.id;
      if (seen[id]) return;
      seen[id] = 1;
      out.push({id:id, name:c.name});
    });
    if (out.length) setCats(out);
  }
  var cs = getCustom(), csChanged = false;
  cs.forEach(function(c){ if (c.group === 'bag'){ c.group = 'luggage'; csChanged = true; } });
  if (csChanged) setCustom(cs);
  var ed2 = getEdits(), edChanged = false;
  Object.keys(ed2).forEach(function(k){ if (ed2[k] && ed2[k].cat === 'bag'){ ed2[k].cat = 'luggage'; edChanged = true; } });
  if (edChanged) setEdits(ed2);

  /* 할 일 통합: 방 비우기 → 체크아웃 전 숙소 분실물·방 비우기 확인 */
  if (one('pack_t_done_room-empty')) set('pack_t_done_room-sweep', '1');
  if (one('pack_t_skip_room-empty')) set('pack_t_skip_room-sweep', '1');
  var te = getTEdits();
  if (has(te, 'room-empty')){ delete te['room-empty']; setTEdits(te); }

  set(MIGRATE_KEY, '1');
}

function setBtnEl(label, fn){
  var b = document.createElement('button');
  b.type = 'button';
  b.textContent = label;
  b.addEventListener('click', fn);
  return b;
}

$('bakFile').addEventListener('change', function(e){
  var f = e.target.files && e.target.files[0];
  e.target.value = '';
  if (!f) return;
  var r = new FileReader();
  r.onload = function(){
    var o = null;
    try{ o = JSON.parse(String(r.result)); }catch(err){ o = null; }
    var keys = o ? snapshotFromFile(o) : null;
    if (!keys){ toast('준비앱 백업 파일이 아니에요', false); return; }
    askRestore(keys, f.name);
  };
  r.onerror = function(){ toast('파일을 읽지 못했어요', false); };
  r.readAsText(f);
});

$('setBtn').addEventListener('click', function(){
  renderSettings();
  openModal(setModal);
});

/* ---------- init ---------- */
window.addEventListener('scroll', function(){
  var nav = $('nav');
  var on = nav.getBoundingClientRect().top <= 0.5;
  if (on !== nav.classList.contains('stuck')) nav.classList.toggle('stuck', on);
}, {passive:true});
ensureAutoBackup();
migrateOnce();
render();
})();
