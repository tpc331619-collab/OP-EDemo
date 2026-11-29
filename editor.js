(function () {
  const STORAGE_KEY = 'op-edemo-editor-draft';
  let originalData = JSON.parse(JSON.stringify(window.MANUAL_DATA || {
    brand: '操作手冊',
    shortTitle: '產品操作說明書',
    title: '產品操作說明書',
    meta: ['適用對象：全體同仁'],
    intro: '',
    footer: '',
    sections: [],
  }));

  let currentFileName = 'visitor-proxy.js';
  let state;
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    state = saved ? JSON.parse(saved) : JSON.parse(JSON.stringify(originalData));
  } catch {
    state = JSON.parse(JSON.stringify(originalData));
  }

  const formEl = document.getElementById('editorForm');
  const previewRoot = document.getElementById('previewRoot');
  const previewFrame = document.getElementById('previewFrame');
  const statusEl = document.getElementById('edStatus');
  const undoBtn = document.getElementById('undoBtn');
  const collapsed = { meta: true, sections: {} };
  const undoStack = [];
  let lastInputSnap = 0;

  function updateUndoBtn() {
    undoBtn.disabled = undoStack.length === 0;
  }

  function pushHistory() {
    undoStack.push(JSON.stringify(state));
    if (undoStack.length > 50) undoStack.shift();
    updateUndoBtn();
  }

  function performUndo() {
    if (!undoStack.length) return;
    state = JSON.parse(undoStack.pop());
    updateUndoBtn();
    renderEditor();
    statusEl.textContent = '已復原上一步';
  }

  function getSecKey(sec, idx) {
    return sec.id || `idx-${idx}`;
  }

  (state.sections || []).forEach((s, idx) => {
    collapsed.sections[getSecKey(s, idx)] = true;
  });

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function escapeAttr(str) {
    return escapeHtml(str).replace(/"/g, '&quot;');
  }

  function formatInline(text) {
    let s = escapeHtml(text);
    s = s.replace(/\*\*([\s\S]+?)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/==([\s\S]+?)==/g, '<mark>$1</mark>');
    s = s.replace(/`(.+?)`/g, '<code>$1</code>');
    s = s.replace(/\[紅\]([\s\S]+?)\[\/紅\]/g, '<span class="tc-red">$1</span>');
    s = s.replace(/\[藍\]([\s\S]+?)\[\/藍\]/g, '<span class="tc-blue">$1</span>');
    s = s.replace(/\[綠\]([\s\S]+?)\[\/綠\]/g, '<span class="tc-green">$1</span>');
    s = s.replace(/\[橘\]([\s\S]+?)\[\/橘\]/g, '<span class="tc-orange">$1</span>');
    s = s.replace(/\[小\]([\s\S]+?)\[\/小\]/g, '<span class="ts-sm">$1</span>');
    s = s.replace(/\[大\]([\s\S]+?)\[\/大\]/g, '<span class="ts-lg">$1</span>');
    s = s.replace(/\[特大\]([\s\S]+?)\[\/特大\]/g, '<span class="ts-xl">$1</span>');
    s = s.replace(/\[底線\]([\s\S]+?)\[\/底線\]/g, '<span class="fmt-underline">$1</span>');
    s = s.replace(/\[紅框\]([\s\S]+?)\[\/紅框\]/g, '<span class="fmt-redbox">$1</span>');
    s = s.replace(/\[色:(#[0-9a-fA-F]{6})\]([\s\S]+?)\[\/色\]/g, '<span style="color:$1">$2</span>');
    s = s.replace(/\[底:(#[0-9a-fA-F]{6})\]([\s\S]+?)\[\/底\]/g, '<span class="fmt-bg" style="background:$1">$2</span>');
    s = s.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
    s = s.replace(/\r?\n/g, '<br />');
    return s;
  }

  const CALLOUT_ICONS = { info: 'ℹ️', tip: '✅', warning: '⚠️', danger: '🚨', example: '📌' };

  function renderPreviewList(items, ordered, start, redBox) {
    const tag = ordered ? 'ol' : 'ul';
    const startAttr = ordered && Number(start) > 1 ? ` start="${Number(start)}"` : '';
    const clsAttr = redBox ? ' class="list-redbox"' : '';
    const lis = (items || [])
      .map((item) => {
        if (typeof item === 'string') return `<li>${formatInline(item)}</li>`;
        const label = item.label ? `<strong>${formatInline(item.label)}：</strong>` : '';
        const text = item.text ? formatInline(item.text) : '';
        const imgHtml = item.image
          ? `<figure class="doc-figure" style="margin:10px 0 6px;"><img src="${escapeHtml(item.image)}" alt="${escapeAttr(item.label || '步驟圖片')}" /></figure>`
          : '';
        const children = item.children?.length ? renderPreviewList(item.children, item.ordered) : '';
        return `<li>${label}${text}${imgHtml}${children}</li>`;
      })
      .join('');
    return `<${tag}${startAttr}${clsAttr}>${lis}</${tag}>`;
  }

  function renderPreviewBlock(b, sIdx, bIdx) {
    let html = '';
    switch (b.type) {
      case 'paragraph':
        html = `<p>${formatInline(b.text)}</p>`;
        break;
      case 'heading':
        html = `<h3>${formatInline(b.text)}</h3>`;
        break;
      case 'list':
        html = renderPreviewList(b.items, b.ordered, b.start, b.redBox);
        break;
      case 'callout': {
        const v = b.variant || 'info';
        const icon = b.icon !== undefined && b.icon !== '' ? b.icon : (CALLOUT_ICONS[v] || '');
        const title = b.title ? `<div class="callout-title">${icon ? `<span>${escapeHtml(icon)}</span>` : ''}${formatInline(b.title)}</div>` : '';
        const body = Array.isArray(b.body)
          ? b.body.map((p) => `<p>${formatInline(p)}</p>`).join('')
          : `<p>${formatInline(b.body || '')}</p>`;
        html = `<div class="callout callout-${escapeHtml(v)}">${title}${body}</div>`;
        break;
      }
      case 'table': {
        const ths = (b.headers || []).map((h) => `<th>${formatInline(h)}</th>`).join('');
        const trs = (b.rows || []).map((r) => `<tr>${r.map((c) => `<td>${formatInline(c)}</td>`).join('')}</tr>`).join('');
        html = `<div class="table-wrap"><table><thead><tr>${ths}</tr></thead><tbody>${trs}</tbody></table></div>`;
        break;
      }
      case 'image': {
        const fig1 = b.src
          ? `<figure class="doc-figure"><img src="${escapeHtml(b.src)}" alt="${escapeAttr(b.caption || '說明圖片')}" />${b.caption ? `<figcaption>${formatInline(b.caption)}</figcaption>` : ''}</figure>`
          : `<p style="color:#94a3b8;">（尚未設定圖片 1）</p>`;
        if (b.twoCol || b.src2) {
          const fig2 = b.src2
            ? `<figure class="doc-figure"><img src="${escapeHtml(b.src2)}" alt="${escapeAttr(b.caption2 || '說明圖片 2')}" />${b.caption2 ? `<figcaption>${formatInline(b.caption2)}</figcaption>` : ''}</figure>`
            : `<p style="color:#94a3b8;">（尚未設定圖片 2）</p>`;
          html = `<div class="doc-figure-row">${fig1}${fig2}</div>`;
        } else {
          html = b.src ? fig1 : `<p style="color:#94a3b8;">（尚未設定圖片）</p>`;
        }
        break;
      }
      default:
        return '';
    }
    return `<div class="pv-jump" data-pv-sec="${sIdx}" data-pv-blk="${bIdx}" title="點擊跳至左邊編輯">${html}</div>`;
  }

  function renderPreviewCover() {
    const c = state.cover;
    if (!c || !c.enabled) return '';
    const hasBottom = c.meta || c.copyright;
    return `
      <section class="doc-cover">
        <div class="doc-cover-banner"></div>
        <div class="doc-cover-body">
          ${c.eyebrow ? `<div class="doc-cover-eyebrow">${formatInline(c.eyebrow)}</div>` : ''}
          <h1 class="doc-cover-title">${formatInline(c.title || state.title)}</h1>
          ${c.subtitle ? `<div class="doc-cover-sub">${formatInline(c.subtitle)}</div>` : ''}
        </div>
        ${hasBottom ? `<div class="doc-cover-bottom">${c.meta ? `<div class="doc-cover-meta">${formatInline(c.meta)}</div>` : ''}${c.copyright ? `<div class="doc-cover-copyright">${formatInline(c.copyright)}</div>` : ''}</div>` : '<div></div>'}
      </section>
    `;
  }

  function renderPreviewTocPage() {
    if (!state.showTocPage) return '';
    const items = [];
    (state.sections || []).forEach((sec) => {
      const cls = sec.isPart ? ' class="doc-toc-part"' : '';
      items.push(`<li${cls}><span>${formatInline(sec.title)}</span></li>`);
      (sec.blocks || []).forEach((b) => {
        if (b.type === 'heading') {
          items.push(`<li class="doc-toc-sub"><span>${formatInline(b.text)}</span></li>`);
        }
      });
    });
    return `
      <section class="doc-toc-page">
        <h2>目錄</h2>
        <ul class="doc-toc-list">${items.join('')}</ul>
      </section>
    `;
  }

  function renderPreview() {
    const badges = (state.meta || []).filter(Boolean).map((m) => `<span class="badge">${formatInline(m)}</span>`).join('');
    const metaHidden = collapsed.meta ? ' style="display:none;"' : '';
    const metaDim = collapsed.meta ? ' pv-dimmed' : '';
    const secs = (state.sections || [])
      .map((s, idx) => {
        const key = getSecKey(s, idx);
        const isCol = Boolean(collapsed.sections[key]);
        const arrow = isCol ? '▸' : '▾';
        const secDim = isCol ? ' pv-dimmed' : '';
        if (s.isPart) {
          const partBody = isCol || !s.intro ? '' : `<p class="doc-intro">${formatInline(s.intro)}</p>`;
          return `<section class="doc-section doc-part${secDim}" data-pv-key="${escapeAttr(key)}"><h1 data-pv-toggle="${escapeAttr(key)}" style="cursor:pointer;" title="點擊收折/展開">${arrow} ${formatInline(s.title)}</h1>${partBody}</section>`;
        }
        const bodyHtml = isCol ? '' : (s.blocks || []).map((b, bIdx) => renderPreviewBlock(b, idx, bIdx)).join('');
        return `<section class="doc-section${secDim}" data-pv-key="${escapeAttr(key)}"><h2 data-pv-toggle="${escapeAttr(key)}" style="cursor:pointer;" title="點擊收折/展開">${arrow} ${formatInline(s.title)}</h2>${bodyHtml}</section>`;
      })
      .join('');
    const metaArrow = collapsed.meta ? '▸' : '▾';
    previewRoot.innerHTML = `
      ${renderPreviewCover()}
      ${renderPreviewTocPage()}
      <header class="doc-header${metaDim}" data-pv-key="meta">
        <h1 class="doc-title" data-pv-toggle="meta" style="cursor:pointer;" title="點擊收折/展開">${metaArrow} ${formatInline(state.title)}</h1>
        <div${metaHidden}>
          ${badges ? `<div class="doc-meta">${badges}</div>` : ''}
          ${state.intro ? `<p class="doc-intro">${formatInline(state.intro)}</p>` : ''}
        </div>
      </header>
      ${secs}
      ${state.footer ? `<footer class="manual-footer">${formatInline(state.footer)}</footer>` : ''}
    `;
    const raw = JSON.stringify(state);
    const mb = (new Blob([raw]).size / (1024 * 1024)).toFixed(2);
    try {
      localStorage.setItem(STORAGE_KEY, raw);
      if (Number(mb) >= 4) {
        statusEl.style.color = '#fbbf24';
        statusEl.textContent = `⚠️ 暫存將滿 (${mb} / 5 MB)`;
      } else {
        statusEl.style.color = '#93c5fd';
        statusEl.textContent = `已暫存 (${mb} / 5 MB)`;
      }
      window._quotaWarned = false;
    } catch {
      statusEl.style.color = '#f87171';
      statusEl.textContent = `🚨 超過 5 MB 上限 (${mb} MB)，請直接按「佈署」存檔！`;
      if (!window._quotaWarned) {
        window._quotaWarned = true;
        alert(`目前圖片總容量已達 ${mb} MB，超過瀏覽器 5 MB 草稿暫存上限！\n編輯仍可繼續，但請務必按右上角「佈署」存檔，勿直接重整網頁。`);
      }
    }
  }

  function moveItem(arr, idx, dir) {
    const target = idx + dir;
    if (target < 0 || target >= arr.length) return;
    [arr[idx], arr[target]] = [arr[target], arr[idx]];
  }

  function renderEditor() {
    const sectionsHtml = (state.sections || [])
      .map((sec, sIdx) => {
        const blocksHtml = (sec.blocks || [])
          .map((blk, bIdx) => {
            let inner = '';
            if (blk.type === 'paragraph' || blk.type === 'heading') {
              inner = `<textarea class="ed-textarea" data-sec="${sIdx}" data-blk="${bIdx}" data-field="text">${escapeHtml(blk.text)}</textarea>`;
            } else if (blk.type === 'callout') {
              const bodyStr = Array.isArray(blk.body) ? blk.body.join('\n') : (blk.body || '');
              inner = `
                <div class="ed-row">
                  <select class="ed-select" style="width:auto;" data-sec="${sIdx}" data-blk="${bIdx}" data-field="variant">
                    <option value="info" ${blk.variant === 'info' ? 'selected' : ''}>ℹ️ 藍：資訊</option>
                    <option value="tip" ${blk.variant === 'tip' ? 'selected' : ''}>✅ 綠：提示/正向</option>
                    <option value="warning" ${blk.variant === 'warning' ? 'selected' : ''}>⚠️ 黃：提醒/注意</option>
                    <option value="danger" ${blk.variant === 'danger' ? 'selected' : ''}>🚨 紅：重要警告</option>
                    <option value="example" ${blk.variant === 'example' ? 'selected' : ''}>📌 灰：情境範例</option>
                  </select>
                  <input class="ed-input" style="flex:1;" placeholder="提醒框標題" value="${escapeAttr(blk.title || '')}" data-sec="${sIdx}" data-blk="${bIdx}" data-field="title" />
                </div>
                <textarea class="ed-textarea" placeholder="提醒內容" data-sec="${sIdx}" data-blk="${bIdx}" data-field="body">${escapeHtml(bodyStr)}</textarea>
              `;
            } else if (blk.type === 'list') {
              const itemsHtml = (blk.items || [])
                .map((it, iIdx) => {
                  const lbl = typeof it === 'string' ? '' : (it.label || '');
                  const txt = typeof it === 'string' ? it : (it.text || '');
                  const imgSrc = typeof it === 'string' ? '' : (it.image || '');
                  const showImg = Boolean(imgSrc || (typeof it === 'object' && it._showImg));
                  const imgBox = showImg
                    ? `
                      <div class="ed-paste-zone" tabindex="0" data-sec="${sIdx}" data-blk="${bIdx}" data-item="${iIdx}" style="grid-column:1/-1;border:1.5px dashed #94a3b8;border-radius:6px;padding:6px 10px;background:#f8fafc;display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:0.8rem;color:#475569;margin-bottom:4px;">
                        <span>點此按 <strong>Ctrl+V</strong> 貼截圖，或</span>
                        <label class="ed-btn-sm" style="display:inline-block;">
                          📁 上傳圖片
                          <input type="file" accept="image/*" hidden data-img-upload="1" data-sec="${sIdx}" data-blk="${bIdx}" data-item="${iIdx}" />
                        </label>
                        ${imgSrc ? `<span style="color:#16a34a;font-weight:600;">✓ 已附圖</span><button type="button" class="ed-btn-sm ed-btn-danger" data-action="del-item-img" data-sec="${sIdx}" data-blk="${bIdx}" data-item="${iIdx}">移除圖片</button>` : ''}
                      </div>
                    `
                    : '';
                  return `
                    <div class="ed-list-item" style="grid-template-columns:130px 1fr auto auto;">
                      <input class="ed-input" placeholder="項目標題(選填)" value="${escapeAttr(lbl)}" data-sec="${sIdx}" data-blk="${bIdx}" data-item="${iIdx}" data-lfield="label" />
                      <textarea class="ed-textarea" style="min-height:46px;" placeholder="項目內容" data-sec="${sIdx}" data-blk="${bIdx}" data-item="${iIdx}" data-lfield="text">${escapeHtml(txt)}</textarea>
                      <button type="button" class="ed-btn-sm" data-action="toggle-item-img" data-sec="${sIdx}" data-blk="${bIdx}" data-item="${iIdx}" title="在此項目下方插入圖片">${imgSrc ? '🖼️✓' : '🖼️'}</button>
                      <button type="button" class="ed-btn-sm ed-btn-danger" data-action="del-item" data-sec="${sIdx}" data-blk="${bIdx}" data-item="${iIdx}">✕</button>
                      ${imgBox}
                    </div>
                  `;
                })
                .join('');
              inner = `
                <div class="ed-row">
                  <label style="font-size:0.82rem;display:flex;align-items:center;gap:4px;">
                    <input type="checkbox" ${blk.ordered ? 'checked' : ''} data-sec="${sIdx}" data-blk="${bIdx}" data-field="ordered" />
                    顯示編號 (1. 2. 3.)
                  </label>
                  <label style="font-size:0.82rem;display:flex;align-items:center;gap:4px;color:#dc2626;font-weight:600;">
                    <input type="checkbox" ${blk.redBox ? 'checked' : ''} data-sec="${sIdx}" data-blk="${bIdx}" data-field="redBox" />
                    紅框外框
                  </label>
                  ${blk.ordered ? `<label style="font-size:0.82rem;display:flex;align-items:center;gap:4px;">起始編號<input type="number" min="1" class="ed-input" style="width:62px;padding:3px 6px;" value="${Number(blk.start) || 1}" data-sec="${sIdx}" data-blk="${bIdx}" data-field="start" /></label>` : ''}
                  <button class="ed-btn-sm" data-action="add-item" data-sec="${sIdx}" data-blk="${bIdx}">＋ 新增條列</button>
                </div>
                ${itemsHtml}
              `;
            } else if (blk.type === 'table') {
              const textVal = [
                (blk.headers || []).join(' | '),
                ...(blk.rows || []).map((r) => r.join(' | ')),
              ].join('\n');
              inner = `
                <div class="ed-hint" style="margin-bottom:4px;">第一行為表頭，每欄用 <code>|</code> 分隔</div>
                <textarea class="ed-textarea" data-sec="${sIdx}" data-blk="${bIdx}" data-field="tableText">${escapeHtml(textVal)}</textarea>
              `;
            } else if (blk.type === 'image') {
              const show2 = Boolean(blk.twoCol || blk.src2);
              const box2 = show2
                ? `
                  <div style="margin-top:10px;padding-top:10px;border-top:1px dashed #cbd5e1;">
                    <div class="ed-paste-zone" tabindex="0" data-sec="${sIdx}" data-blk="${bIdx}" data-slot="2" style="border:2px dashed #94a3b8;border-radius:8px;padding:12px;text-align:center;background:#f8fafc;cursor:pointer;margin-bottom:8px;">
                      <div style="font-size:0.85rem;color:#475569;margin-bottom:6px;"><strong>右側圖片 2：</strong>點這裡按 <strong>Ctrl + V</strong> 貼上截圖，或：</div>
                      <label class="ed-btn-sm" style="display:inline-block;">
                        📁 上傳圖片 2
                        <input type="file" accept="image/*" hidden data-img-upload="1" data-sec="${sIdx}" data-blk="${bIdx}" data-slot="2" />
                      </label>
                    </div>
                    <input class="ed-input" style="margin-bottom:6px;" placeholder="圖片 2 說明 / 圖說（選填）" value="${escapeAttr(blk.caption2 || '')}" data-sec="${sIdx}" data-blk="${bIdx}" data-field="caption2" />
                    <input class="ed-input" placeholder="或手動貼圖片 2 網址 / 路徑" value="${escapeAttr(blk.src2 || '')}" data-sec="${sIdx}" data-blk="${bIdx}" data-field="src2" />
                  </div>
                `
                : '';
              inner = `
                <div class="ed-row">
                  <label style="font-size:0.82rem;font-weight:600;display:flex;align-items:center;gap:5px;cursor:pointer;">
                    <input type="checkbox" ${show2 ? 'checked' : ''} data-sec="${sIdx}" data-blk="${bIdx}" data-field="twoCol" />
                    並排 2 張圖片
                  </label>
                </div>
                <div class="ed-paste-zone" tabindex="0" data-sec="${sIdx}" data-blk="${bIdx}" data-slot="1" style="border:2px dashed #94a3b8;border-radius:8px;padding:12px;text-align:center;background:#f8fafc;cursor:pointer;margin-bottom:8px;">
                  <div style="font-size:0.85rem;color:#475569;margin-bottom:6px;">點這裡按 <strong>Ctrl + V</strong> 直接貼上截圖，或選擇圖片檔：</div>
                  <label class="ed-btn-sm" style="display:inline-block;">
                    📁 上傳圖片
                    <input type="file" accept="image/*" hidden data-img-upload="1" data-sec="${sIdx}" data-blk="${bIdx}" data-slot="1" />
                  </label>
                </div>
                <input class="ed-input" style="margin-bottom:6px;" placeholder="圖片說明 / 圖說（選填）" value="${escapeAttr(blk.caption || '')}" data-sec="${sIdx}" data-blk="${bIdx}" data-field="caption" />
                <input class="ed-input" placeholder="或手動貼圖片網址 / 相對路徑（如 images/step1.png）" value="${escapeAttr(blk.src || '')}" data-sec="${sIdx}" data-blk="${bIdx}" data-field="src" />
                ${box2}
              `;
            }

            const typeNames = { paragraph: '段落', heading: '子標題', list: '條列清單', callout: '提醒標示框', table: '表格', image: '圖片 / 截圖' };
            return `
              <div class="ed-block" draggable="true" data-drag-blk="1" data-sec="${sIdx}" data-blk="${bIdx}">
                <div class="ed-row" style="justify-content:space-between;">
                  <strong style="font-size:0.82rem;color:#475569;"><span class="ed-drag-handle" title="按住拖移調整順序">⋮⋮</span>${typeNames[blk.type] || blk.type}</strong>
                  <div class="ed-row" style="margin:0;">
                    <button class="ed-btn-sm" data-action="blk-up" data-sec="${sIdx}" data-blk="${bIdx}">↑</button>
                    <button class="ed-btn-sm" data-action="blk-down" data-sec="${sIdx}" data-blk="${bIdx}">↓</button>
                    <button class="ed-btn-sm" data-action="blk-dup" data-sec="${sIdx}" data-blk="${bIdx}">複製</button>
                    <button class="ed-btn-sm ed-btn-danger" data-action="blk-del" data-sec="${sIdx}" data-blk="${bIdx}">刪除</button>
                  </div>
                </div>
                ${inner}
              </div>
            `;
          })
          .join('');

        const secKey = getSecKey(sec, sIdx);
        const isCol = Boolean(collapsed.sections[secKey]);
        const arrow = isCol ? '▸' : '▾';
        if (sec.isPart) {
          const partBody = isCol
            ? ''
            : `
              <label class="ed-label">主題標題</label>
              <input class="ed-input" data-sec="${sIdx}" data-sfield="title" value="${escapeAttr(sec.title)}" />
              <label class="ed-label">前言說明（選填）</label>
              <textarea class="ed-textarea" data-sec="${sIdx}" data-sfield="intro">${escapeHtml(sec.intro || '')}</textarea>
            `;
          return `
            <div class="ed-card" draggable="true" data-drag-sec="1" data-sec="${sIdx}" style="border-color:#93c5fd;background:#eff6ff;">
              <div class="ed-row" style="justify-content:space-between;${isCol ? 'margin-bottom:0;' : ''}">
                <strong data-action="toggle-sec" data-key="${escapeAttr(secKey)}" style="cursor:pointer;user-select:none;color:#1e40af;"><span class="ed-drag-handle" title="按住拖移調整順序">⋮⋮</span>${arrow} 主題${isCol && sec.title ? `：${escapeHtml(sec.title)}` : ''}</strong>
                <div class="ed-row" style="margin:0;">
                  <button class="ed-btn-sm" data-action="sec-up" data-sec="${sIdx}">↑ 上移</button>
                  <button class="ed-btn-sm" data-action="sec-down" data-sec="${sIdx}">↓ 下移</button>
                  <button class="ed-btn-sm" data-action="sec-dup" data-sec="${sIdx}">複製</button>
                  <button class="ed-btn-sm ed-btn-danger" data-action="sec-del" data-sec="${sIdx}">刪除</button>
                </div>
              </div>
              ${partBody}
            </div>
          `;
        }
        const secBody = isCol
          ? ''
          : `
            <input class="ed-input" value="${escapeAttr(sec.title)}" data-sec="${sIdx}" data-sfield="title" placeholder="章節標題" />
            ${blocksHtml}
            <div class="ed-row" style="margin-top:10px;margin-bottom:0;">
              <button class="ed-btn-sm" data-action="add-blk" data-type="paragraph" data-sec="${sIdx}">＋ 段落</button>
              <button class="ed-btn-sm" data-action="add-blk" data-type="callout" data-sec="${sIdx}">＋ 提醒框</button>
              <button class="ed-btn-sm" data-action="add-blk" data-type="list" data-sec="${sIdx}">＋ 條列</button>
              <button class="ed-btn-sm" data-action="add-blk" data-type="heading" data-sec="${sIdx}">＋ 子標題</button>
              <button class="ed-btn-sm" data-action="add-blk" data-type="table" data-sec="${sIdx}">＋ 表格</button>
              <button class="ed-btn-sm" data-action="add-blk" data-type="image" data-sec="${sIdx}">＋ 圖片/截圖</button>
            </div>
          `;

        return `
          <div class="ed-card" draggable="true" data-drag-sec="1" data-sec="${sIdx}">
            <div class="ed-row" style="justify-content:space-between;${isCol ? 'margin-bottom:0;' : ''}">
              <strong data-action="toggle-sec" data-key="${escapeAttr(secKey)}" style="cursor:pointer;user-select:none;"><span class="ed-drag-handle" title="按住拖移調整順序">⋮⋮</span>${arrow} 章節 ${sIdx + 1}${isCol && sec.title ? `：${escapeHtml(sec.title)}` : ''}</strong>
              <div class="ed-row" style="margin:0;">
                <button class="ed-btn-sm" data-action="sec-up" data-sec="${sIdx}">↑ 上移</button>
                <button class="ed-btn-sm" data-action="sec-down" data-sec="${sIdx}">↓ 下移</button>
                <button class="ed-btn-sm" data-action="sec-dup" data-sec="${sIdx}">複製</button>
                <button class="ed-btn-sm ed-btn-danger" data-action="sec-del" data-sec="${sIdx}">刪除章節</button>
              </div>
            </div>
            ${secBody}
          </div>
        `;
      })
      .join('');

    const cov = state.cover || {};
    const coverFields = cov.enabled
      ? `
        <div style="margin-top:8px;padding:10px;border:1px dashed #93c5fd;border-radius:8px;background:#ffffff;">
          <label class="ed-label" style="margin-top:0;">封面眉標（右上小字）</label>
          <input class="ed-input" data-cover="eyebrow" placeholder="例如：115 年操作手冊" value="${escapeAttr(cov.eyebrow || '')}" />
          <label class="ed-label">封面大標題（留空則同上方標題）</label>
          <input class="ed-input" data-cover="title" value="${escapeAttr(cov.title || '')}" />
          <label class="ed-label">封面副標題 / 簡介（可按 Enter 換行）</label>
          <textarea class="ed-textarea" data-cover="subtitle" placeholder="例如：系統操作手冊 & 技術白皮書">${escapeHtml(cov.subtitle || '')}</textarea>
          <label class="ed-label">封面右下署名（單位 / 作者 / 版本日期）</label>
          <textarea class="ed-textarea" style="min-height:54px;" data-cover="meta" placeholder="台灣電力公司&#10;2026 年 11 月 | Version 1.0">${escapeHtml(cov.meta || '')}</textarea>
          <label class="ed-label">封面最底版權列（置中）</label>
          <input class="ed-input" data-cover="copyright" placeholder="© 2026 版權所有" value="${escapeAttr(cov.copyright || '')}" />
        </div>
      `
      : '';
    const metaArrow = collapsed.meta ? '▸' : '▾';
    const metaBody = collapsed.meta
      ? ''
      : `
        <div class="ed-row" style="margin:6px 0 8px;">
          <label style="font-size:0.85rem;font-weight:700;display:flex;align-items:center;gap:5px;cursor:pointer;">
            <input type="checkbox" data-cover-toggle="1" ${cov.enabled ? 'checked' : ''} />
            啟用獨立封面頁
          </label>
          <label style="font-size:0.85rem;font-weight:700;display:flex;align-items:center;gap:5px;cursor:pointer;">
            <input type="checkbox" data-toc-toggle="1" ${state.showTocPage ? 'checked' : ''} />
            啟用內文目錄頁
          </label>
        </div>
        ${coverFields}
        <label class="ed-label">標題</label>
        <input class="ed-input" data-root="title" value="${escapeAttr(state.title)}" />
        <label class="ed-label">外框標題</label>
        <div class="ed-row">
          <input class="ed-input" style="flex:1;" placeholder="側欄名稱" data-root="brand" value="${escapeAttr(state.brand || '')}" />
          <input class="ed-input" style="flex:1;" placeholder="頂部短標題" data-root="shortTitle" value="${escapeAttr(state.shortTitle || '')}" />
        </div>
        <label class="ed-label">標籤（多個請用逗號分隔）</label>
        <input class="ed-input" data-root="meta" value="${escapeAttr((state.meta || []).join('、'))}" />
        <label class="ed-label">前言</label>
        <textarea class="ed-textarea" data-root="intro">${escapeHtml(state.intro || '')}</textarea>
        <label class="ed-label">頁尾備註</label>
        <input class="ed-input" data-root="footer" value="${escapeAttr(state.footer || '')}" />
      `;

    formEl.innerHTML = `
      <div class="ed-card">
        <div class="ed-row" style="justify-content:space-between;${collapsed.meta ? 'margin-bottom:0;' : ''}">
          <strong data-action="toggle-meta" style="cursor:pointer;user-select:none;">${metaArrow} 封面與前言</strong>
          <div class="ed-row" style="margin:0;">
            <button class="ed-btn-sm" data-action="expand-all" title="全部展開">＋ 全開</button>
            <button class="ed-btn-sm" data-action="collapse-all" title="全部收合">－ 全閉</button>
          </div>
        </div>
        ${metaBody}
      </div>
      ${sectionsHtml}
      <div class="ed-row" style="margin:0;">
        <button class="ed-btn ed-btn-primary" style="flex:1;" data-action="add-sec">＋ 新增章節</button>
        <button class="ed-btn" style="flex:1;background:#0f172a;color:#fff;" data-action="add-part">＋ 新增主題</button>
      </div>
    `;
    renderPreview();
  }

  formEl.addEventListener('input', (e) => {
    const t = e.target;
    const now = Date.now();
    if (!e.isTrusted) {
      lastInputSnap = now;
    } else if (now - lastInputSnap > 900) {
      pushHistory();
      lastInputSnap = now;
    }
    if (t.dataset.coverToggle) {
      pushHistory();
      state.cover = state.cover || {};
      state.cover.enabled = t.checked;
      if (t.checked && !state.cover.eyebrow && !state.cover.subtitle && !state.cover.meta) {
        const now = new Date();
        const ym = `${now.getFullYear()} 年 ${now.getMonth() + 1} 月`;
        state.cover.eyebrow = '系統操作與功能說明手冊';
        state.cover.subtitle = 'Operation Guide & Reference';
        state.cover.meta = `${ym} | Version 1.0`;
      }
      renderEditor();
      return;
    }
    if (t.dataset.tocToggle) {
      pushHistory();
      state.showTocPage = t.checked;
      renderEditor();
      return;
    }
    if (t.dataset.cover) {
      state.cover = state.cover || { enabled: true };
      state.cover[t.dataset.cover] = t.value;
      renderPreview();
      return;
    }
    if (t.dataset.root) {
      const k = t.dataset.root;
      state[k] = k === 'meta' ? t.value.split(/[、,，]/).map((x) => x.trim()).filter(Boolean) : t.value;
    } else if (t.dataset.sfield) {
      state.sections[t.dataset.sec][t.dataset.sfield] = t.value;
    } else if (t.dataset.lfield) {
      const blk = state.sections[t.dataset.sec].blocks[t.dataset.blk];
      const idx = Number(t.dataset.item);
      if (typeof blk.items[idx] === 'string') {
        blk.items[idx] = { label: '', text: blk.items[idx] };
      }
      blk.items[idx][t.dataset.lfield] = t.value;
    } else if (t.dataset.field) {
      const blk = state.sections[t.dataset.sec].blocks[t.dataset.blk];
      const f = t.dataset.field;
      if (f === 'ordered') {
        blk.ordered = t.checked;
        renderEditor();
        return;
      } else if (f === 'redBox') {
        blk.redBox = t.checked;
      } else if (f === 'twoCol') {
        blk.twoCol = t.checked;
        if (!t.checked) delete blk.src2;
        renderEditor();
        return;
      } else if (f === 'tableText') {
        const lines = t.value.split('\n').map((l) => l.split('|').map((c) => c.trim()));
        blk.headers = lines[0] || [];
        blk.rows = lines.slice(1).filter((r) => r.some(Boolean));
      } else {
        blk[f] = t.value;
      }
    }
    renderPreview();
  });

  formEl.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const act = btn.dataset.action;
    const sIdx = Number(btn.dataset.sec);
    const bIdx = Number(btn.dataset.blk);
    const iIdx = Number(btn.dataset.item);

    if (act === 'expand-all') {
      collapsed.meta = false;
      (state.sections || []).forEach((s, idx) => {
        collapsed.sections[getSecKey(s, idx)] = false;
      });
      renderEditor();
      return;
    } else if (act === 'collapse-all') {
      collapsed.meta = true;
      (state.sections || []).forEach((s, idx) => {
        collapsed.sections[getSecKey(s, idx)] = true;
      });
      renderEditor();
      return;
    } else if (act === 'toggle-meta') {
      collapsed.meta = !collapsed.meta;
      renderEditor();
      if (!collapsed.meta) {
        previewRoot.querySelector('[data-pv-key="meta"]')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
      return;
    } else if (act === 'toggle-sec') {
      const key = btn.dataset.key;
      collapsed.sections[key] = !collapsed.sections[key];
      renderEditor();
      if (!collapsed.sections[key]) {
        previewRoot.querySelector(`[data-pv-key="${key}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
      return;
    } else if (act === 'add-sec') {
      pushHistory();
      state.sections.push({ id: `sec-${Date.now()}`, title: '新章節標題', blocks: [{ type: 'paragraph', text: '請輸入內容...' }] });
    } else if (act === 'add-part') {
      pushHistory();
      state.sections.push({ id: `part-${Date.now()}`, isPart: true, title: '新主題標題', intro: '' });
    } else if (act === 'sec-up') {
      pushHistory();
      moveItem(state.sections, sIdx, -1);
    } else if (act === 'sec-down') {
      pushHistory();
      moveItem(state.sections, sIdx, 1);
    } else if (act === 'sec-dup') {
      pushHistory();
      const copy = JSON.parse(JSON.stringify(state.sections[sIdx]));
      copy.id = `${copy.isPart ? 'part' : 'sec'}-${Date.now()}`;
      state.sections.splice(sIdx + 1, 0, copy);
    } else if (act === 'sec-del') {
      pushHistory();
      state.sections.splice(sIdx, 1);
    } else if (act === 'add-blk') {
      pushHistory();
      state.sections[sIdx].blocks.push(createBlockTemplate(btn.dataset.type));
    } else if (act === 'blk-up') {
      pushHistory();
      moveItem(state.sections[sIdx].blocks, bIdx, -1);
    } else if (act === 'blk-down') {
      pushHistory();
      moveItem(state.sections[sIdx].blocks, bIdx, 1);
    } else if (act === 'blk-dup') {
      pushHistory();
      const copy = JSON.parse(JSON.stringify(state.sections[sIdx].blocks[bIdx]));
      if (copy.id) copy.id = `sub-${Date.now()}`;
      state.sections[sIdx].blocks.splice(bIdx + 1, 0, copy);
    } else if (act === 'blk-del') {
      pushHistory();
      state.sections[sIdx].blocks.splice(bIdx, 1);
    } else if (act === 'add-item') {
      pushHistory();
      state.sections[sIdx].blocks[bIdx].items.push({ label: '', text: '新條列項目' });
    } else if (act === 'del-item') {
      pushHistory();
      state.sections[sIdx].blocks[bIdx].items.splice(iIdx, 1);
    } else if (act === 'toggle-item-img') {
      const items = state.sections[sIdx].blocks[bIdx].items;
      if (typeof items[iIdx] === 'string') items[iIdx] = { label: '', text: items[iIdx] };
      items[iIdx]._showImg = !items[iIdx]._showImg;
    } else if (act === 'del-item-img') {
      pushHistory();
      const it = state.sections[sIdx].blocks[bIdx].items[iIdx];
      if (typeof it === 'object') {
        delete it.image;
        it._showImg = false;
      }
    }
    renderEditor();
  });

  function fileToCompressedDataUrl(file, maxWidth = 1200) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = reject;
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => resolve(reader.result);
        img.onload = () => {
          const scale = img.width > maxWidth ? maxWidth / img.width : 1;
          const canvas = document.createElement('canvas');
          canvas.width = Math.round(img.width * scale);
          canvas.height = Math.round(img.height * scale);
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/webp', 0.85));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  async function applyImageFile(sIdx, bIdx, file, iIdx, slot) {
    if (!file || !file.type.startsWith('image/')) return;
    pushHistory();
    const url = await fileToCompressedDataUrl(file);
    if (iIdx !== undefined && !Number.isNaN(iIdx)) {
      const items = state.sections[sIdx].blocks[bIdx].items;
      if (typeof items[iIdx] === 'string') items[iIdx] = { label: '', text: items[iIdx] };
      items[iIdx].image = url;
    } else if (slot === 2) {
      state.sections[sIdx].blocks[bIdx].twoCol = true;
      state.sections[sIdx].blocks[bIdx].src2 = url;
    } else {
      state.sections[sIdx].blocks[bIdx].src = url;
    }
    renderEditor();
  }

  let dragSrc = null;
  let allowDrag = false;
  formEl.addEventListener('mousedown', (e) => {
    allowDrag = Boolean(e.target.closest('.ed-drag-handle'));
  });
  formEl.addEventListener('dragstart', (e) => {
    if (!allowDrag) {
      e.preventDefault();
      return;
    }
    const blkEl = e.target.closest('[data-drag-blk]');
    if (blkEl) {
      e.stopPropagation();
      dragSrc = { type: 'blk', sIdx: Number(blkEl.dataset.sec), bIdx: Number(blkEl.dataset.blk) };
      blkEl.classList.add('dragging');
      e.dataTransfer.effectAllowed = 'move';
      return;
    }
    const secEl = e.target.closest('[data-drag-sec]');
    if (secEl) {
      dragSrc = { type: 'sec', sIdx: Number(secEl.dataset.sec) };
      secEl.classList.add('dragging');
      e.dataTransfer.effectAllowed = 'move';
      return;
    }
    e.preventDefault();
  });
  formEl.addEventListener('dragover', (e) => {
    if (!dragSrc) return;
    const selector = dragSrc.type === 'blk' ? '[data-drag-blk]' : '[data-drag-sec]';
    const target = e.target.closest(selector);
    if (!target) return;
    e.preventDefault();
    formEl.querySelectorAll('.drop-before, .drop-after').forEach((el) => el.classList.remove('drop-before', 'drop-after'));
    const rect = target.getBoundingClientRect();
    target.classList.add(e.clientY < rect.top + rect.height / 2 ? 'drop-before' : 'drop-after');
  });
  formEl.addEventListener('drop', (e) => {
    if (!dragSrc) return;
    const selector = dragSrc.type === 'blk' ? '[data-drag-blk]' : '[data-drag-sec]';
    const target = e.target.closest(selector);
    if (!target) return;
    e.preventDefault();
    const rect = target.getBoundingClientRect();
    const after = e.clientY >= rect.top + rect.height / 2;

    if (dragSrc.type === 'sec') {
      let toSec = Number(target.dataset.sec) + (after ? 1 : 0);
      if (dragSrc.sIdx === toSec || dragSrc.sIdx + 1 === toSec) return;
      pushHistory();
      const [moved] = state.sections.splice(dragSrc.sIdx, 1);
      if (dragSrc.sIdx < toSec) toSec -= 1;
      state.sections.splice(toSec, 0, moved);
      dragSrc = null;
      renderEditor();
      return;
    }

    const toSec = Number(target.dataset.sec);
    let toBlk = Number(target.dataset.blk) + (after ? 1 : 0);
    if (dragSrc.sIdx === toSec && (dragSrc.bIdx === toBlk || dragSrc.bIdx + 1 === toBlk)) return;
    pushHistory();
    const [moved] = state.sections[dragSrc.sIdx].blocks.splice(dragSrc.bIdx, 1);
    if (dragSrc.sIdx === toSec && dragSrc.bIdx < toBlk) toBlk -= 1;
    state.sections[toSec].blocks.splice(toBlk, 0, moved);
    dragSrc = null;
    renderEditor();
  });
  formEl.addEventListener('dragend', () => {
    dragSrc = null;
    allowDrag = false;
    formEl.querySelectorAll('.dragging, .drop-before, .drop-after').forEach((el) => {
      el.classList.remove('dragging', 'drop-before', 'drop-after');
    });
  });

  formEl.addEventListener('change', (e) => {
    const t = e.target;
    if (t.dataset.imgUpload && t.files?.[0]) {
      const iIdx = t.dataset.item !== undefined ? Number(t.dataset.item) : undefined;
      const slot = t.dataset.slot ? Number(t.dataset.slot) : 1;
      applyImageFile(Number(t.dataset.sec), Number(t.dataset.blk), t.files[0], iIdx, slot);
    }
  });

  formEl.addEventListener('paste', (e) => {
    const zone = e.target.closest('.ed-paste-zone');
    if (!zone) return;
    const items = Array.from(e.clipboardData?.items || []);
    const imgItem = items.find((it) => it.type.startsWith('image/'));
    if (imgItem) {
      e.preventDefault();
      const iIdx = zone.dataset.item !== undefined ? Number(zone.dataset.item) : undefined;
      const slot = zone.dataset.slot ? Number(zone.dataset.slot) : 1;
      applyImageFile(Number(zone.dataset.sec), Number(zone.dataset.blk), imgItem.getAsFile(), iIdx, slot);
    }
  });

  previewRoot.addEventListener('click', (e) => {
    const t = e.target.closest('[data-pv-toggle]');
    if (t) {
      const key = t.dataset.pvToggle;
      if (key === 'meta') {
        collapsed.meta = !collapsed.meta;
      } else {
        collapsed.sections[key] = !collapsed.sections[key];
      }
      renderEditor();
      return;
    }

    const blkJump = e.target.closest('[data-pv-blk]');
    if (blkJump) {
      const sIdx = Number(blkJump.dataset.pvSec);
      const bIdx = Number(blkJump.dataset.pvBlk);
      const sec = state.sections[sIdx];
      if (!sec) return;
      const key = getSecKey(sec, sIdx);
      if (collapsed.sections[key]) {
        collapsed.sections[key] = false;
        renderEditor();
      }
      const targetBlk = formEl.querySelector(`.ed-block[data-sec="${sIdx}"][data-blk="${bIdx}"]`);
      if (targetBlk) {
        targetBlk.scrollIntoView({ behavior: 'smooth', block: 'center' });
        targetBlk.classList.add('ed-flash');
        setTimeout(() => targetBlk.classList.remove('ed-flash'), 1200);
        const input = targetBlk.querySelector('textarea, input[data-field="title"], input[data-lfield="text"], input');
        if (input) input.focus();
      }
    }
  });

  function createBlockTemplate(type) {
    const templates = {
      paragraph: { type: 'paragraph', text: '請輸入段落文字' },
      heading: { type: 'heading', id: `sub-${Date.now()}`, text: '子標題' },
      callout: { type: 'callout', variant: 'warning', title: '注意事項', body: '請輸入提醒內容' },
      list: { type: 'list', ordered: true, items: [{ label: '項目一', text: '說明文字' }] },
      table: { type: 'table', headers: ['欄位一', '欄位二'], rows: [['內容 A', '內容 B']] },
      image: { type: 'image', src: '', caption: '' },
    };
    return templates[type];
  }

  let activeTarget = { sIdx: null, bIdx: null };
  let lastSel = { el: null, start: 0, end: 0 };
  function saveSelection() {
    const el = document.activeElement;
    if (el && formEl.contains(el)) {
      const blkEl = el.closest('[data-drag-blk]');
      const secEl = el.closest('[data-drag-sec]');
      if (blkEl) {
        activeTarget = { sIdx: Number(blkEl.dataset.sec), bIdx: Number(blkEl.dataset.blk) };
      } else if (secEl) {
        activeTarget = { sIdx: Number(secEl.dataset.sec), bIdx: null };
      }
      if ('selectionStart' in el) {
        lastSel = { el, start: el.selectionStart, end: el.selectionEnd };
      }
    }
  }
  ['mouseup', 'keyup', 'select', 'focusin'].forEach((evt) => formEl.addEventListener(evt, saveSelection));

  function wrapSelection(open, close) {
    saveSelection();
    const { el, start, end } = lastSel;
    if (!el || !formEl.contains(el)) {
      alert('請先點選或反白要套用格式的文字！');
      return;
    }
    pushHistory();
    const before = el.value.slice(0, start);
    const selected = el.value.slice(start, end) || '重點文字';
    const after = el.value.slice(end);
    el.value = `${before}${open}${selected}${close}${after}`;
    el.focus();
    el.setSelectionRange(start + open.length, start + open.length + selected.length);
    lastSel = { el, start: el.selectionStart, end: el.selectionEnd };
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }

  const TEXT_SWATCHES = ['#0f172a', '#475569', '#dc2626', '#e11d48', '#ea580c', '#d97706', '#16a34a', '#0d9488', '#2563eb', '#4f46e5', '#9333ea', '#db2777'];
  const BG_SWATCHES = ['#ffeb3b', '#fef08a', '#fed7aa', '#fecaca', '#fbcfe8', '#e9d5ff', '#bfdbfe', '#a7f3d0', '#bbf7d0', '#99f6e4', '#e2e8f0', '#fde68a'];

  document.querySelector('[data-palette="text"]').innerHTML = TEXT_SWATCHES.map(
    (c) => `<button type="button" class="ed-swatch" data-pick-text="${c}" style="background:${c};" title="${c}"></button>`
  ).join('');
  document.querySelector('[data-palette="bg"]').innerHTML = BG_SWATCHES.map(
    (c) => `<button type="button" class="ed-swatch" data-pick-bg="${c}" style="background:${c};" title="${c}"></button>`
  ).join('');

  const textPalettePop = document.getElementById('textPalettePop');
  const bgPalettePop = document.getElementById('bgPalettePop');
  function closePalettes() {
    textPalettePop.hidden = true;
    bgPalettePop.hidden = true;
  }

  const fmtToolbar = document.getElementById('fmtToolbar');
  fmtToolbar.addEventListener('mousedown', (e) => {
    if (e.target.closest('button')) e.preventDefault();
  });
  fmtToolbar.addEventListener('click', (e) => {
    const insBtn = e.target.closest('[data-insert-blk]');
    if (insBtn) {
      closePalettes();
      let sIdx = activeTarget.sIdx;
      if (sIdx === null || !state.sections[sIdx] || state.sections[sIdx].isPart) {
        sIdx = state.sections.findIndex((s, i) => !s.isPart && !collapsed.sections[getSecKey(s, i)]);
      }
      if (sIdx < 0) {
        alert('請先展開或點選要插入的章節！');
        return;
      }
      const sec = state.sections[sIdx];
      const key = getSecKey(sec, sIdx);
      collapsed.sections[key] = false;
      const insertAt =
        activeTarget.sIdx === sIdx && activeTarget.bIdx !== null
          ? activeTarget.bIdx + 1
          : sec.blocks.length;
      pushHistory();
      sec.blocks.splice(insertAt, 0, createBlockTemplate(insBtn.dataset.insertBlk));
      activeTarget = { sIdx, bIdx: insertAt };
      renderEditor();
      const newBlk = formEl.querySelector(`.ed-block[data-sec="${sIdx}"][data-blk="${insertAt}"]`);
      if (newBlk) {
        newBlk.scrollIntoView({ behavior: 'smooth', block: 'center' });
        newBlk.classList.add('ed-flash');
        setTimeout(() => newBlk.classList.remove('ed-flash'), 1200);
        const inp = newBlk.querySelector('textarea, input');
        if (inp) inp.focus();
      }
      return;
    }
    const btn = e.target.closest('[data-wrap]');
    if (btn) {
      closePalettes();
      wrapSelection(btn.dataset.wrap, btn.dataset.wrapEnd);
      return;
    }
    if (e.target.id === 'textPaletteBtn') {
      bgPalettePop.hidden = true;
      textPalettePop.hidden = !textPalettePop.hidden;
      return;
    }
    if (e.target.id === 'bgPaletteBtn') {
      textPalettePop.hidden = true;
      bgPalettePop.hidden = !bgPalettePop.hidden;
      return;
    }
    const textSw = e.target.closest('[data-pick-text]');
    if (textSw) {
      closePalettes();
      wrapSelection(`[色:${textSw.dataset.pickText}]`, '[/色]');
      return;
    }
    const bgSw = e.target.closest('[data-pick-bg]');
    if (bgSw) {
      closePalettes();
      wrapSelection(`[底:${bgSw.dataset.pickBg}]`, '[/底]');
    }
  });

  document.addEventListener('click', (e) => {
    if (!e.target.closest('.ed-palette-wrap')) closePalettes();
  });
  document.getElementById('textColorPicker').addEventListener('change', (e) => {
    closePalettes();
    wrapSelection(`[色:${e.target.value}]`, '[/色]');
  });
  document.getElementById('bgColorPicker').addEventListener('change', (e) => {
    closePalettes();
    wrapSelection(`[底:${e.target.value}]`, '[/底]');
  });

  document.getElementById('pvDesktop').addEventListener('click', () => previewFrame.classList.remove('mobile'));
  document.getElementById('pvMobile').addEventListener('click', () => previewFrame.classList.add('mobile'));

  undoBtn.addEventListener('click', performUndo);
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z') {
      if (undoStack.length) {
        e.preventDefault();
        performUndo();
      }
    }
  });

  document.getElementById('resetBtn').addEventListener('click', () => {
    if (!confirm('確定要放棄目前編輯，還原為原檔案內容嗎？')) return;
    pushHistory();
    state = JSON.parse(JSON.stringify(originalData));
    localStorage.removeItem(STORAGE_KEY);
    renderEditor();
  });

  const exportBtn = document.getElementById('exportBtn');

  exportBtn.addEventListener('click', async () => {
    const output = `/**\n * 說明書資料檔（由本機視覺化編輯器匯出）\n */\nwindow.MANUAL_DATA = ${JSON.stringify(state, null, 2)};\n`;

    exportBtn.disabled = true;
    exportBtn.textContent = '⏳ 佈署中...';
    try {
      const res = await fetch('http://127.0.0.1:4321/api/deploy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fileName: currentFileName, content: output }),
      });
      const data = await res.json();
      if (data.ok) {
        originalData = JSON.parse(JSON.stringify(state));
        statusEl.textContent = '✅ 已佈署上線';
        alert('已儲存並一鍵佈署完成！\n網址：https://op-edemo.web.app');
      } else {
        alert(`佈署失敗：\n${data.error || data.output}`);
      }
    } catch (err) {
      alert(`請使用 editor.bat 啟動編輯器！\n錯誤：${err.message}`);
    } finally {
      exportBtn.disabled = false;
      exportBtn.textContent = '佈署';
    }
  });

  renderEditor();
})();
