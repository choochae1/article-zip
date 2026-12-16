// 아티클.zip — client
const $ = (s, el = document) => el.querySelector(s);
const view = $('#view');

// ---------- persisted state (기기에만 저장) ----------
const store = {
  get: (k, d) => {
    try { return JSON.parse(localStorage.getItem('az:' + k)) ?? d; } catch { return d; }
  },
  set: (k, v) => localStorage.setItem('az:' + k, JSON.stringify(v)),
};
const read = new Set(store.get('read', []));
const saved = new Map(store.get('saved', []));
const prevSeen = store.get('seen', null); // null = 첫 방문
// 직접 추가한 링크: [{ id, url, title, summary, image, site, date, addedAt }]
const links = store.get('links', []);
const prefs = Object.assign({ mode: 'design', unreadOnly: false }, store.get('prefs', {}));

const state = { data: null, tab: 'feed', source: 'all', query: '', page: 1, newIds: new Set() };
const PAGE = 24;

// ---------- utils ----------
const esc = (s = '') => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const DAY = 864e5;
function rel(iso) {
  if (!iso) return '날짜 미상';
  const d = new Date(iso);
  const days = Math.floor((startOfDay(new Date()) - startOfDay(d)) / DAY);
  if (days <= 0) return '오늘';
  if (days === 1) return '어제';
  if (days < 7) return `${days}일 전`;
  if (days < 31) return `${Math.floor(days / 7)}주 전`;
  return `${d.getFullYear() !== new Date().getFullYear() ? d.getFullYear() + '. ' : ''}${d.getMonth() + 1}. ${d.getDate()}.`;
}
const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
function bucket(iso) {
  if (!iso) return '이전';
  const days = (startOfDay(new Date()) - startOfDay(new Date(iso))) / DAY;
  if (days < 7) return '이번 주';
  if (days < 31) return '이번 달';
  if (days < 92) return '최근 3개월';
  return '이전';
}
const srcOf = (id) => state.data?.sources.find((s) => s.id === id) || { name: id, color: '#888' };
const initial = (name) => name.replace(/^(주식회사|\(주\))\s*/, '').slice(0, 1);

let toastT;
function toastUndo(msg, undo) {
  toast(msg);
  const t = $('#toast');
  const b = document.createElement('button');
  b.className = 'toast-undo';
  b.textContent = '되돌리기';
  b.onclick = () => { undo(); t.classList.remove('show'); };
  t.append(b);
  clearTimeout(toastT);
  toastT = setTimeout(() => t.classList.remove('show'), 4000);
}
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastT);
  toastT = setTimeout(() => t.classList.remove('show'), 2000);
}

// ---------- data ----------
async function load(force = false) {
  const btn = $('#refreshBtn');
  btn.classList.add('spin');
  if (!state.data) renderSkeleton();
  try {
    const r = await fetch('/api/articles' + (force ? '?refresh=1' : ''));
    if (!r.ok) throw new Error(r.status);
    state.data = await r.json();
    markNew();
    render();
    if (force) toast(`${state.data.articles.length}개 글을 새로 불러왔어요`);
  } catch (e) {
    if (!state.data) view.innerHTML = emptyHTML('!', '불러오지 못했어요', '잠시 후 새로고침해 주세요.');
    else toast('새로고침에 실패했어요');
  } finally {
    btn.classList.remove('spin');
  }
}

function markNew() {
  const ids = state.data.articles.map((a) => a.id);
  if (prevSeen === null) {
    // 첫 방문: 최근 3일 이내 글을 NEW로
    const cut = Date.now() - 3 * DAY;
    state.newIds = new Set(state.data.articles.filter((a) => a.date && Date.parse(a.date) > cut).map((a) => a.id));
  } else {
    const seen = new Set(prevSeen);
    state.newIds = new Set(ids.filter((id) => !seen.has(id)));
  }
  // 다음 방문을 위해 지금 본 목록 저장 (이전 목록과 합쳐 최근 1500개 유지)
  store.set('seen', [...new Set([...ids, ...(prevSeen || [])])].slice(0, 1500));
}

