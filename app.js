/* 준비앱 — 화면 로직 (저장·집계·렌더링·모달·카테고리 관리·검색·필터·PWA)
   데이터는 data.js (TRIP_START · TRIP_END · CATS_DEFAULT · LEGACY_CAT · ITEMS · TODOS), 스타일은 style.css 에 있다.
   개인 정보는 data.js 에 두지 않고, 사용자가 바꾼 값은 이 브라우저의 localStorage 에만 남긴다. */
(function(){
'use strict';

/* ---------- storage (막혀 있거나 가득 차도 앱이 멈추지 않게) ---------- */
var storageWarned = false;
function storageProblem(kind){
  if (storageWarned) return;
  storageWarned = true;
  try{
    var bar = $('storeWarn');
    if (bar){
      $('storeWarnMsg').textContent = kind === 'access'
        ? '브라우저가 저장 공간을 막고 있어요. 바뀐 내용이 저장되지 않아요.'
        : '저장 공간이 가득 차서 저장하지 못했어요. 백업 파일을 만들어 두세요.';
      bar.hidden = false;
    }
  }catch(e){}
  try{ toast('저장하지 못했어요 · 백업을 만들어 두세요', false); }catch(e){}
}
function makeStore(win, name){
  try{
    var s = win[name];
    if (!s) throw new Error('none');
    var probe = '__pack_probe__';
    s.setItem(probe, '1');
    s.removeItem(probe);
    return s;
  }catch(e){
    var mem = {};
    var shim = {
      getItem:function(k){ return Object.prototype.hasOwnProperty.call(mem, k) ? mem[k] : null; },
      setItem:function(k, v){ mem[k] = String(v); storageProblem('write'); },
      removeItem:function(k){ delete mem[k]; },
      key:function(i){ var ks = Object.keys(mem); return (i >= 0 && i < ks.length) ? ks[i] : null; },
      clear:function(){ mem = {}; }
    };
    Object.defineProperty(shim, 'length', {get:function(){ return Object.keys(mem).length; }});
    storageProblem('access');
    return shim;
  }
}
var LS = makeStore(window, 'localStorage');
var SS = makeStore(window, 'sessionStorage');

function $(id){ return document.getElementById(id); }
function get(k){ try{ return LS.getItem(k); }catch(e){ storageProblem('read'); return null; } }
function set(k, v){ try{ LS.setItem(k, String(v)); return true; }catch(e){ storageProblem('write'); return false; } }
function rem(k){ try{ LS.removeItem(k); return true; }catch(e){ storageProblem('write'); return false; } }
function one(k){ return get(k) === '1'; }
function sget(k){ try{ return SS.getItem(k); }catch(e){ return null; } }
function sset(k, v){ try{ SS.setItem(k, String(v)); }catch(e){} }
function has(o, k){ return Object.prototype.hasOwnProperty.call(o, k); }
function normName(s){ return String(s || '').replace(/\s+/g, '').toLowerCase(); }
function normBag(b){ return (b === 'cabin' || b === 'both') ? b : 'checked'; }
function normQ(s){ return String(s || '').trim().toLowerCase(); }
function pad2(n){ return (n < 10 ? '0' : '') + n; }

var MIGRATE_KEYS = ['pack_migrated_v3', 'pack_migrated_v4'];

/* ---------- store readers ---------- */
function getCats(){
  var raw = get('pack_cats_v2');
  if (raw !== null && raw !== undefined && raw !== ''){
    try{
      var a = JSON.parse(raw);
      if (Array.isArray(a)){
        var out = [];
        a.forEach(function(c){
          if (c && typeof c.id === 'string' && typeof c.name === 'string' && c.name){
            out.push({id:c.id, name:c.name});
          }
        });
        /* 카테고리를 모두 지운 사용자는 빈 목록을 그대로 쓴다 (기본값을 되살리지 않는다) */
        return out;
      }
    }catch(e){}
  }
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

/* ---------- category helpers ---------- */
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
/* 항목에 저장된 카테고리. 지금 카테고리 id가 먼저고, 예전 id 'bag'(가방)은 'luggage'로 옮긴다. */
function itemCat(e, defCat){
  if (!e || !has(e, 'cat')) return defCat;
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
function catNameOf(id){
  if (!id || id === 'none') return '미분류';
  var cs = getCats();
  for (var i = 0; i < cs.length; i++){ if (cs[i].id === id) return cs[i].name; }
  return '';
}
/* 카테고리 배지 색 — 기본 카테고리는 고정, 새로 만든 카테고리는 id로 정해 늘 같은 색이 나오게 한다. */
var CAT_TONE = {docs:1, money:2, tech:3, clothes:4, wash:5, med:6, luggage:7, life:8};
function catTone(id){
  if (has(CAT_TONE, String(id))) return CAT_TONE[String(id)];
  var h = 0, s = String(id || '');
  for (var i = 0; i < s.length; i++){ h = (h * 31 + s.charCodeAt(i)) % 1009; }
  return (h % 8) + 1;
}
function catByName(name, excludeId){
  var n = normName(name);
  var cs = getCats();
  for (var i = 0; i < cs.length; i++){
    if (excludeId && cs[i].id === excludeId) continue;
    if (normName(cs[i].name) === n) return cs[i];
  }
  return null;
}
function addCategory(name, excludeId){
  var nm = String(name || '').trim().replace(/\s+/g, ' ').slice(0, 14);
  if (!nm) return {id:'', dup:false};
  var hit = catByName(nm, excludeId);
  if (hit) return {id:hit.id, dup:true};
  var id = 'u' + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36);
  var cats = getCats();
  cats.push({id:id, name:nm});
  setCats(cats);
  return {id:id, dup:false};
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
function tEssOf(t){
  var v = get('pack_t_ess_' + t.id);
  if (v === '0') return false;
  if (v === '1') return true;
  return !!t.ess;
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
/* 지금 보고 있는 탭 기준의 완료 여부.
   기내 탭은 기내 체크, 위탁 탭은 위탁 체크, 전체 탭은 양쪽 모두 체크해야 완료. */
function rowDone(it){
  if (it.bag === 'both'){
    if (state.tab === 'cabin') return locDone(it, 'cabin');
    if (state.tab === 'checked') return locDone(it, 'checked');
    return locDone(it, 'cabin') && locDone(it, 'checked');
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
/* 수납 위치가 바뀔 때 완료 표시가 엉키지 않게 값만 옮겨 준다. */
function syncBagState(it, newBag){
  var prev = normBag(it.bag);
  if (prev === newBag) return;
  if (prev === 'both'){
    var d = newBag === 'cabin' ? locDone(it, 'cabin') : locDone(it, 'checked');
    set('pack_done_' + it.id, d ? '1' : '0');
    rem('pack_done_cabin_' + it.id);
    rem('pack_done_checked_' + it.id);
  } else if (newBag === 'both'){
    var v = done1(it) ? '1' : '0';
    set('pack_done_cabin_' + it.id, v);
    set('pack_done_checked_' + it.id, v);
  }
}

/* ---------- build data ---------- */
function buildData(){
  var cats = getCats();
  var ok = {};
  cats.forEach(function(c){ ok[c.id] = 1; });
  var edits = getEdits();
  var items = [];

  ITEMS.forEach(function(it){
    var e = edits[it.id];
    if (!e || typeof e !== 'object') e = {};
    var cat = itemCat(e, it.cat);
    if (!ok[cat]) cat = 'none';
    var name = (typeof e.name === 'string' && e.name) ? e.name : it.name;
    var note = has(e, 'note') ? (typeof e.note === 'string' ? e.note : '') : (it.note || '');
    var buy  = has(e, 'buy')  ? (typeof e.buy === 'string' ? e.buy : '') : (it.buy || '');
    var bag  = normBag(has(e, 'bag') ? e.bag : it.bag);
    items.push({
      id:it.id, cat:cat, name:name, note:note, buy:buy, bag:bag,
      ess:!!it.ess, day:!!it.day,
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
      ess:false, day:false,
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
      note:has(e, 'note') ? (typeof e.note === 'string' ? e.note : '') : (t.note || ''),
      g:has(e, 'g') ? mapG(e.g) : t.g,
      dt:has(e, 'dt') ? (typeof e.dt === 'string' ? e.dt : '') : (t.dt || ''),
      ess:!!t.ess,
      from:t.from || '',
      custom:false,
      skipped:one('pack_t_skip_' + t.id)
    });
  });
  getTCustom().forEach(function(t){
    if (one('pack_t_hide_' + t.id)) return;
    out.push({
      id:t.id, name:t.name, note:t.note, g:mapG(t.g), dt:t.dt,
      ess:false, from:'', custom:true,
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
  todoTab:'all',
  pf:{undone:false, ess:false, day:false},
  tf:{undone:false, today:false, overdue:false},
  qPack:'', qTodo:'',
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
  moreKind:'pack',
  dtId:null,
  qtyId:null,
  qtyV:1,
  cfFn:null,
  cdId:null,
  cdTarget:'none'
};
var lastFocus = null;
var toastTimer = null;
var undoAction = null;
var modalScrollY = null;
var lastY = 0;   /* 팝업을 열기 전에 보던 자리 (팝업 중에는 잠금 때문에 0 이 되므로 따로 기억한다) */

var savedView = sget('prep_view');
if (savedView === 'todo' || savedView === 'pack') state.view = savedView;
var savedTab = sget('prep_tab');
if (savedTab === 'cabin' || savedTab === 'checked' || savedTab === 'all') state.tab = savedTab;
/* 기본값은 ‘전체’ · 예전에 저장된 단계 값은 새 키라 무시하고 한 번 전체로 시작한다 */
var savedTodo = sget('prep_todo_tab2');
if (savedTodo === 'all' || savedTodo === 'before' || savedTodo === 'trip' || savedTodo === 'back' || savedTodo === 'after') state.todoTab = savedTodo;
function setTodoTab(g){
  state.todoTab = (g === 'before' || g === 'trip' || g === 'back' || g === 'after') ? g : 'all';
  sset('prep_todo_tab2', state.todoTab);
}
var savedCat = sget('prep_cat');
if (savedCat) state.cat = savedCat;
state.qPack = sget('prep_q_pack') || '';
state.qTodo = sget('prep_q_todo') || '';
try{
  var pf = JSON.parse(sget('prep_pf') || 'null');
  if (pf && typeof pf === 'object'){ state.pf.undone = !!pf.undone; state.pf.ess = !!pf.ess; state.pf.day = !!pf.day; }
}catch(e){}
try{
  var tf = JSON.parse(sget('prep_tf') || 'null');
  if (tf && typeof tf === 'object'){ state.tf.undone = !!tf.undone; state.tf.today = !!tf.today; state.tf.overdue = !!tf.overdue; }
}catch(e){}

/* ---------- icons ---------- */
var CHECK_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.6l4.1 4.1L19 7" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
var EDIT_SVG  = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.6 19.4l4.3-.9L19.6 7.8a1.7 1.7 0 0 0 0-2.4l-1-1a1.7 1.7 0 0 0-2.4 0L5.5 15.1l-.9 4.3z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>';
var SKIP_SVG  = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.3" fill="none" stroke="currentColor" stroke-width="2"/><path d="M6.2 6.2l11.6 11.6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
var RESTORE_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.9 9.4A8 8 0 1 1 4 14.2" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><path d="M4.5 4.8v4.8h4.8" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
var TRASH_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7.2h14M9.6 7.2V5.6A1.5 1.5 0 0 1 11.1 4.1h1.8a1.5 1.5 0 0 1 1.5 1.5v1.6M7.6 7.2l.7 11.1a1.8 1.8 0 0 0 1.8 1.7h3.8a1.8 1.8 0 0 0 1.8-1.7l.7-11.1" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>';
var QTY_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h10" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
var ESS_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4.2l2.4 5 5.4.7-3.9 3.7 1 5.4-4.9-2.7-4.9 2.7 1-5.4L4.2 9.9l5.4-.7z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>';
var DAY_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M12 3.4v2.2M12 18.4v2.2M3.4 12h2.2M18.4 12h2.2M6 6l1.6 1.6M16.4 16.4L18 18M18 6l-1.6 1.6M7.6 16.4L6 18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
var BAG_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.6" y="7.6" width="16.8" height="11.4" rx="2.4" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M9.2 7.6V6a1.8 1.8 0 0 1 1.8-1.8h2a1.8 1.8 0 0 1 1.8 1.8v1.6" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M3.6 12.4h16.8" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>';
var FOLDER_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7.4A1.8 1.8 0 0 1 5.8 5.6h3.5l1.7 2h7.2A1.8 1.8 0 0 1 20 9.4v7.2a1.8 1.8 0 0 1-1.8 1.8H5.8A1.8 1.8 0 0 1 4 16.6z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>';
var CAL_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="6" width="16" height="14" rx="2.2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M4 10.2h16M8.4 4.4v3.2M15.6 4.4v3.2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
var STAGE_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.4 3.8v16.4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M6.4 4.8h10.2l-1.9 3.6 1.9 3.6H6.4z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>';
var COPY_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8.4" y="3.6" width="12" height="12" rx="2.2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M15.6 18.4a2.2 2.2 0 0 1-2.2 2.2H5.8a2.2 2.2 0 0 1-2.2-2.2v-7.6a2.2 2.2 0 0 1 2.2-2.2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';

/* ---------- elements ---------- */
var listEl = $('list'), emptyEl = $('empty'), chipsEl = $('chips');
var moreModal = $('moreModal'), qtyModal = $('qtyModal'), cfModal = $('cfModal');
var setModal = $('setModal'), cdModal = $('cdModal');
var pkModal = $('pkModal'), tdModal = $('tdModal');
var pickModal = $('pickModal'), dtModal = $('dtModal');

var GROUP_NAME = {before:'출발 전', trip:'여행 중', back:'귀국 전', after:'귀국 후'};

/* ---------- modal plumbing ---------- */
var zTop = 80;
function openModal(el){
  if (!el || el.classList.contains('open')) return;   /* 중복 팝업 방지 */
  if (modalScrollY === null) modalScrollY = lastY || window.pageYOffset || window.scrollY || 0;
  lastFocus = document.activeElement;
  el.style.zIndex = String(++zTop);   /* 나중에 연 시트가 위에 오도록 */
  el.classList.add('open');
  document.documentElement.classList.add('lock');
}
function closeModal(el){
  if (!el) return;
  el.classList.remove('open');
  el.style.transform = '';
  var sheet = el.querySelector('.sheet');
  if (sheet){ sheet.style.transition = ''; sheet.style.transform = ''; }
  if (!document.querySelector('.scrim.open')){
    document.documentElement.classList.remove('lock');
    if (modalScrollY !== null){
      var y = modalScrollY;
      modalScrollY = null;
      /* 잠금이 풀린 다음 프레임에 자리를 되돌린다 */
      window.requestAnimationFrame(function(){
        window.requestAnimationFrame(function(){ try{ window.scrollTo(0, y); }catch(e){} });
      });
    }
  }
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

/* 아래로 스와이프해서 닫기 */
function attachSwipe(sheetEl){
  if (!sheetEl) return;
  var startY = 0, dy = 0, dragging = false;
  sheetEl.addEventListener('touchstart', function(e){
    if (e.touches.length !== 1) return;
    var body = sheetEl.querySelector('.m-body');
    if (body && body.scrollTop > 0) return;
    startY = e.touches[0].clientY;
    dy = 0;
    dragging = true;
    sheetEl.style.transition = 'none';
  }, {passive:true});
  sheetEl.addEventListener('touchmove', function(e){
    if (!dragging) return;
    dy = Math.max(0, e.touches[0].clientY - startY);
    if (dy > 0){
      sheetEl.style.transform = 'translateY(' + dy + 'px)';
      if (e.cancelable) e.preventDefault();
    }
  }, {passive:false});
  sheetEl.addEventListener('touchend', function(){
    if (!dragging) return;
    dragging = false;
    sheetEl.style.transition = '';
    if (dy > 70) closeModal(sheetEl.parentNode);
    else sheetEl.style.transform = '';
    dy = 0;
  }, {passive:true});
  sheetEl.addEventListener('touchcancel', function(){
    dragging = false; dy = 0;
    sheetEl.style.transition = '';
    sheetEl.style.transform = '';
  }, {passive:true});
}
Array.prototype.forEach.call(document.querySelectorAll('.sheet'), attachSwipe);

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
  el.classList.remove('live', 'past');
  if (now > TRIP_END){ el.textContent = '여행 후'; el.classList.add('past'); }
  else if (now >= s){ el.textContent = '여행 중'; el.classList.add('live'); }
  else { el.textContent = 'D-' + Math.round((s - t) / 86400000); }
}

function setBar(prefix, done, total){
  var pct = total ? Math.round(done / total * 100) : 0;
  $(prefix + 'Done').textContent = done;
  $(prefix + 'Total').textContent = total;
  $(prefix + 'Pct').textContent = pct + '%';
  $(prefix === 'p' ? 'pFill' : 'tFill').style.width = pct + '%';
  var bar = $(prefix === 'p' ? 'bar' : 'barT');
  bar.setAttribute('aria-valuenow', String(pct));
  bar.setAttribute('aria-valuetext', done + ' / ' + total + ' · ' + pct + '%');
}

function paintProgress(pv, tv){
  setBar('p', pv.scope.filter(rowDone).length, pv.scope.length);
  $('pScope').textContent = packScopeLabel();
  $('bar').setAttribute('aria-label', '준비물 진행률 · ' + packScopeLabel() + ' 기준');
  setBar('t', tv.scope.filter(function(t){ return tDone(t.id, t.from); }).length, tv.scope.length);
  $('tScope').textContent = todoScopeLabel();
  $('barT').setAttribute('aria-label', '할 일 진행률 · ' + todoScopeLabel() + ' 기준');
}

function packScopeLabel(){
  var p = [state.tab === 'all' ? '전체' : (state.tab === 'cabin' ? '기내' : '위탁')];
  if (state.cat !== 'all') p.push(state.cat === 'none' ? '미분류' : (catNameOf(state.cat) || '미분류'));
  if (state.pf.undone) p.push('미완료');
  if (state.pf.ess) p.push('필수');
  if (state.pf.day) p.push('당일');
  if (normQ(state.qPack)) p.push('검색');
  return p.join(' · ');
}
function todoScopeLabel(){
  var p = [state.todoTab === 'all' ? '전체' : (GROUP_NAME[state.todoTab] || '전체')];
  if (state.tf.undone) p.push('미완료');
  if (state.tf.today) p.push('오늘');
  if (state.tf.overdue) p.push('기한 초과');
  if (normQ(state.qTodo)) p.push('검색');
  return p.join(' · ');
}

function syncSearchInput(){
  var isPack = state.view === 'pack';
  var q = $('q');
  var val = isPack ? state.qPack : state.qTodo;
  if (q.value !== val) q.value = val;   /* 같은 값이면 커서를 건드리지 않는다 */
  q.placeholder = isPack ? '준비물 검색' : '할 일 검색';
  q.setAttribute('aria-label', q.placeholder);
  $('qClear').hidden = !q.value;
  $('fltPack').hidden = !isPack;
  $('fltTodo').hidden = isPack;
}
function paintFilters(){
  Array.prototype.forEach.call($('fltPack').children, function(b){
    b.setAttribute('aria-pressed', state.pf[b.dataset.f] ? 'true' : 'false');
  });
  Array.prototype.forEach.call($('fltTodo').children, function(b){
    b.setAttribute('aria-pressed', state.tf[b.dataset.f] ? 'true' : 'false');
  });
}

function paintNav(d, pv){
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
    $('nAll').textContent = items.length;
    $('nCabin').textContent = items.filter(function(it){ return it.bag === 'cabin' || it.bag === 'both'; }).length;
    $('nChecked').textContent = items.filter(function(it){ return it.bag === 'checked' || it.bag === 'both'; }).length;
    Array.prototype.forEach.call($('subPack').children, function(b){
      var on = b.dataset.tab === state.tab;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    paintChips(d, pv);
  } else {
    var todos = getTodos().filter(function(t){ return !t.skipped; });
    Array.prototype.forEach.call($('subTodo').children, function(b){
      var g = b.dataset.g;
      var n = g === 'all' ? todos.length : todos.filter(function(t){ return t.g === g; }).length;
      b.querySelector('.n').textContent = n;
      var on = g === state.todoTab;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }
  syncSearchInput();
  paintFilters();
}

function paintChips(d, pv){
  var counts = {};
  pv.chipBase.forEach(function(it){ counts[it.cat] = (counts[it.cat] || 0) + 1; });

  chipsEl.innerHTML = '';
  chipsEl.appendChild(chipBtn('전체', pv.chipBase.length, 'all', state.cat === 'all'));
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

/* ---------- filtering ---------- */
function packView(d){
  var catNames = {};
  d.cats.forEach(function(c){ catNames[c.id] = c.name; });
  catNames['none'] = '미분류';

  var ids = {};
  d.cats.forEach(function(c){ ids[c.id] = 1; });
  if (state.cat !== 'all' && state.cat !== 'none' && !ids[state.cat]){
    state.cat = 'all';
    sset('prep_cat', 'all');
  }

  var q = normQ(state.qPack);
  var hasF = state.pf.undone || state.pf.ess || state.pf.day;
  var all = d.items.filter(function(it){ return !it.deleted; });
  var base = all.filter(function(it){ return state.tab === 'all' || it.bag === state.tab || it.bag === 'both'; })
                .filter(function(it){ return state.cat === 'all' || it.cat === state.cat; });
  var matchQ = function(it){
    if (!q) return true;
    return itemHay(it, catNames[it.cat] || '').indexOf(q) >= 0;
  };
  var matchF = function(it){
    if (state.pf.undone && rowDone(it)) return false;
    if (state.pf.ess && !essOf(it)) return false;
    if (state.pf.day && !dayOf(it)) return false;
    return true;
  };
  var scope = base.filter(function(it){ return !it.skipped && matchQ(it) && matchF(it); });
  var skShown = base.filter(function(it){ return it.skipped && matchQ(it) && !hasF; });
  return {
    catNames:catNames, q:q,
    baseCount:base.length,
    chipBase:base.filter(function(it){ return !it.skipped && matchQ(it) && matchF(it); }),
    scope:scope, skShown:skShown
  };
}
function itemHay(it, catName){
  var s = it.name + ' ' + (it.note || '') + ' ' + (it.buy || '') + ' ' + (catName || '');
  if (essOf(it)) s += ' 필수';
  if (dayOf(it)) s += ' 당일';
  return s.toLowerCase();
}

function dtSortMs(dt){
  if (!dt) return null;
  var m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/.exec(dt);
  if (!m) return null;
  return new Date(+m[1], +m[2]-1, +m[3], m[4] ? +m[4] : 0, m[5] ? +m[5] : 0).getTime();
}
function dtDueMs(dt){
  if (!dt) return null;
  var m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/.exec(dt);
  if (!m) return null;
  if (m[4]) return new Date(+m[1], +m[2]-1, +m[3], +m[4], +m[5]).getTime();
  return new Date(+m[1], +m[2]-1, +m[3], 23, 59, 59).getTime();
}
function dayKeyOf(dt){
  if (!dt) return '';
  var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(dt);
  return m ? (m[1] + '-' + m[2] + '-' + m[3]) : '';
}
function todayKey(){
  var n = new Date();
  return n.getFullYear() + '-' + pad2(n.getMonth()+1) + '-' + pad2(n.getDate());
}

function todoView(){
  var all = getTodos();
  var group = state.todoTab === 'all' ? all : all.filter(function(t){ return t.g === state.todoTab; });
  var q = normQ(state.qTodo);
  var hasF = state.tf.undone || state.tf.today || state.tf.overdue;
  var now = Date.now(), tk = todayKey();
  var matchQ = function(t){
    if (!q) return true;
    var s = t.name + ' ' + (t.note || '') + ' ' + (GROUP_NAME[t.g] || '') + ' ' + (t.dt ? fmtDt(t.dt) : '');
    if (tEssOf(t)) s += ' 필수';
    return s.toLowerCase().indexOf(q) >= 0;
  };
  var matchF = function(t){
    if (state.tf.undone && tDone(t.id, t.from)) return false;
    if (state.tf.today && dayKeyOf(t.dt) !== tk) return false;
    if (state.tf.overdue && !(t.dt && !tDone(t.id, t.from) && dtDueMs(t.dt) < now)) return false;
    return true;
  };
  var active = group.filter(function(t){ return !t.skipped; });
  var scope = active.filter(function(t){ return matchQ(t) && matchF(t); });
  var skShown = group.filter(function(t){ return t.skipped && matchQ(t) && !hasF; });
  return {group:group, scope:scope, skShown:skShown, q:q, hasF:hasF};
}

/* ---------- row builders ---------- */
function tagEl(txt, cls){
  var s = document.createElement('span');
  s.className = 'tag ' + cls;
  s.textContent = txt;
  return s;
}

function qStepEl(it){
  var q = qtyOf(it.id);
  var wrap = document.createElement('div');
  wrap.className = 'qstep';
  var minus = document.createElement('button');
  minus.type = 'button';
  minus.dataset.act = 'qminus';
  minus.textContent = '−';
  minus.setAttribute('aria-label', '수량 줄이기 (지금 ' + q + '개)');
  if (q <= 1) minus.disabled = true;
  var v = document.createElement('span');
  v.className = 'v';
  v.textContent = q;
  var plus = document.createElement('button');
  plus.type = 'button';
  plus.dataset.act = 'qplus';
  plus.textContent = '＋';
  plus.setAttribute('aria-label', '수량 늘리기 (지금 ' + q + '개)');
  wrap.appendChild(minus);
  wrap.appendChild(v);
  wrap.appendChild(plus);
  return wrap;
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
  /* 카테고리 배지 — 할 일 단계 배지와 같은 크기·모양, 색만 카테고리별 (전체 보기에서 그룹 제목을 대신한다) */
  line.appendChild(tagEl(catName || catNameOf(it.cat) || '미분류', 'cat cc-' + catTone(it.cat)));
  if (essOf(it)) line.appendChild(tagEl('필수', 'ess'));
  if (dayOf(it)) line.appendChild(tagEl('당일', 'day'));
  if (it.skipped) line.appendChild(tagEl('필요 없음', 'skip'));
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
    [['cabin', '기내'], ['checked', '위탁']].forEach(function(p){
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
    side.appendChild(qStepEl(it));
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

function makeTodoRow(t){
  var done = tDone(t.id, t.from);
  var late = !done && t.dt && dtDueMs(t.dt) < Date.now();
  var el = document.createElement('div');
  el.className = 'row' + (done ? ' done' : '') + (t.skipped ? ' skiprow' : '');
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
  if (tEssOf(t)) line.appendChild(tagEl('필수', 'ess'));
  if (late) line.appendChild(tagEl('기한 초과', 'late'));
  if (t.skipped) line.appendChild(tagEl('필요 없음', 'skip'));
  main.appendChild(line);

  var when = fmtDt(t.dt);
  var meta = document.createElement('div');
  meta.className = 'meta';
  var g = mapG(t.g);
  meta.appendChild(tagEl(GROUP_NAME[g] || '출발 전', 'stage g-' + g));
  if (when){
    var w = document.createElement('span');
    w.className = 'when';
    w.textContent = when;
    meta.appendChild(w);
    if (t.note) meta.appendChild(document.createTextNode(' · '));
  }
  if (t.note) meta.appendChild(document.createTextNode(t.note));
  main.appendChild(meta);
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
function foldOpen(key){ return sget('prep_fold_' + key) === '1'; }
function setFold(key, on){ sset('prep_fold_' + key, on ? '1' : '0'); }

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

function groupHead(label, n){
  var grp = document.createElement('div');
  grp.className = 'grp';
  var h = document.createElement('div');
  h.className = 'cat-h';
  var b = document.createElement('b');
  b.textContent = label;
  var c = document.createElement('span');
  c.className = 'n';
  c.textContent = n;
  h.appendChild(b);
  h.appendChild(c);
  grp.appendChild(h);
  return grp;
}

/* ---------- render: pack ---------- */
/* 열의 스크롤 자리를 기억했다가 다시 그린 뒤 돌려놓는다 (항목을 체크해도 보던 자리가 유지되게) */
var colScrollTops = {};
function rememberColScroll(){
  var bodies = listEl.querySelectorAll('.col-body[data-col]');
  for (var i = 0; i < bodies.length; i++){ colScrollTops[bodies[i].dataset.col] = bodies[i].scrollTop; }
}
function restoreColScroll(){
  var bodies = listEl.querySelectorAll('.col-body[data-col]');
  for (var i = 0; i < bodies.length; i++){
    var t = colScrollTops[bodies[i].dataset.col];
    if (t) bodies[i].scrollTop = t;
  }
}
/* 두 열이 화면에 남은 높이를 채우게 한다 (각 열이 그 안에서 따로 스크롤된다) */
function fitCols(){
  var cols = listEl.querySelector('.cols');
  if (!cols) return;
  var top = cols.getBoundingClientRect().top;
  if (top < 0) top = 0;
  var h = Math.round(window.innerHeight - top - 14);
  if (h < 240) h = 240;
  cols.style.setProperty('--colh', h + 'px');
}

/* 한쪽 열: 머리글(이름 + 개수) + 스크롤되는 목록 */
function packCol(kind, label, arr, catOf, emptyMsg){
  var col = document.createElement('section');
  col.className = 'col ' + kind;

  var h = document.createElement('div');
  h.className = 'col-h';
  var b = document.createElement('b');
  b.textContent = label;
  var n = document.createElement('span');
  n.className = 'n';
  n.textContent = arr.length;
  h.appendChild(b);
  h.appendChild(n);
  col.appendChild(h);

  var body = document.createElement('div');
  body.className = 'col-body';
  body.dataset.col = kind;
  body.setAttribute('role', 'group');
  body.setAttribute('aria-label', label + ' ' + arr.length + '개');
  if (arr.length){
    var rows = document.createElement('div');
    rows.className = 'rows';
    arr.forEach(function(it){ rows.appendChild(makeRow(it, catOf(it))); });
    body.appendChild(rows);
  } else {
    var p = document.createElement('p');
    p.className = 'col-empty';
    p.textContent = emptyMsg;
    body.appendChild(p);
  }
  col.appendChild(body);
  return col;
}

function renderPack(d, v){
  var left = v.scope.filter(function(it){ return !rowDone(it); });
  var done = v.scope.filter(rowDone);
  var catOf = function(it){ return v.catNames[it.cat] || '미분류'; };

  /* 전체: 카테고리 제목 없이 카테고리 순서대로 한 목록 · 배지가 카테고리를 알려 준다 */
  if (state.cat === 'all' && left.length > 1){
    var seq = d.cats.map(function(c){ return c.id; });
    seq.push('none');
    var ord = {};
    seq.forEach(function(id, i){ ord[id] = i; });
    left = left.slice().sort(function(a, b){
      var oa = has(ord, a.cat) ? ord[a.cat] : 99;
      var ob = has(ord, b.cat) ? ord[b.cat] : 99;
      return oa - ob;
    });
  }

  rememberColScroll();
  listEl.innerHTML = '';
  emptyEl.hidden = true;

  if (v.scope.length){
    var cols = document.createElement('div');
    cols.className = 'cols';
    cols.appendChild(packCol('open', '미완료', left, catOf, '남은 준비물이 없어요'));
    cols.appendChild(packCol('done', '완료', done, catOf, '아직 완료한 준비물이 없어요'));
    listEl.appendChild(cols);
    fitCols();
    restoreColScroll();
  }

  if (v.skShown.length) listEl.appendChild(makeFold('skip', '필요 없음', v.skShown.length, v.skShown.map(function(it){ return makeRow(it, catOf(it)); })));

  if (!v.scope.length && !v.skShown.length){
    emptyEl.hidden = false;
    if (v.q){
      $('emptyMsg').textContent = '‘' + state.qPack.trim() + '’와 맞는 준비물이 없어요.';
      $('emptySub').textContent = '검색어를 지우면 전체 목록이 보여요.';
    } else if (state.pf.undone || state.pf.ess || state.pf.day){
      $('emptyMsg').textContent = '이 필터에 맞는 준비물이 없어요.';
      $('emptySub').textContent = '필터를 다시 누르면 해제돼요.';
    } else if (state.cat !== 'all'){
      $('emptyMsg').textContent = '이 카테고리에 준비물이 없어요.';
      $('emptySub').textContent = '';
    } else if (!v.baseCount){
      $('emptyMsg').textContent = '이곳에 준비물이 없어요.';
      $('emptySub').textContent = '아래 ＋ 준비물 추가로 담을 수 있어요.';
    } else {
      $('emptyMsg').textContent = '지금은 표시할 준비물이 없어요.';
      $('emptySub').textContent = '';
    }
  }

  $('live').textContent = '준비물 ' + v.scope.length + '개 중 ' + done.length + '개 완료';
}

/* ---------- render: todo ---------- */
function renderTodo(v){
  var left = v.scope.filter(function(t){ return !tDone(t.id, t.from); });
  var done = v.scope.filter(function(t){ return tDone(t.id, t.from); });
  var dated = left.filter(function(t){ return !!t.dt; }).sort(function(a, b){
    return (dtSortMs(a.dt) - dtSortMs(b.dt)) || a.name.localeCompare(b.name);
  });
  var undated = left.filter(function(t){ return !t.dt; });

  listEl.innerHTML = '';
  emptyEl.hidden = true;

  if (state.todoTab === 'all'){
    /* 전체: 단계별 그룹 제목 없이 하나의 목록 · 날짜·시간 오름차순, 날짜 없는 항목은 뒤 */
    var seq = dated.concat(undated);
    if (seq.length){
      var rowsAll = document.createElement('div');
      rowsAll.className = 'rows';
      rowsAll.style.marginTop = '8px';
      seq.forEach(function(t){ rowsAll.appendChild(makeTodoRow(t)); });
      listEl.appendChild(rowsAll);
    }
  } else {
    if (dated.length){
      var rows = document.createElement('div');
      rows.className = 'rows';
      rows.style.marginTop = '8px';
      dated.forEach(function(t){ rows.appendChild(makeTodoRow(t)); });
      listEl.appendChild(rows);
    }
    if (undated.length){
      var grp = groupHead('날짜 없음', undated.length);
      var rows2 = document.createElement('div');
      rows2.className = 'rows';
      undated.forEach(function(t){ rows2.appendChild(makeTodoRow(t)); });
      grp.appendChild(rows2);
      listEl.appendChild(grp);
    }
  }

  if (done.length) listEl.appendChild(makeFold('td_done', '완료', done.length, done.map(function(t){ return makeTodoRow(t); })));
  if (v.skShown.length) listEl.appendChild(makeFold('td_skip', '필요 없음', v.skShown.length, v.skShown.map(function(t){ return makeTodoRow(t); })));

  if (!v.scope.length && !v.skShown.length){
    emptyEl.hidden = false;
    if (v.q){
      $('emptyMsg').textContent = '‘' + state.qTodo.trim() + '’와 맞는 할 일이 없어요.';
      $('emptySub').textContent = '검색어를 지우면 전체 목록이 보여요.';
    } else if (v.hasF){
      $('emptyMsg').textContent = '이 필터에 맞는 할 일이 없어요.';
      $('emptySub').textContent = '필터를 다시 누르면 해제돼요.';
    } else {
      $('emptyMsg').textContent = '이 시점에 할 일이 없어요.';
      $('emptySub').textContent = '';
    }
  }

  $('live').textContent = '할 일 ' + v.scope.length + '개 중 ' + done.length + '개 완료';
}

var forceTop = false;
function render(){
  var y = window.pageYOffset || window.scrollY || 0;
  var d = buildData();
  var pv = packView(d);
  var tv = todoView();
  paintNav(d, pv);
  paintProgress(pv, tv);
  if (state.view === 'pack') renderPack(d, pv);
  else renderTodo(tv);
  paintDay();
  if (forceTop){
    forceTop = false;
    try{ window.scrollTo(0, 0); }catch(e){}
  } else if (y){
    /* 항목을 고쳐도 보던 자리를 유지한다 */
    window.requestAnimationFrame(function(){ try{ window.scrollTo(0, y); }catch(e){} });
  }
}

/* ---------- toggles ---------- */
function findItem(id){
  var d = buildData();
  for (var i = 0; i < d.items.length; i++){ if (d.items[i].id === id) return d.items[i]; }
  return null;
}
function findTodo(id){
  var arr = getTodos();
  for (var i = 0; i < arr.length; i++){ if (arr[i].id === id) return arr[i]; }
  return null;
}
function togglePack(it){
  if (it.bag === 'both'){
    if (state.tab === 'cabin'){ setLoc(it, 'cabin', !locDone(it, 'cabin')); }
    else if (state.tab === 'checked'){ setLoc(it, 'checked', !locDone(it, 'checked')); }
    else {
      var on = !(locDone(it, 'cabin') && locDone(it, 'checked'));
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
      openMore(tid, 'todo', e.target.closest('[data-tact="more"]'));
      return;
    }
    var todo = findTodo(tid);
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
  var stepBtn = e.target.closest('[data-act="qminus"],[data-act="qplus"]');
  if (stepBtn){
    e.preventDefault(); e.stopPropagation();
    if (stepBtn.disabled) return;
    var q = qtyOf(id);
    q = stepBtn.dataset.act === 'qplus' ? Math.min(99, q + 1) : Math.max(1, q - 1);
    set('pack_qty_' + id, String(q));
    render();
    return;
  }
  if (e.target.closest('[data-act="more"]')){
    e.preventDefault(); e.stopPropagation();
    openMore(id, 'pack', e.target.closest('[data-act="more"]'));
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
    var todo = findTodo(row.dataset.tid);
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
  sset('prep_view', 'pack');
  forceTop = true;
  render();
});
$('tabTodo').addEventListener('click', function(){
  if (state.view === 'todo') return;
  state.view = 'todo';
  sset('prep_view', 'todo');
  forceTop = true;
  render();
});
$('subPack').addEventListener('click', function(e){
  var b = e.target.closest('.sub');
  if (!b) return;
  state.tab = b.dataset.tab;
  sset('prep_tab', state.tab);
  render();
});
$('subTodo').addEventListener('click', function(e){
  var b = e.target.closest('.sub');
  if (!b) return;
  setTodoTab(b.dataset.g);
  render();
});
chipsEl.addEventListener('click', function(e){
  var b = e.target.closest('.chip');
  if (!b) return;
  state.cat = b.dataset.cat;
  sset('prep_cat', state.cat);
  render();
});

/* ---------- search + filters ---------- */
var qTimer = null;
$('q').addEventListener('input', function(){
  var v = $('q').value;
  $('qClear').hidden = !v;
  if (state.view === 'pack'){ state.qPack = v; sset('prep_q_pack', v); }
  else { state.qTodo = v; sset('prep_q_todo', v); }
  clearTimeout(qTimer);
  qTimer = setTimeout(render, 90);
});
$('qClear').addEventListener('click', function(){
  $('q').value = '';
  $('qClear').hidden = true;
  if (state.view === 'pack'){ state.qPack = ''; sset('prep_q_pack', ''); $('q').focus(); }
  else { state.qTodo = ''; sset('prep_q_todo', ''); $('q').focus(); }
  render();
});
$('fltPack').addEventListener('click', function(e){
  var b = e.target.closest('.fchip');
  if (!b) return;
  state.pf[b.dataset.f] = !state.pf[b.dataset.f];
  sset('prep_pf', JSON.stringify(state.pf));
  paintFilters();
  render();
});
$('fltTodo').addEventListener('click', function(e){
  var b = e.target.closest('.fchip');
  if (!b) return;
  state.tf[b.dataset.f] = !state.tf[b.dataset.f];
  sset('prep_tf', JSON.stringify(state.tf));
  paintFilters();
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
  state.pkBag = it ? normBag(it.bag) : normBag(sget('prep_add_bag') || 'checked');
  state.pkQtyV = it ? qtyOf(it.id) : 1;
  state.pkEss = it ? essOf(it) : false;
  state.pkDay = it ? dayOf(it) : false;

  var cats = buildData().cats;
  var cid = it ? it.cat : (sget('prep_add_cat') || '');
  if (cid && cid !== 'none' && !cats.some(function(c){ return c.id === cid; })) cid = '';
  state.pkCat = cid || null;

  $('pkTitle').textContent = mode === 'edit' ? '준비물 수정' : '준비물 추가';
  $('pkSave').textContent = mode === 'edit' ? '저장' : '추가';
  $('pkName').value = it ? it.name : '';
  $('pkNote').value = it ? (it.note || '') : '';
  $('pkBuy').value = it ? (it.buy || '') : '';
  $('pkNewCat').value = '';
  $('pkErr').classList.remove('show');
  $('pkCatErr').classList.remove('show');
  paintPkChips(cats);

  openModal(pkModal);
  setTimeout(function(){ try{ $('pkName').focus(); }catch(e){} }, 160);
}

$('pkCat').addEventListener('click', function(e){
  var b = e.target.closest('.cbtn');
  if (!b) return;
  state.pkCat = (state.pkCat === b.dataset.cat) ? null : b.dataset.cat;
  if (state.pkCat !== '__new') $('pkNewCat').value = '';
  $('pkCatErr').classList.remove('show');
  paintPkChips(buildData().cats);
  if (state.pkCat === '__new') setTimeout(function(){ try{ $('pkNewCat').focus(); }catch(e){} }, 40);
});
$('pkBag').addEventListener('click', function(e){
  var b = e.target.closest('.cbtn');
  if (!b) return;
  state.pkBag = normBag(b.dataset.bag);
  sset('prep_add_bag', state.pkBag);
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
$('pkNewCat').addEventListener('input', function(){ $('pkCatErr').classList.remove('show'); });

function updatePackItem(id, patch){
  var it = findItem(id);
  if (!it) return;
  if (it.custom){
    var cs = getCustom();
    for (var i = 0; i < cs.length; i++){
      if (cs[i].id !== id) continue;
      if (has(patch, 'bag')) cs[i].bag = patch.bag;
      if (has(patch, 'group')){ if (patch.group) cs[i].group = patch.group; else delete cs[i].group; delete cs[i].groupName; }
      if (has(patch, 'name')) cs[i].name = patch.name;
      if (has(patch, 'note')) cs[i].note = patch.note;
      if (has(patch, 'buy')) cs[i].buy = patch.buy;
      break;
    }
    setCustom(cs);
  } else {
    var edits = getEdits();
    var e = edits[id];
    if (!e || typeof e !== 'object') e = {};
    if (has(patch, 'bag')) e.bag = patch.bag;
    if (has(patch, 'group')) e.cat = patch.group;
    if (has(patch, 'name')) e.name = patch.name;
    if (has(patch, 'note')) e.note = patch.note;
    if (has(patch, 'buy')) e.buy = patch.buy;
    delete e.catName;
    edits[id] = e;
    setEdits(edits);
  }
}

$('pkSave').addEventListener('click', function(){
  var name = $('pkName').value.trim().replace(/\s+/g, ' ');
  if (!name){
    $('pkErr').classList.add('show');
    try{ $('pkName').focus(); }catch(e){}
    return;
  }
  name = name.slice(0, 40);

  var cats = getCats();
  var cat = state.pkCat;
  if (cat === '__new'){
    var newName = $('pkNewCat').value.trim().replace(/\s+/g, ' ');
    if (!newName){
      $('pkCatErr').textContent = '새 카테고리 이름을 적어 주세요.';
      $('pkCatErr').classList.add('show');
      try{ $('pkNewCat').focus(); }catch(e){}
      return;
    }
    var made = addCategory(newName);
    if (made.dup){
      $('pkCatErr').textContent = '‘' + newName + '’ 카테고리가 이미 있어요. 그 카테고리로 넣을게요.';
      $('pkCatErr').classList.add('show');
    }
    cat = made.id;
    cats = getCats();
  }
  if (cat && cat !== 'none' && !cats.some(function(c){ return c.id === cat; })) cat = '';
  if (!cat) cat = 'none';

  var note = $('pkNote').value.trim().replace(/\s+/g, ' ').slice(0, 80);
  var buy  = $('pkBuy').value.trim().replace(/\s+/g, ' ').slice(0, 30);

  if (state.pkMode === 'add'){
    var arr = getCustom();
    var id = 'c' + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36);
    arr.push({id:id, name:name, group:cat, note:note, buy:buy, bag:state.pkBag});
    setCustom(arr);
    set('pack_qty_' + id, String(state.pkQtyV));
    set('pack_ess_' + id, state.pkEss ? '1' : '0');
    set('pack_day_' + id, state.pkDay ? '1' : '0');
    sset('prep_add_cat', cat === 'none' ? '' : cat);
    closeModal(pkModal);
    state.cat = 'all';
    sset('prep_cat', 'all');
    if (state.tab !== 'all' && state.pkBag !== 'both' && state.pkBag !== state.tab){
      state.tab = 'all';
      sset('prep_tab', 'all');
    }
    render();
    toast('추가했어요', false);
    return;
  }

  var target = findItem(state.pkId);
  if (!target){ closeModal(pkModal); render(); return; }

  syncBagState(target, normBag(state.pkBag));
  updatePackItem(target.id, {name:name, note:note, buy:buy, bag:normBag(state.pkBag), group:cat});
  set('pack_qty_' + target.id, String(state.pkQtyV));
  set('pack_ess_' + target.id, state.pkEss ? '1' : '0');
  set('pack_day_' + target.id, state.pkDay ? '1' : '0');

  closeModal(pkModal);
  if (state.tab !== 'all' && state.pkBag !== 'both' && state.pkBag !== state.tab){
    state.tab = 'all';
    sset('prep_tab', 'all');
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
  state.tdG = t ? mapG(t.g) : (state.todoTab === 'all' ? 'before' : state.todoTab);
  $('tdTitle').textContent = mode === 'edit' ? '할 일 수정' : '할 일 추가';
  $('tdSave').textContent = mode === 'edit' ? '저장' : '추가';
  $('tdName').value = t ? t.name : '';
  $('tdNote').value = t ? (t.note || '') : '';
  var dt = t ? (t.dt || '') : '';
  $('tdDate').value = dt ? dt.slice(0, 10) : '';
  $('tdTime').value = (dt && dt.length >= 16) ? dt.slice(11, 16) : '';
  $('tdErr').classList.remove('show');
  $('tdDtErr').classList.remove('show');
  paintTdChips();
  openModal(tdModal);
  setTimeout(function(){ try{ $('tdName').focus(); }catch(e){} }, 150);
}

$('tdName').addEventListener('input', function(){ $('tdErr').classList.remove('show'); });
$('tdDate').addEventListener('input', function(){ $('tdDtErr').classList.remove('show'); });
$('tdTime').addEventListener('input', function(){ $('tdDtErr').classList.remove('show'); });

function readDt(dateEl, timeEl){
  var d = dateEl.value;
  var t = timeEl.value;
  if (!d) return '';
  return t ? d + 'T' + t : d;
}

function updateTodo(id, patch){
  var cs = getTCustom();
  var hit = false;
  for (var i = 0; i < cs.length; i++){
    if (cs[i].id !== id) continue;
    Object.keys(patch).forEach(function(k){ cs[i][k] = patch[k]; });
    hit = true;
    break;
  }
  if (hit){ setTCustom(cs); return; }
  var edits = getTEdits();
  var cur = edits[id];
  if (!cur || typeof cur !== 'object') cur = {};
  Object.keys(patch).forEach(function(k){ cur[k] = patch[k]; });
  edits[id] = cur;
  setTEdits(edits);
}

$('tdSave').addEventListener('click', function(){
  var name = $('tdName').value.trim().replace(/\s+/g, ' ');
  if (!name){
    $('tdErr').classList.add('show');
    try{ $('tdName').focus(); }catch(e){}
    return;
  }
  name = name.slice(0, 40);
  if ($('tdTime').value && !$('tdDate').value){
    $('tdDtErr').classList.add('show');
    try{ $('tdDate').focus(); }catch(e){}
    return;
  }
  var note = $('tdNote').value.trim().replace(/\s+/g, ' ').slice(0, 80);
  var dt = readDt($('tdDate'), $('tdTime'));

  if (state.tdMode === 'add'){
    var arr = getTCustom();
    arr.push({id:'t' + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36), name:name, note:note, g:state.tdG, dt:dt});
    setTCustom(arr);
    if (state.todoTab !== 'all') setTodoTab(state.tdG);
    closeModal(tdModal);
    render();
    toast('추가했어요', false);
    return;
  }

  updateTodo(state.tdId, {name:name, note:note, g:state.tdG, dt:dt});
  if (state.todoTab !== 'all') setTodoTab(state.tdG);
  closeModal(tdModal);
  render();
  toast('수정했어요', false);
});

/* ---------- add button ---------- */
$('addBtn').addEventListener('click', function(){
  if (state.view === 'todo') openTodoSheet('add', null);
  else openPackSheet('add', null);
});

/* ---------- ⋯ menu ---------- */
var isWide = function(){
  try{ return window.matchMedia('(min-width:760px)').matches; }catch(e){ return false; }
};

function mtext(label){
  var sp = document.createElement('span');
  sp.className = 'mt';
  sp.textContent = label;
  return sp;
}
function micon(svg){
  var i = document.createElement('span');
  i.className = 'mi';
  i.innerHTML = svg || '';
  return i;
}
function paintMbtn(b, label, icon, pressed){
  b.innerHTML = '';
  var g = document.createElement('span');
  g.className = 'mg';
  g.appendChild(micon(icon));
  g.appendChild(mtext(label));
  b.appendChild(g);
  if (pressed === true || pressed === false) b.setAttribute('aria-pressed', pressed ? 'true' : 'false');
}
function mbtn(label, icon, tone, onClick, opts){
  opts = opts || {};
  var b = document.createElement('button');
  b.type = 'button';
  b.className = 'mbtn' + (tone ? ' t-' + tone : '') + (opts.full ? ' full' : '');
  paintMbtn(b, label, icon, has(opts, 'pressed') ? !!opts.pressed : null);
  b.addEventListener('click', onClick);
  return b;
}
function mgrid(full){
  var d = document.createElement('div');
  d.className = 'mgrid' + (full ? ' one' : '');
  return d;
}
/* 선택형 토글 — 팝업을 닫지 않고 바로 저장하고, 태그·필터·진행률을 갱신한다 */
function mtoggle(label, tone, pressed, iconOff, apply){
  var b = document.createElement('button');
  b.type = 'button';
  var on = !!pressed;
  function paint(){
    b.className = 'mbtn' + (on ? ' t-' + tone : '');   /* 꺼져 있으면 중립 색 */
    paintMbtn(b, label, on ? CHECK_SVG : iconOff, on);
  }
  paint();
  b.addEventListener('click', function(){
    on = !on;
    apply(on);
    paint();
    var cur = state.moreKind === 'todo' ? findTodo(state.moreId) : findItem(state.moreId);
    if (cur) $('moreAttr').textContent = state.moreKind === 'todo' ? todoAttr(cur) : packAttr(cur);
    render();
  });
  return b;
}

function packAttr(it){
  var parts = [it.bag === 'cabin' ? '기내' : (it.bag === 'both' ? '기내+위탁' : '위탁')];
  var cn = catNameOf(it.cat);
  if (cn) parts.push(cn);
  var q = qtyOf(it.id);
  if (q > 1) parts.push('×' + q);
  if (essOf(it)) parts.push('필수');
  if (dayOf(it)) parts.push('당일');
  if (it.skipped) parts.push('필요 없음');
  return parts.join(' · ');
}
function todoAttr(t){
  var parts = [GROUP_NAME[t.g] || '출발 전'];
  if (t.dt) parts.push(fmtDt(t.dt));
  if (tEssOf(t)) parts.push('필수');
  if (t.skipped) parts.push('필요 없음');
  return parts.join(' · ');
}

function buildPackMenu(it, body){
  var g0 = mgrid();
  g0.appendChild(mtoggle('필수', 'ess', essOf(it), ESS_SVG, function(on){
    set('pack_ess_' + it.id, on ? '1' : '0');
  }));
  g0.appendChild(mtoggle('당일', 'day', dayOf(it), DAY_SVG, function(on){
    set('pack_day_' + it.id, on ? '1' : '0');
  }));
  body.appendChild(g0);

  var g1 = mgrid();
  g1.appendChild(mbtn('항목 수정', EDIT_SVG, 'edit', function(){
    closeModal(moreModal);
    openPackSheet('edit', it);
  }));
  g1.appendChild(mbtn('수량 변경', QTY_SVG, '', function(){
    closeModal(moreModal);
    openQty(it.id);
  }));
  body.appendChild(g1);

  var g2 = mgrid();
  g2.appendChild(mbtn('수납 위치 변경', BAG_SVG, '', function(){
    closeModal(moreModal);
    openPick('수납 위치 변경', it.name, [
      {id:'cabin', name:'기내'},
      {id:'checked', name:'위탁'},
      {id:'both', name:'기내+위탁'}
    ], it.bag, function(pick){
      var cur = findItem(it.id);
      if (!cur) return;
      syncBagState(cur, pick);
      updatePackItem(it.id, {bag:pick});
      render();
      toast('수납 위치를 바꿨어요', false);
    });
  }));
  g2.appendChild(mbtn('카테고리 이동', FOLDER_SVG, '', function(){
    closeModal(moreModal);
    var opts = getCats().map(function(c){ return {id:c.id, name:c.name}; });
    opts.push({id:'none', name:'미분류'});
    openPick('카테고리 이동', it.name, opts, it.cat, function(pick){
      updatePackItem(it.id, {group:pick});
      render();
      toast('카테고리를 옮겼어요', false);
    });
  }));
  body.appendChild(g2);

  var g3 = mgrid();
  if (!it.skipped){
    g3.appendChild(mbtn('필요 없음', SKIP_SVG, 'skip', function(){
      set('pack_skip_' + it.id, '1');
      closeModal(moreModal);
      render();
      undoAction = function(){ rem('pack_skip_' + it.id); render(); };
      toast('필요 없음으로 뺐어요', true);
    }));
  } else {
    g3.appendChild(mbtn('다시 챙기기', RESTORE_SVG, 'edit', function(){
      rem('pack_skip_' + it.id);
      closeModal(moreModal);
      render();
      toast('다시 목록에 넣었어요', false);
    }));
  }
  g3.appendChild(mbtn('항목 삭제', TRASH_SVG, 'del', function(){
    closeModal(moreModal);
    confirmSheet('‘' + it.name + '’를 삭제할까요?', '목록에서 완전히 빠져요.', function(){
      deletePackItem(it);
    });
  }));
  body.appendChild(g3);
}

function buildTodoMenu(t, body){
  var g0 = mgrid();
  g0.appendChild(mtoggle('필수', 'ess', tEssOf(t), ESS_SVG, function(on){
    set('pack_t_ess_' + t.id, on ? '1' : '0');
  }));
  body.appendChild(g0);

  var g1 = mgrid();
  g1.appendChild(mbtn('항목 수정', EDIT_SVG, 'edit', function(){
    closeModal(moreModal);
    openTodoSheet('edit', findTodo(t.id));
  }));
  g1.appendChild(mbtn('날짜·시간 변경', CAL_SVG, '', function(){
    closeModal(moreModal);
    openDtSheet(t.id);
  }));
  body.appendChild(g1);

  var g2 = mgrid();
  g2.appendChild(mbtn('여행 단계 이동', STAGE_SVG, '', function(){
    closeModal(moreModal);
    openPick('여행 단계 이동', t.name, [
      {id:'before', name:'출발 전'},
      {id:'trip', name:'여행 중'},
      {id:'back', name:'귀국 전'},
      {id:'after', name:'귀국 후'}
    ], t.g, function(pick){
      updateTodo(t.id, {g:pick});
      if (state.todoTab !== 'all') setTodoTab(pick);
      render();
      toast(GROUP_NAME[pick] + '으로 옮겼어요', false);
    });
  }));
  g2.appendChild(mbtn('항목 복제', COPY_SVG, '', function(){
    duplicateTodo(t);
  }));
  body.appendChild(g2);

  var g3 = mgrid();
  if (!t.skipped){
    g3.appendChild(mbtn('필요 없음', SKIP_SVG, 'skip', function(){
      set('pack_t_skip_' + t.id, '1');
      closeModal(moreModal);
      render();
      undoAction = function(){ rem('pack_t_skip_' + t.id); render(); };
      toast('필요 없음으로 뺐어요', true);
    }));
  } else {
    g3.appendChild(mbtn('다시 하기', RESTORE_SVG, 'edit', function(){
      rem('pack_t_skip_' + t.id);
      closeModal(moreModal);
      render();
      toast('다시 목록에 넣었어요', false);
    }));
  }
  g3.appendChild(mbtn('항목 삭제', TRASH_SVG, 'del', function(){
    closeModal(moreModal);
    confirmSheet('‘' + t.name + '’를 삭제할까요?', '목록에서 완전히 빠져요.', function(){
      deleteTodo(t);
    });
  }));
  body.appendChild(g3);
}

function positionPopover(el){
  if (!isWide() || !state.anchorRect) return;
  var sh = el.querySelector('.sheet');
  if (!sh) return;
  var w = 340;
  var h = Math.min(sh.offsetHeight || 320, window.innerHeight - 24);
  var r = state.anchorRect;
  var left = Math.min(Math.max(12, r.right - w), window.innerWidth - w - 12);
  var top = r.bottom + 6;
  if (top + h > window.innerHeight - 12) top = Math.max(12, r.top - h - 6);
  sh.style.left = left + 'px';
  sh.style.top = top + 'px';
}

function openMore(id, kind, anchorEl){
  var it = kind === 'todo' ? findTodo(id) : findItem(id);
  if (!it) return;
  state.moreId = id;
  state.moreKind = kind;
  state.anchorRect = anchorEl ? anchorEl.getBoundingClientRect() : null;
  $('moreTitle').textContent = it.name;
  $('moreAttr').textContent = kind === 'todo' ? todoAttr(it) : packAttr(it);
  var body = $('moreBody');
  body.innerHTML = '';
  if (kind === 'todo') buildTodoMenu(it, body);
  else buildPackMenu(it, body);
  moreModal.classList.toggle('pop', isWide());
  openModal(moreModal);
  if (isWide()) requestAnimationFrame(function(){ positionPopover(moreModal); });
}

/* ---------- pick sheet ---------- */
function openPick(title, sub, options, currentId, onPick){
  $('pickTitle').textContent = title;
  $('pickSub').textContent = sub || '';
  var box = $('pickList');
  box.innerHTML = '';
  var g = mgrid(true);
  options.forEach(function(o){
    var on = o.id === currentId;
    var b = mbtn(o.name, on ? CHECK_SVG : '', on ? 'on' : '', function(){
      closeModal(pickModal);
      onPick(o.id);
    }, {full:true, pressed:on});
    g.appendChild(b);
  });
  box.appendChild(g);
  openModal(pickModal);
}

/* ---------- date sheet ---------- */
function openDtSheet(id){
  var t = findTodo(id);
  if (!t) return;
  state.dtId = id;
  $('dtTitle').textContent = '날짜·시간 변경';
  $('dtSub').textContent = t.name;
  $('dtDate').value = t.dt ? t.dt.slice(0, 10) : '';
  $('dtTime').value = (t.dt && t.dt.length >= 16) ? t.dt.slice(11, 16) : '';
  $('dtErr').classList.remove('show');
  openModal(dtModal);
}
$('dtDate').addEventListener('input', function(){ $('dtErr').classList.remove('show'); });
$('dtTime').addEventListener('input', function(){ $('dtErr').classList.remove('show'); });
$('dtSave').addEventListener('click', function(){
  if ($('dtTime').value && !$('dtDate').value){
    $('dtErr').classList.add('show');
    try{ $('dtDate').focus(); }catch(e){}
    return;
  }
  if (!state.dtId) return;
  updateTodo(state.dtId, {dt:readDt($('dtDate'), $('dtTime'))});
  closeModal(dtModal);
  render();
  toast('날짜를 바꿨어요', false);
});
$('dtClear').addEventListener('click', function(){
  if (!state.dtId) return;
  updateTodo(state.dtId, {dt:''});
  closeModal(dtModal);
  render();
  toast('날짜를 지웠어요', false);
});

/* ---------- delete / duplicate ---------- */
function deletePackItem(it){
  var id = it.id;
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
}
function deleteTodo(t){
  var id = t.id;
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
}
function duplicateTodo(t){
  var id = 't' + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36);
  var arr = getTCustom();
  arr.push({id:id, name:(t.name + ' (복제)').slice(0, 40), note:t.note, g:t.g, dt:t.dt});
  setTCustom(arr);
  set('pack_t_ess_' + id, tEssOf(t) ? '1' : '0');
  closeModal(moreModal);
  if (state.todoTab !== 'all') setTodoTab(t.g);
  render();
  toast('복제했어요', false);
}

/* ---------- confirm ---------- */
function confirmSheet(title, body, fn, okLabel, danger){
  $('cfTitle').textContent = title;
  $('cfBody').textContent = body;
  $('cfOk').textContent = okLabel || '삭제';
  $('cfOk').className = (danger || !okLabel) ? 'btn danger' : 'btn primary';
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
  $('qMinus').disabled = state.qtyV <= 1;
  openModal(qtyModal);
}
$('qMinus').addEventListener('click', function(){
  if (state.qtyV > 1) state.qtyV--;
  $('qVal').textContent = state.qtyV;
  $('qMinus').disabled = state.qtyV <= 1;
});
$('qPlus').addEventListener('click', function(){
  if (state.qtyV < 99) state.qtyV++;
  $('qVal').textContent = state.qtyV;
  $('qMinus').disabled = state.qtyV <= 1;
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

  if (!d.cats.length){
    var none = document.createElement('p');
    none.className = 'set-note';
    none.textContent = '카테고리가 없어요. 아래에서 추가하면 목록을 나눌 수 있어요.';
    body.appendChild(none);
  }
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
    var made = addCategory(nm);
    if (made.dup){
      toast('‘' + nm + '’ 카테고리가 이미 있어요', false);
      try{ inp.focus(); inp.select(); }catch(e){}
      return;
    }
    renderSettings();
    render();
    toast('카테고리를 추가했어요', false);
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

  /* 전체 초기화 — 확인 팝업을 거쳐 처음 상태로 */
  var foot2 = document.createElement('div');
  foot2.className = 'set-foot';
  var rbAll = document.createElement('button');
  rbAll.type = 'button';
  rbAll.className = 'danger';
  rbAll.textContent = '전체 초기화';
  rbAll.addEventListener('click', askResetAll);
  foot2.appendChild(rbAll);
  body.appendChild(foot2);
}

function askResetAll(){
  var snap = snapshotKeys();
  confirmSheet(
    '전체를 초기화할까요?',
    '체크·메모·카테고리·직접 추가한 항목까지 모두 지우고 처음 목록으로 돌아가요. 지금 상태는 자동으로 한 번 저장해 두니, 바로 뜨는 ‘되돌리기’로 되살릴 수 있어요.',
    function(){ resetAll(snap.keys); },
    '초기화',
    true
  );
}

function resetAll(saved){
  saved = saved || {};
  var n = Object.keys(saved).length;
  if (n){
    set('pack_backup_reset', JSON.stringify({
      app:'준비앱', version:4, ts:new Date().toISOString(),
      note:'전체 초기화 직전 자동 저장', keys:saved
    }));
  }
  function wipe(){
    var kill = [];
    for (var i = 0; i < LS.length; i++){
      var k = LS.key(i);
      if (!k || k.indexOf('pack_') !== 0) continue;
      if (k.indexOf('pack_backup') === 0) continue;
      kill.push(k);
    }
    kill.forEach(function(x){ rem(x); });
  }
  wipe();
  state.cat = 'all';
  sset('prep_cat', 'all');
  forceTop = true;
  closeModal(setModal);
  render();
  undoAction = function(){
    if (!n){ render(); return; }
    wipe();
    Object.keys(saved).forEach(function(x){
      if (x.indexOf('pack_') === 0 && x.indexOf('pack_backup') !== 0) set(x, saved[x]);
    });
    render();
    toast('초기화를 되돌렸어요', false);
  };
  toast('전체 초기화했어요', true);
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
        var v = inp.value.trim().replace(/\s+/g, ' ');
        if (!v) return;
        if (catByName(v, c.id)){
          toast('‘' + v + '’ 카테고리가 이미 있어요', false);
          try{ inp.focus(); inp.select(); }catch(e){}
          return;
        }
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
    if (MIGRATE_KEYS.indexOf(k) >= 0) continue;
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
  return d.getFullYear() + '.' + pad2(d.getMonth()+1) + '.' + pad2(d.getDate()) + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
}
function fileStamp(){
  var d = new Date();
  return '' + d.getFullYear() + pad2(d.getMonth()+1) + pad2(d.getDate()) + '-' + pad2(d.getHours()) + pad2(d.getMinutes());
}
function exportBackup(){
  var snap = snapshotKeys();
  var text = JSON.stringify({app:'준비앱', version:4, ts:new Date().toISOString(), keys:snap.keys}, null, 2);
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
      app:'준비앱', version:4, ts:new Date().toISOString(),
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
  'docs':          ['vouchers'],
  'insurance':     ['emergency-contacts'],
  'clinic-receipt':['clinic-prescription'],
  'charger':       ['multitap'],
  'tooth':         ['toothpaste'],
  'blister':       ['foot-patch'],
  'nametag':       ['luggage-ribbon']
};

function migrateOnce(){
  if (get('pack_migrated_v3') !== '1'){
    migrateV3();
    set('pack_migrated_v3', '1');
  }
  if (get('pack_migrated_v4') !== '1'){
    migrateV4();
    set('pack_migrated_v4', '1');
  }
}

function migrateV3(){
  var edits = getEdits();
  var byId = {};
  ITEMS.forEach(function(it){ byId[it.id] = it; });
  var changed = false;

  Object.keys(SPLIT_MAP).forEach(function(src){
    if (one('pack_del_' + src)) return;
    var e0 = edits[src];
    if (!e0 || typeof e0 !== 'object') e0 = {};
    var self = byId[src];
    if (self && edits[src] && typeof edits[src].name === 'string' && edits[src].name.indexOf('·') >= 0){
      edits[src].name = self.name;
      if (self.note) edits[src].note = self.note; else delete edits[src].note;
      e0 = edits[src];
      changed = true;
    }
    var srcNote = has(e0, 'note') ? e0.note : ((byId[src] && byId[src].note) || '');
    var srcBuy  = has(e0, 'buy')  ? e0.buy  : ((byId[src] && byId[src].buy)  || '');
    SPLIT_MAP[src].forEach(function(cid){
      var child = byId[cid];
      if (!child) return;
      var dv = get('pack_done_' + src);
      if (dv !== null && get('pack_done_' + cid) === null){ set('pack_done_' + cid, dv); changed = true; }
      var sv = get('pack_skip_' + src);
      if (sv !== null && get('pack_skip_' + cid) === null){ set('pack_skip_' + cid, sv); changed = true; }
      var qv = get('pack_qty_' + src);
      if (qv !== null && parseInt(qv, 10) > 1 && get('pack_qty_' + cid) === null){ set('pack_qty_' + cid, qv); changed = true; }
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
    setCats(out);
  }
  var cs = getCustom(), csChanged = false;
  cs.forEach(function(c){ if (c.group === 'bag'){ c.group = 'luggage'; csChanged = true; } });
  if (csChanged) setCustom(cs);
  var ed2 = getEdits(), edChanged = false;
  Object.keys(ed2).forEach(function(k){ if (ed2[k] && ed2[k].cat === 'bag'){ ed2[k].cat = 'luggage'; edChanged = true; } });
  if (edChanged) setEdits(ed2);

  if (one('pack_t_done_room-empty')) set('pack_t_done_room-sweep', '1');
  if (one('pack_t_skip_room-empty')) set('pack_t_skip_room-sweep', '1');
  var te = getTEdits();
  if (has(te, 'room-empty')){ delete te['room-empty']; setTEdits(te); }
}

/* '기내+위탁' 항목의 위치별 완료값을 한 번 정리한다 (예전에 한 곳만 체크해 둔 값 보호) */
function migrateV4(){
  var edits = getEdits();
  ITEMS.forEach(function(it){
    var e = edits[it.id];
    var bag = normBag((e && typeof e === 'object' && has(e, 'bag')) ? e.bag : it.bag);
    if (bag !== 'both') return;
    var d = get('pack_done_' + it.id);
    if (d === null) return;
    if (get('pack_done_cabin_' + it.id) === null) set('pack_done_cabin_' + it.id, d);
    if (get('pack_done_checked_' + it.id) === null) set('pack_done_checked_' + it.id, d);
  });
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

/* ---------- offline / PWA ---------- */
function paintNet(){
  var off = false;
  try{ off = (navigator.onLine === false); }catch(e){}
  var badge = $('netBadge');
  if (badge) badge.hidden = !off;
  document.body.classList.toggle('offline', off);
}
window.addEventListener('online', function(){
  paintNet();
  toast('인터넷이 다시 연결됐어요', false);
});
window.addEventListener('offline', function(){
  paintNet();
  toast('인터넷이 끊겼어요 · 저장된 화면으로 계속 볼 수 있어요', false);
});

var swReg = null;
function initSW(){
  try{
    if (!('serviceWorker' in navigator)) return;
    var host = location.hostname;
    if (location.protocol !== 'https:' && host !== 'localhost' && host !== '127.0.0.1') return;
    navigator.serviceWorker.register('sw.js', {scope:'./'}).then(function(reg){
      swReg = reg;
      function watch(worker){
        if (!worker) return;
        worker.addEventListener('statechange', function(){
          if (worker.state === 'installed' && navigator.serviceWorker.controller){
            $('swBar').hidden = false;
          }
        });
      }
      if (reg.waiting && navigator.serviceWorker.controller) $('swBar').hidden = false;
      watch(reg.installing);
      reg.addEventListener('updatefound', function(){ watch(reg.installing); });
      var last = 0;
      document.addEventListener('visibilitychange', function(){
        if (document.visibilityState !== 'visible') return;
        var now = Date.now();
        if (now - last < 10000) return;
        last = now;
        try{ reg.update(); }catch(e){}
      });
    }).catch(function(){ /* 미니앱 화면 등 등록이 안 되는 곳은 조용히 넘어간다 */ });
    navigator.serviceWorker.addEventListener('controllerchange', function(){
      if (window.__swReloading) return;
      window.__swReloading = true;
    });
  }catch(e){}
}
$('swReload').addEventListener('click', function(){
  try{
    if (swReg && swReg.waiting) swReg.waiting.postMessage({type:'SKIP_WAITING'});
    setTimeout(function(){ location.reload(); }, 120);
  }catch(e){ location.reload(); }
});
$('swLater').addEventListener('click', function(){ $('swBar').hidden = true; });
Array.prototype.forEach.call(document.querySelectorAll('[data-dismiss]'), function(b){
  b.addEventListener('click', function(){ var el = $(b.dataset.dismiss); if (el) el.hidden = true; });
});

/* ---------- init ---------- */
window.addEventListener('scroll', function(){
  if (!document.documentElement.classList.contains('lock')) lastY = window.pageYOffset || 0;
  var nav = $('nav');
  var on = nav.getBoundingClientRect().top <= 0.5;
  if (on !== nav.classList.contains('stuck')) nav.classList.toggle('stuck', on);
}, {passive:true});

/* 돌리거나 창 크기를 바꾸면 두 열의 높이를 다시 맞춘다 */
var fitTimer = 0;
function refit(){
  if (fitTimer) return;
  fitTimer = window.requestAnimationFrame(function(){ fitTimer = 0; fitCols(); });
}
window.addEventListener('resize', refit);
window.addEventListener('orientationchange', refit);

ensureAutoBackup();
migrateOnce();
render();
paintNet();
initSW();
})();
