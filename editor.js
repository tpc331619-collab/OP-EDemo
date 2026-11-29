(function () {
  const STORAGE_KEY = 'op-edemo-editor-draft';
  const originalData = JSON.parse(JSON.stringify(window.MANUAL_DATA || {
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
    s = s.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/==(.+?)==/g, '<mark>$1</mark>');
    s = s.replace(/`(.+?)`/g, '<code>$1</code>');
    s = s.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
    return s;
  }

  const CALLOUT_ICONS = { info: 'ℹ️', tip: '✅', warning: '⚠️', danger: '🚨', example: '📌' };

  function renderPreviewList(items, ordered) {
    const tag = ordered ? 'ol' : 'ul';
    const lis = (items || [])
      .map((item) => {
        if (typeof item === 'string') return `<li>${formatInline(item)}</li>`;
        const label = item.label ? `<strong>${formatInline(item.label)}：</strong>` : '';
        const text = item.text ? formatInline(item.text) : '';
        const children = item.children?.length ? renderPreviewList(item.children, item.ordered) : '';
        return `<li>${label}${text}${children}</li>`;
      })
      .join('');
    return `<${tag}>${lis}</${tag}>`;
  }

  function renderPreviewBlock(b) {
    switch (b.type) {
      case 'paragraph':
        return `<p>${formatInline(b.text)}</p>`;
      case 'heading':
        return `<h3>${formatInline(b.text)}</h3>`;
      case 'list':
        return renderPreviewList(b.items, b.ordered);
      case 'callout': {
        const v = b.variant || 'info';
        const icon = b.icon !== undefined && b.icon !== '' ? b.icon : (CALLOUT_ICONS[v] || '');
        const title = b.title ? `<div class="callout-title">${icon ? `<span>${escapeHtml(icon)}</span>` : ''}${formatInline(b.title)}</div>` : '';
        const body = Array.isArray(b.body)
          ? b.body.map((p) => `<p>${formatInline(p)}</p>`).join('')
          : `<p>${formatInline(b.body || '')}</p>`;
        return `<div class="callout callout-${escapeHtml(v)}">${title}${body}</div>`;
      }
      case 'table': {
        const ths = (b.headers || []).map((h) => `<th>${formatInline(h)}</th>`).join('');
        const trs = (b.rows || []).map((r) => `<tr>${r.map((c) => `<td>${formatInline(c)}</td>`).join('')}</tr>`).join('');
        return `<div class="table-wrap"><table><thead><tr>${ths}</tr></thead><tbody>${trs}</tbody></table></div>`;
      }
      case 'image': {
        if (!b.src) return `<p style="color:#94a3b8;">（尚未設定圖片）</p>`;
        const cap = b.caption ? `<figcaption>${formatInline(b.caption)}</figcaption>` : '';
        return `<figure class="doc-figure"><img src="${escapeHtml(b.src)}" alt="${escapeAttr(b.caption || '說明圖片')}" />${cap}</figure>`;
      }
      default:
        return '';
    }
  }

  function renderPreview() {
    const badges = (state.meta || []).filter(Boolean).map((m) => `<span class="badge">${formatInline(m)}</span>`).join('');
    const secs = (state.sections || [])
      .map((s) => `<section class="doc-section"><h2>${formatInline(s.title)}</h2>${(s.blocks || []).map(renderPreviewBlock).join('')}</section>`)
      .join('');
    previewRoot.innerHTML = `
      <header class="doc-header">
        <h1 class="doc-title">${formatInline(state.title)}</h1>
        ${badges ? `<div class="doc-meta">${badges}</div>` : ''}
        ${state.intro ? `<p class="doc-intro">${formatInline(state.intro)}</p>` : ''}
      </header>
      ${secs}
      ${state.footer ? `<footer class="manual-footer">${formatInline(state.footer)}</footer>` : ''}
    `;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      statusEl.textContent = '已自動暫存草稿';
    } catch {}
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
                  return `
                    <div class="ed-list-item">
                      <input class="ed-input" placeholder="項目標題(選填)" value="${escapeAttr(lbl)}" data-sec="${sIdx}" data-blk="${bIdx}" data-item="${iIdx}" data-lfield="label" />
                      <input class="ed-input" placeholder="項目內容" value="${escapeAttr(txt)}" data-sec="${sIdx}" data-blk="${bIdx}" data-item="${iIdx}" data-lfield="text" />
                      <button class="ed-btn-sm ed-btn-danger" data-action="del-item" data-sec="${sIdx}" data-blk="${bIdx}" data-item="${iIdx}">✕</button>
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
              inner = `
                <div class="ed-paste-zone" tabindex="0" data-sec="${sIdx}" data-blk="${bIdx}" style="border:2px dashed #94a3b8;border-radius:8px;padding:12px;text-align:center;background:#f8fafc;cursor:pointer;margin-bottom:8px;">
                  <div style="font-size:0.85rem;color:#475569;margin-bottom:6px;">點這裡按 <strong>Ctrl + V</strong> 直接貼上截圖，或選擇圖片檔：</div>
                  <label class="ed-btn-sm" style="display:inline-block;">
                    📁 上傳圖片
                    <input type="file" accept="image/*" hidden data-img-upload="1" data-sec="${sIdx}" data-blk="${bIdx}" />
                  </label>
                </div>
                <input class="ed-input" style="margin-bottom:6px;" placeholder="圖片說明 / 圖說（選填）" value="${escapeAttr(blk.caption || '')}" data-sec="${sIdx}" data-blk="${bIdx}" data-field="caption" />
                <input class="ed-input" placeholder="或手動貼圖片網址 / 相對路徑（如 images/step1.png）" value="${escapeAttr(blk.src || '')}" data-sec="${sIdx}" data-blk="${bIdx}" data-field="src" />
              `;
            }

            const typeNames = { paragraph: '段落', heading: '子標題', list: '條列清單', callout: '提醒標示框', table: '表格', image: '圖片 / 截圖' };
            return `
              <div class="ed-block">
                <div class="ed-row" style="justify-content:space-between;">
                  <strong style="font-size:0.82rem;color:#475569;">${typeNames[blk.type] || blk.type}</strong>
                  <div class="ed-row" style="margin:0;">
                    <button class="ed-btn-sm" data-action="blk-up" data-sec="${sIdx}" data-blk="${bIdx}">↑</button>
                    <button class="ed-btn-sm" data-action="blk-down" data-sec="${sIdx}" data-blk="${bIdx}">↓</button>
                    <button class="ed-btn-sm ed-btn-danger" data-action="blk-del" data-sec="${sIdx}" data-blk="${bIdx}">刪除</button>
                  </div>
                </div>
                ${inner}
              </div>
            `;
          })
          .join('');

        return `
          <div class="ed-card">
            <div class="ed-row" style="justify-content:space-between;">
              <strong>章節 ${sIdx + 1}</strong>
              <div class="ed-row" style="margin:0;">
                <button class="ed-btn-sm" data-action="sec-up" data-sec="${sIdx}">↑ 上移</button>
                <button class="ed-btn-sm" data-action="sec-down" data-sec="${sIdx}">↓ 下移</button>
                <button class="ed-btn-sm ed-btn-danger" data-action="sec-del" data-sec="${sIdx}">刪除章節</button>
              </div>
            </div>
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
          </div>
        `;
      })
      .join('');

    formEl.innerHTML = `
      <div class="ed-card">
        <strong>基本資訊</strong>
        <label class="ed-label">主標題</label>
        <input class="ed-input" data-root="title" value="${escapeAttr(state.title)}" />
        <label class="ed-label">上方小標題 / 品牌名稱</label>
        <div class="ed-row">
          <input class="ed-input" style="flex:1;" placeholder="側欄名稱" data-root="brand" value="${escapeAttr(state.brand || '')}" />
          <input class="ed-input" style="flex:1;" placeholder="頂部短標題" data-root="shortTitle" value="${escapeAttr(state.shortTitle || '')}" />
        </div>
        <label class="ed-label">標籤（多個請用逗號分隔）</label>
        <input class="ed-input" data-root="meta" value="${escapeAttr((state.meta || []).join('、'))}" />
        <label class="ed-label">前言說明</label>
        <textarea class="ed-textarea" data-root="intro">${escapeHtml(state.intro || '')}</textarea>
        <label class="ed-label">頁尾備註</label>
        <input class="ed-input" data-root="footer" value="${escapeAttr(state.footer || '')}" />
      </div>
      ${sectionsHtml}
      <button class="ed-btn ed-btn-primary" style="width:100%;" data-action="add-sec">＋ 新增章節</button>
    `;
    renderPreview();
  }

  formEl.addEventListener('input', (e) => {
    const t = e.target;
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

    if (act === 'add-sec') {
      state.sections.push({ id: `sec-${Date.now()}`, title: '新章節標題', blocks: [{ type: 'paragraph', text: '請輸入內容...' }] });
    } else if (act === 'sec-up') {
      moveItem(state.sections, sIdx, -1);
    } else if (act === 'sec-down') {
      moveItem(state.sections, sIdx, 1);
    } else if (act === 'sec-del') {
      state.sections.splice(sIdx, 1);
    } else if (act === 'add-blk') {
      const type = btn.dataset.type;
      const templates = {
        paragraph: { type: 'paragraph', text: '請輸入段落文字' },
        heading: { type: 'heading', id: `sub-${Date.now()}`, text: '子標題' },
        callout: { type: 'callout', variant: 'warning', title: '注意事項', body: '請輸入提醒內容' },
        list: { type: 'list', ordered: true, items: [{ label: '項目一', text: '說明文字' }] },
        table: { type: 'table', headers: ['欄位一', '欄位二'], rows: [['內容 A', '內容 B']] },
        image: { type: 'image', src: '', caption: '' },
      };
      state.sections[sIdx].blocks.push(templates[type]);
    } else if (act === 'blk-up') {
      moveItem(state.sections[sIdx].blocks, bIdx, -1);
    } else if (act === 'blk-down') {
      moveItem(state.sections[sIdx].blocks, bIdx, 1);
    } else if (act === 'blk-del') {
      state.sections[sIdx].blocks.splice(bIdx, 1);
    } else if (act === 'add-item') {
      state.sections[sIdx].blocks[bIdx].items.push({ label: '', text: '新條列項目' });
    } else if (act === 'del-item') {
      state.sections[sIdx].blocks[bIdx].items.splice(iIdx, 1);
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

  async function applyImageFile(sIdx, bIdx, file) {
    if (!file || !file.type.startsWith('image/')) return;
    state.sections[sIdx].blocks[bIdx].src = await fileToCompressedDataUrl(file);
    renderEditor();
  }

  formEl.addEventListener('change', (e) => {
    const t = e.target;
    if (t.dataset.imgUpload && t.files?.[0]) {
      applyImageFile(Number(t.dataset.sec), Number(t.dataset.blk), t.files[0]);
    }
  });

  formEl.addEventListener('paste', (e) => {
    const zone = e.target.closest('.ed-paste-zone');
    if (!zone) return;
    const items = Array.from(e.clipboardData?.items || []);
    const imgItem = items.find((it) => it.type.startsWith('image/'));
    if (imgItem) {
      e.preventDefault();
      applyImageFile(Number(zone.dataset.sec), Number(zone.dataset.blk), imgItem.getAsFile());
    }
  });

  document.getElementById('pvDesktop').addEventListener('click', () => previewFrame.classList.remove('mobile'));
  document.getElementById('pvMobile').addEventListener('click', () => previewFrame.classList.add('mobile'));

  document.getElementById('resetBtn').addEventListener('click', () => {
    if (!confirm('確定要放棄目前編輯，還原為原檔案內容嗎？')) return;
    state = JSON.parse(JSON.stringify(originalData));
    localStorage.removeItem(STORAGE_KEY);
    renderEditor();
  });

  document.getElementById('fileLoader').addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    currentFileName = file.name;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const fn = new Function('window', `${reader.result}; return window.MANUAL_DATA;`);
        const loaded = fn({});
        if (loaded && loaded.sections) {
          state = loaded;
          renderEditor();
          statusEl.textContent = `已載入 ${file.name}`;
        }
      } catch (err) {
        alert('無法解析此檔案，請確認格式為說明書資料檔 (.js)');
      }
    };
    reader.readAsText(file, 'utf8');
  });

  document.getElementById('exportBtn').addEventListener('click', () => {
    const output = `/**\n * 說明書資料檔（由本機視覺化編輯器匯出）\n */\nwindow.MANUAL_DATA = ${JSON.stringify(state, null, 2)};\n`;
    const blob = new Blob([output], { type: 'application/javascript;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = currentFileName;
    a.click();
    URL.revokeObjectURL(a.href);
    alert(`已下載 ${currentFileName}！\n請將它放進 OP-Demo\\manuals\\ 覆蓋原檔，再雙擊 deploy.bat 即可更新上線。`);
  });

  renderEditor();
})();