function filtered() {
  const q = state.query.trim().toLowerCase();
  return state.data.articles.filter((a) => {
    if (state.source !== 'all' && a.source !== state.source) return false;
    if (prefs.mode === 'design' && !a.design) return false;
    if (prefs.unreadOnly && read.has(a.id)) return false;
    if (q) {
      const hay = `${a.title} ${a.summary} ${srcOf(a.source).name} ${(a.tags || []).join(' ')}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

// ---------- render ----------
function render() {
  document.querySelectorAll('.tab').forEach((t, i) => {
    const on = t.dataset.tab === state.tab;
    t.classList.toggle('is-active', on);
    t.setAttribute('aria-selected', on);
  });
  const badge = $('#savedBadge');
  badge.textContent = saved.size;
  badge.classList.toggle('show', saved.size > 0);
  if (!state.data) return;
  if (state.tab === 'feed') renderFeed();
  else if (state.tab === 'saved') renderSaved();
  else if (state.tab === 'links') renderLinks();
  else renderSources();
}

function renderSkeleton() {
  view.innerHTML = `<div class="page-head"><h1>Today's Read</h1></div><div class="filters" style="height:54px"></div>${'<div class="skel-row"></div>'.repeat(6)}`;
}

const heartSVG = '<svg viewBox="0 0 24 24"><path d="M12 20.5s-7.5-4.6-9-9.6C2 7.6 4.2 4.5 7.4 4.5c1.9 0 3.5 1 4.6 2.6 1.1-1.6 2.7-2.6 4.6-2.6 3.2 0 5.4 3.1 4.4 6.4-1.5 5-9 9.6-9 9.6z"/></svg>';
const arrowSVG = '<svg viewBox="0 0 24 24"><path d="M8 16L16 8M10 8h6v6"/></svg>';
const pad = (n) => String(n).padStart(3, '0');

function headHTML() {
  const { articles, sources } = state.data;
  const ok = sources.filter((s) => s.status === 'ok').length;
  const newAll = state.newIds.size;
  const unread = articles.filter((a) => a.design && !read.has(a.id)).length;
  const updated = new Date(state.data.updatedAt).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' });
  const dateStr = new Date().toLocaleDateString('ko-KR', { month: 'long', day: 'numeric', weekday: 'long' });
  return `
  <section class="page-head enter">
    <h1>Today's Read</h1>
    <p>디자인 블로그 ${ok}곳의 새 글을 모았어요.</p>
    <div class="page-meta">
      <span>${esc(dateStr)}</span><i></i>
      ${newAll ? `<b class="new-count">새 글 ${newAll}개</b><i></i>` : ''}
      <span>안 읽은 글 <b>${unread}</b></span><i></i>
      <span>${updated} 업데이트</span>
    </div>
  </section>`;
}

function filtersHTML() {
  const base = state.data.articles.filter((a) => prefs.mode !== 'design' || a.design);
  const counts = {};
  base.forEach((a) => (counts[a.source] = (counts[a.source] || 0) + 1));
  const tabs = state.data.sources.filter((s) => s.status === 'ok' && counts[s.id]).sort((a, b) => counts[b.id] - counts[a.id]);
  return `
  <div class="filters enter" style="--i:1">
    <div class="tabs" id="chips">
      <button class="ftab ${state.source === 'all' ? 'is-active' : ''}" data-src="all">전체<span class="n">${base.length}</span></button>
      ${tabs.map((s) => `<button class="ftab ${state.source === s.id ? 'is-active' : ''}" data-src="${s.id}">${esc(s.name)}<span class="n">${counts[s.id]}</span></button>`).join('')}
    </div>
    <div class="opts">
      <button class="opt ${prefs.mode === 'design' ? 'is-on' : ''}" id="modeToggle" aria-pressed="${prefs.mode === 'design'}"><span class="box"></span>디자인</button>
      <button class="opt ${prefs.unreadOnly ? 'is-on' : ''}" id="unreadToggle" aria-pressed="${prefs.unreadOnly}"><span class="box"></span>안 읽음</button>
    </div>
  </div>`;
}

function rowHTML(a, n, i) {
  const s = srcOf(a.source);
  const isSaved = saved.has(a.id);
  const isNew = state.newIds.has(a.id) && !read.has(a.id);
  const fb = `<div class="fallback" style="background:${s.color}">${esc(initial(s.name))}</div>`;
  const thumb = a.image ? `<div class="thumb"><img src="${esc(a.image)}" alt="" loading="lazy" referrerpolicy="no-referrer" data-fb="${esc(fb)}"></div>` : '';
  return `
  <a class="row enter ${a.image ? '' : 'no-img'} ${read.has(a.id) ? 'is-read' : ''}" style="--i:${Math.min(i, 12) + 2}" href="${esc(a.url)}" target="_blank" rel="noopener" data-id="${esc(a.id)}">
    <span class="num">${pad(n)}</span>
    <div class="body">
      <h3>${esc(a.title)}</h3>
      ${a.summary ? `<p>${esc(a.summary)}</p>` : ''}
      <div class="meta">
        ${isNew ? '<span class="new">NEW</span>' : ''}
        <span class="src">${esc(s.name)}</span><span>${rel(a.date)}</span>
        <button class="save-btn ${isSaved ? 'is-saved' : ''}" data-save="${esc(a.id)}" aria-label="${isSaved ? '저장 취소' : '나중에 읽기'}">${heartSVG}</button>
      </div>
    </div>
    ${thumb}
  </a>`;
}

function shortcutsHTML() {
  const links = state.data.sources.filter((s) => s.status !== 'ok');
  if (!links.length) return '';
  return `
  <div class="group-head"><h2>Shortcuts</h2><span>${links.length}</span></div>
  ${links.map((s, i) => `
    <a class="link-row" href="${esc(s.home)}" target="_blank" rel="noopener">
      <span class="num">${pad(i + 1)}</span>
      <div><b>${esc(s.name)}</b><small>자동 수집이 어려워 바로가기로 제공</small></div>
      <span class="go">바로가기${arrowSVG}</span>
    </a>`).join('')}`;
}

const BUCKET_EN = { '이번 주': 'This week', '이번 달': 'This month', '최근 3개월': 'Last 3 months', '이전': 'Earlier' };

function renderFeed() {
  const list = filtered();
  const searching = !!state.query.trim();
  let html = (searching ? '' : headHTML()) + filtersHTML();
  if (!list.length) {
    html += emptyHTML('∅', searching ? `“${esc(state.query)}” 검색 결과가 없어요` : '모두 읽었어요', searching ? '다른 키워드로 찾아보세요.' : '새 글이 올라오면 여기에 모아둘게요.');
    view.innerHTML = html + (searching ? '' : shortcutsHTML());
    return bindFeed();
  }
  const shown = list.slice(0, state.page * PAGE);
  let cur = null;
  shown.forEach((a, i) => {
    const b = searching ? 'Results' : BUCKET_EN[bucket(a.date)];
    if (b !== cur) {
      const n = searching ? list.length : list.filter((x) => BUCKET_EN[bucket(x.date)] === b).length;
      html += `<div class="group-head"><h2>${b}</h2><span>${n}</span></div>`;
      cur = b;
    }
    html += rowHTML(a, i + 1, i);
  });
  if (list.length > shown.length) html += `<button class="more-btn" id="moreBtn">더 보기 · ${list.length - shown.length}</button>`;
  if (!searching) html += shortcutsHTML();
  view.innerHTML = html;
  bindFeed();
}

function renderSaved() {
  const items = [...saved.values()].sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0));
  let html = `<section class="page-head enter"><h1>Saved</h1><p>나중에 읽으려고 담아둔 글 ${items.length}개</p></section>`;
  if (!items.length) html += `<div class="filters" style="padding:0;border-bottom:0"></div>` + emptyHTML('♡', '아직 저장한 글이 없어요', '글 옆의 하트를 눌러 나중에 읽을 글을 모아보세요.');
  else html += `<div class="group-head" style="padding-top:0"><h2>All</h2><span>${items.length}</span></div>` + items.map((a, i) => rowHTML(a, i + 1, i)).join('');
  view.innerHTML = html;
  bindCards();
}

function renderSources() {
  const order = { ok: 0, error: 1, link: 2 };
  const src = [...state.data.sources].sort((a, b) => order[a.status] - order[b.status]);
  const ok = src.filter((s) => s.status === 'ok').length;
  const label = { ok: '수집 중', link: '바로가기', error: '오류' };
  view.innerHTML = `
    <section class="page-head enter"><h1>Sources</h1><p>${src.length}곳 중 ${ok}곳 자동 수집 · 30분마다 갱신</p></section>
    <div class="group-head" style="padding-top:0"><h2>Blogs</h2><span>${src.length}</span></div>
    ${src.map((s, i) => `
      <a class="link-row enter" style="--i:${Math.min(i, 12)}" href="${esc(s.home)}" target="_blank" rel="noopener">
        <span class="num">${pad(i + 1)}</span>
        <div><b>${esc(s.name)}</b><small>${s.status === 'ok' ? `최근 글 ${s.count}개` : esc(s.reason || '')}</small></div>
        <span class="status ${s.status}">${label[s.status]}</span>
      </a>`).join('')}`;
}

const xSVG = '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>';
const hostOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; } };

