(function () {
  const data = window.MANUAL_DATA;
  if (!data) return;

  const root = document.getElementById('manualRoot');
  const tocEl = document.getElementById('toc');
  const footerEl = document.getElementById('manualFooter');
  const topbarTitle = document.getElementById('topbarTitle');
  const sidebarBrand = document.getElementById('sidebarBrand');
  const searchInput = document.getElementById('searchInput');

  document.title = data.title;
  topbarTitle.textContent = data.shortTitle || data.title;
  if (data.brand) sidebarBrand.textContent = data.brand;

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  // 支援簡易行內標記：**粗體**、==螢光標記==、`程式碼`、[文字](網址)
  function formatInline(text) {
    let s = escapeHtml(text);
    s = s.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/==(.+?)==/g, '<mark>$1</mark>');
    s = s.replace(/`(.+?)`/g, '<code>$1</code>');
    s = s.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
    return s;
  }

  function renderList(items, ordered) {
    const tag = ordered ? 'ol' : 'ul';
    const lis = items
      .map((item) => {
        if (typeof item === 'string') {
          return `<li>${formatInline(item)}</li>`;
        }
        const label = item.label ? `<strong>${formatInline(item.label)}：</strong>` : '';
        const text = item.text ? formatInline(item.text) : '';
        const children = item.children ? renderList(item.children, item.ordered) : '';
        return `<li>${label}${text}${children}</li>`;
      })
      .join('');
    return `<${tag}>${lis}</${tag}>`;
  }

  const CALLOUT_ICONS = {
    info: 'ℹ️',
    tip: '✅',
    warning: '⚠️',
    danger: '🚨',
    example: '📌',
  };

  function renderBlock(block) {
    switch (block.type) {
      case 'paragraph':
        return `<p>${formatInline(block.text)}</p>`;
      case 'heading': {
        const idAttr = block.id ? ` id="${escapeHtml(block.id)}"` : '';
        return `<h3${idAttr}>${formatInline(block.text)}</h3>`;
      }
      case 'list':
        return renderList(block.items, Boolean(block.ordered));
      case 'callout': {
        const variant = block.variant || 'info';
        const icon = block.icon !== undefined ? block.icon : (CALLOUT_ICONS[variant] || '');
        const title = block.title
          ? `<div class="callout-title">${icon ? `<span>${escapeHtml(icon)}</span>` : ''}${formatInline(block.title)}</div>`
          : '';
        const body = Array.isArray(block.body)
          ? block.body.map((p) => `<p>${formatInline(p)}</p>`).join('')
          : `<p>${formatInline(block.body || '')}</p>`;
        return `<div class="callout callout-${escapeHtml(variant)}">${title}${body}</div>`;
      }
      case 'table': {
        const ths = block.headers.map((h) => `<th>${formatInline(h)}</th>`).join('');
        const trs = block.rows
          .map((row) => `<tr>${row.map((cell) => `<td>${formatInline(cell)}</td>`).join('')}</tr>`)
          .join('');
        return `<div class="table-wrap"><table><thead><tr>${ths}</tr></thead><tbody>${trs}</tbody></table></div>`;
      }
      case 'image': {
        if (!block.src) return '';
        const cap = block.caption ? `<figcaption>${formatInline(block.caption)}</figcaption>` : '';
        return `<figure class="doc-figure"><img src="${escapeHtml(block.src)}" alt="${escapeHtml(block.caption || '說明圖片')}" loading="lazy" />${cap}</figure>`;
      }
      default:
        return '';
    }
  }

  function renderHeader() {
    const badges = (data.meta || [])
      .map((m) => `<span class="badge">${formatInline(m)}</span>`)
      .join('');
    return `
      <header class="doc-header">
        <h1 class="doc-title">${formatInline(data.title)}</h1>
        ${badges ? `<div class="doc-meta">${badges}</div>` : ''}
        ${data.intro ? `<p class="doc-intro">${formatInline(data.intro)}</p>` : ''}
      </header>
    `;
  }

  function renderSections() {
    return (data.sections || [])
      .map((sec) => {
        const blocksHtml = (sec.blocks || []).map(renderBlock).join('');
        return `
          <section class="doc-section" id="${escapeHtml(sec.id)}">
            <h2>${formatInline(sec.title)}</h2>
            ${blocksHtml}
          </section>
        `;
      })
      .join('');
  }

  function buildToc() {
    const links = [];
    (data.sections || []).forEach((sec) => {
      links.push(`<a href="#${escapeHtml(sec.id)}" data-target="${escapeHtml(sec.id)}">${escapeHtml(sec.title)}</a>`);
      (sec.blocks || []).forEach((b) => {
        if (b.type === 'heading' && b.id) {
          links.push(`<a class="toc-sub" href="#${escapeHtml(b.id)}" data-target="${escapeHtml(b.id)}">${escapeHtml(b.text)}</a>`);
        }
      });
    });
    tocEl.innerHTML = links.join('');
  }

  root.innerHTML = renderHeader() + renderSections();
  if (data.footer) footerEl.innerHTML = formatInline(data.footer);
  buildToc();

  // 手機版抽屜選單
  const sidebar = document.getElementById('sidebar');
  const backdrop = document.getElementById('drawerBackdrop');
  const menuToggle = document.getElementById('menuToggle');
  const closeDrawer = document.getElementById('closeDrawer');

  function setDrawer(open) {
    sidebar.classList.toggle('open', open);
    backdrop.hidden = !open;
    menuToggle.setAttribute('aria-expanded', String(open));
  }

  menuToggle.addEventListener('click', () => setDrawer(true));
  closeDrawer.addEventListener('click', () => setDrawer(false));
  backdrop.addEventListener('click', () => setDrawer(false));
  tocEl.addEventListener('click', (e) => {
    if (e.target.tagName === 'A' && window.innerWidth <= 900) {
      setDrawer(false);
    }
  });

  // 滾動同步目錄高亮
  const tocLinks = Array.from(tocEl.querySelectorAll('a'));
  const observed = tocLinks
    .map((a) => document.getElementById(a.dataset.target))
    .filter(Boolean);

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          tocLinks.forEach((a) => a.classList.toggle('active', a.dataset.target === entry.target.id));
        }
      });
    },
    { rootMargin: '-80px 0px -70% 0px', threshold: 0 }
  );
  observed.forEach((el) => observer.observe(el));

  // 關鍵字篩選章節
  const sections = Array.from(document.querySelectorAll('.doc-section'));
  searchInput.addEventListener('input', () => {
    const q = searchInput.value.trim().toLowerCase();
    sections.forEach((sec) => {
      const match = !q || sec.textContent.toLowerCase().includes(q);
      sec.classList.toggle('search-hidden', !match);
    });
  });

  // 深淺色模式
  const savedTheme = localStorage.getItem('manual-theme');
  const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  const initTheme = savedTheme || (prefersDark ? 'dark' : 'light');
  document.documentElement.setAttribute('data-theme', initTheme);

  document.getElementById('themeToggle').addEventListener('click', () => {
    const current = document.documentElement.getAttribute('data-theme');
    const next = current === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    localStorage.setItem('manual-theme', next);
  });

  // 字體大小調整 (85% ~ 145%)
  const FONT_MIN = 0.85;
  const FONT_MAX = 1.45;
  const FONT_STEP = 0.1;
  let fontScale = parseFloat(localStorage.getItem('manual-font-scale')) || 1;
  fontScale = Math.min(FONT_MAX, Math.max(FONT_MIN, fontScale));

  const fontDecBtn = document.getElementById('fontDecBtn');
  const fontIncBtn = document.getElementById('fontIncBtn');

  function applyFontScale() {
    document.documentElement.style.setProperty('--font-scale', fontScale.toFixed(2));
    localStorage.setItem('manual-font-scale', fontScale.toFixed(2));
    fontDecBtn.disabled = fontScale <= FONT_MIN + 0.01;
    fontIncBtn.disabled = fontScale >= FONT_MAX - 0.01;
  }

  fontDecBtn.addEventListener('click', () => {
    fontScale = Math.max(FONT_MIN, +(fontScale - FONT_STEP).toFixed(2));
    applyFontScale();
  });
  fontIncBtn.addEventListener('click', () => {
    fontScale = Math.min(FONT_MAX, +(fontScale + FONT_STEP).toFixed(2));
    applyFontScale();
  });
  applyFontScale();

  // 列印 / 匯出 PDF
  document.getElementById('printBtn').addEventListener('click', () => window.print());

  // 回到頂端
  const backToTop = document.getElementById('backToTop');
  window.addEventListener('scroll', () => {
    backToTop.hidden = window.scrollY < 320;
  });
  backToTop.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));

  // 圖片點擊放大檢視 (Lightbox)
  const lightbox = document.createElement('div');
  lightbox.className = 'img-lightbox';
  lightbox.hidden = true;
  lightbox.innerHTML = '<img alt="放大預覽" />';
  document.body.appendChild(lightbox);
  const lbImg = lightbox.querySelector('img');

  root.addEventListener('click', (e) => {
    if (e.target.matches('.doc-figure img')) {
      lbImg.src = e.target.src;
      lightbox.hidden = false;
    }
  });
  lightbox.addEventListener('click', () => {
    lightbox.hidden = true;
    lbImg.src = '';
  });
})();