function linkRowHTML(l, n, i) {
  const fb = `<div class="fallback" style="background:var(--ink)">${esc(initial(l.site || hostOf(l.url)))}</div>`;
  const thumb = l.image ? `<div class="thumb"><img src="${esc(l.image)}" alt="" loading="lazy" referrerpolicy="no-referrer" data-fb="${esc(fb)}"></div>` : '';
  return `
  <a class="row enter ${l.image ? '' : 'no-img'} ${read.has(l.id) ? 'is-read' : ''} ${l.loading ? 'is-loading' : ''}" style="--i:${Math.min(i, 12) + 2}" href="${esc(l.url)}" target="_blank" rel="noopener" data-id="${esc(l.id)}">
    <span class="num">${pad(n)}</span>
    <div class="body">
      <h3>${esc(l.loading ? '제목 불러오는 중…' : l.title)}</h3>
      ${l.summary ? `<p>${esc(l.summary)}</p>` : ''}
      <div class="meta">
        <span class="src">${esc(l.site || hostOf(l.url))}</span><span>${rel(new Date(l.addedAt).toISOString())} 추가</span>
        <button class="save-btn del-btn" data-del-link="${esc(l.id)}" aria-label="링크 삭제">${xSVG}</button>
      </div>
    </div>
    ${thumb}
  </a>`;
}

function renderLinks() {
  view.innerHTML = `
    <section class="page-head enter"><h1>My Links</h1><p>브런치, 미디엄처럼 직접 찾은 글을 링크로 모아두세요.</p></section>
    <form class="add-form enter" id="addForm" style="--i:1" autocomplete="off" novalidate>
      <div class="add-row">
        <input id="addUrl" type="text" inputmode="url" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="done" placeholder="링크 붙여넣기 (https://…)">
        <button type="submit" class="add-btn">저장</button>
      </div>
      <input id="addTitle" type="text" placeholder="제목 (선택 · 비우면 자동으로 읽어와요)">
    </form>
    ${links.length
      ? `<div class="group-head"><h2>Saved links</h2><span>${links.length}</span></div>` + links.map((l, i) => linkRowHTML(l, i + 1, i)).join('')
      : emptyHTML('+', '아직 추가한 링크가 없어요', '읽고 싶은 글의 링크를 위에 붙여넣어 보세요.')}`;
  bindCards();
  $('#addForm').addEventListener('submit', addLink);
}

function normalize(raw) {
  let s = raw.trim();
  if (!s) return null;
  if (!/^https?:\/\//i.test(s)) s = 'https://' + s;
  try { const u = new URL(s); u.hash = ''; return /\./.test(u.hostname) ? u.toString() : null; } catch { return null; }
}

async function addLink(e) {
  e.preventDefault();
  const url = normalize($('#addUrl').value);
  const custom = $('#addTitle').value.trim();
  if (!url) return toast('올바른 링크를 넣어주세요');
  const id = 'link:' + url;
  if (links.some((l) => l.id === id)) return toast('이미 추가한 링크예요');
  const item = { id, url, title: custom || hostOf(url), summary: '', image: '', site: hostOf(url), date: null, addedAt: Date.now(), loading: !custom };
  links.unshift(item);
  store.set('links', links);
  renderLinks();
  toast('링크를 추가했어요');
  try {
    const r = await fetch('/api/meta?url=' + encodeURIComponent(url));
    if (r.ok) {
      const m = await r.json();
      Object.assign(item, { summary: m.summary || '', image: m.image || '', site: m.site || item.site, date: m.date });
      if (!custom) item.title = m.title || item.title;
    }
  } catch {}
  delete item.loading;
  store.set('links', links);
  if (state.tab === 'links') renderLinks();
}

const emptyHTML = (glyph, title, body) =>
  `<div class="empty enter"><div class="glyph">${glyph}</div><h3>${title}</h3><p>${body}</p></div>`;

// ---------- interactions ----------
function bindFeed() {
  bindCards();
  $('#modeToggle')?.addEventListener('click', () => {
    prefs.mode = prefs.mode === 'design' ? 'all' : 'design';
    store.set('prefs', prefs);
    state.page = 1;
    state.source = 'all';
    render();
  });
  $('#unreadToggle')?.addEventListener('click', () => {
    prefs.unreadOnly = !prefs.unreadOnly;
    store.set('prefs', prefs);
    state.page = 1;
    render();
  });
  $('#chips')?.addEventListener('click', (e) => {
    const c = e.target.closest('.ftab');
    if (!c) return;
    state.source = c.dataset.src;
    state.page = 1;
    const x = $('#chips').scrollLeft;
    render();
    $('#chips').scrollLeft = x;
    $('#chips .is-active')?.scrollIntoView({ inline: 'nearest', block: 'nearest', behavior: 'smooth' });
  });
  $('#moreBtn')?.addEventListener('click', () => {
    const y = window.scrollY;
    state.page++;
    render();
    window.scrollTo(0, y);
  });
}

function bindCards() {
  view.querySelectorAll('img[data-fb]').forEach((img) => {
    img.addEventListener('error', () => (img.outerHTML = img.dataset.fb), { once: true });
  });
}

view.addEventListener('click', (e) => {
  const del = e.target.closest('[data-del-link]');
  if (del) {
    e.preventDefault();
    e.stopPropagation();
    const i = links.findIndex((l) => l.id === del.dataset.delLink);
    if (i > -1) {
      const [gone] = links.splice(i, 1);
      store.set('links', links);
      renderLinks();
      toastUndo('링크를 삭제했어요', () => {
        links.splice(i, 0, gone);
        store.set('links', links);
        if (state.tab === 'links') renderLinks();
      });
    }
    return;
  }
  const save = e.target.closest('[data-save]');
  if (save) {
    e.preventDefault();
    e.stopPropagation();
    const id = save.dataset.save;
    if (saved.has(id)) {
      saved.delete(id);
      toast('저장함에서 뺐어요');
    } else {
      const a = state.data.articles.find((x) => x.id === id);
      if (a) saved.set(id, { ...a, savedAt: Date.now() });
      toast('저장함에 담았어요');
    }
    store.set('saved', [...saved]);
    save.classList.toggle('is-saved', saved.has(id));
    save.classList.remove('pop');
    void save.offsetWidth;
    save.classList.add('pop');
    const badge = $('#savedBadge');
    badge.textContent = saved.size;
    badge.classList.toggle('show', saved.size > 0);
    if (state.tab === 'saved') renderSaved();
    return;
  }
  const card = e.target.closest('[data-id]');
  if (card) {
    read.add(card.dataset.id);
    store.set('read', [...read].slice(-3000));
    setTimeout(() => card.classList.add('is-read'), 300);
  }
});

document.querySelectorAll('.tab').forEach((t) =>
  t.addEventListener('click', () => {
    if (state.tab === t.dataset.tab) return window.scrollTo({ top: 0, behavior: 'smooth' });
    state.tab = t.dataset.tab;
    window.scrollTo(0, 0);
    render();
  }),
);

$('#refreshBtn').addEventListener('click', () => load(true));

const searchWrap = $('#searchWrap');
const searchInput = $('#searchInput');
$('#searchBtn').addEventListener('click', () => {
  const open = !searchWrap.classList.contains('is-open');
  searchWrap.classList.toggle('is-open', open);
  $('#searchBtn').classList.toggle('is-on', open);
  if (open) {
    if (state.tab !== 'feed') { state.tab = 'feed'; render(); }
    setTimeout(() => searchInput.focus(), 150);
  } else {
    searchInput.value = '';
    state.query = '';
    render();
  }
});
let qT;
searchInput.addEventListener('input', () => {
  clearTimeout(qT);
  qT = setTimeout(() => {
    state.query = searchInput.value;
    state.page = 1;
    render();
  }, 120);
});
searchInput.addEventListener('keydown', (e) => e.key === 'Escape' && $('#searchBtn').click());

render();
load();
