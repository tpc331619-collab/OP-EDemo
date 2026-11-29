(function () {
  const data = window.MANUAL_DATA;
  if (!data) return;

  const root = document.getElementById('manualRoot');
  const tocEl = document.getElementById('toc');
  const footerEl = document.getElementById('manualFooter');
  const topbarTitle = document.getElementById('topbarTitle');
  const sidebarBrand = document.getElementById('sidebarBrand');
  const searchInput = document.getElementById('searchInput');

  function stripTags(str) {
    return String(str || '')
      .replace(/\[\/?(?:紅|藍|綠|橘|小|大|特大|底線|紅框)\]/g, '')
      .replace(/\[(?:色|底):#[0-9a-fA-F]{6}\]/g, '')
      .replace(/\[\/(?:色|底)\]/g, '')
      .replace(/\*\*|==|`/g, '')
      .replace(/\r?\n/g, ' ')
      .trim();
  }

  document.title = stripTags(data.title);
  topbarTitle.textContent = stripTags(data.shortTitle || data.title);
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

  function renderList(items, ordered, start, redBox) {
    const tag = ordered ? 'ol' : 'ul';
    const startAttr = ordered && Number(start) > 1 ? ` start="${Number(start)}"` : '';
    const clsAttr = redBox ? ' class="list-redbox"' : '';
    const lis = items
      .map((item) => {
        if (typeof item === 'string') {
          return `<li>${formatInline(item)}</li>`;
        }
        const label = item.label ? `<strong>${formatInline(item.label)}：</strong>` : '';
        const text = item.text ? formatInline(item.text) : '';
        const imgHtml = item.image
          ? `<figure class="doc-figure" style="margin:10px 0 6px;"><img src="${escapeHtml(item.image)}" alt="${escapeHtml(item.label || '步驟圖片')}" loading="lazy" /></figure>`
          : '';
        const children = item.children ? renderList(item.children, item.ordered) : '';
        return `<li>${label}${text}${imgHtml}${children}</li>`;
      })
      .join('');
    return `<${tag}${startAttr}${clsAttr}>${lis}</${tag}>`;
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
        return renderList(block.items, Boolean(block.ordered), block.start, Boolean(block.redBox));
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
        const fig1 = block.src
          ? `<figure class="doc-figure"><img src="${escapeHtml(block.src)}" alt="${escapeHtml(block.caption || '說明圖片')}" loading="lazy" />${block.caption ? `<figcaption>${formatInline(block.caption)}</figcaption>` : ''}</figure>`
          : '';
        if (block.twoCol || block.src2) {
          const fig2 = block.src2
            ? `<figure class="doc-figure"><img src="${escapeHtml(block.src2)}" alt="${escapeHtml(block.caption2 || '說明圖片 2')}" loading="lazy" />${block.caption2 ? `<figcaption>${formatInline(block.caption2)}</figcaption>` : ''}</figure>`
            : '';
          if (!fig1 && !fig2) return '';
          return `<div class="doc-figure-row">${fig1}${fig2}</div>`;
        }
        return fig1;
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
        if (sec.isPart) {
          return `
            <section class="doc-section doc-part" id="${escapeHtml(sec.id)}">
              <h1>${formatInline(sec.title)}</h1>
              ${sec.intro ? `<p class="doc-intro">${formatInline(sec.intro)}</p>` : ''}
            </section>
          `;
        }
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
      const cls = sec.isPart ? ' class="toc-part"' : '';
      links.push(`<a${cls} href="#${escapeHtml(sec.id)}" data-target="${escapeHtml(sec.id)}">${escapeHtml(stripTags(sec.title))}</a>`);
      (sec.blocks || []).forEach((b) => {
        if (b.type === 'heading' && b.id) {
          links.push(`<a class="toc-sub" href="#${escapeHtml(b.id)}" data-target="${escapeHtml(b.id)}">${escapeHtml(stripTags(b.text))}</a>`);
        }
      });
    });
    tocEl.innerHTML = links.join('');
  }

  function renderCover() {
    const c = data.cover;
    if (!c || !c.enabled) return '';
    const hasBottom = c.meta || c.copyright;
    return `
      <section class="doc-cover">
        <div class="doc-cover-banner"></div>
        <div class="doc-cover-body">
          ${c.eyebrow ? `<div class="doc-cover-eyebrow">${formatInline(c.eyebrow)}</div>` : ''}
          <h1 class="doc-cover-title">${formatInline(c.title || stripTags(data.title))}</h1>
          ${c.subtitle ? `<div class="doc-cover-sub">${formatInline(c.subtitle)}</div>` : ''}
        </div>
        ${hasBottom ? `<div class="doc-cover-bottom">${c.meta ? `<div class="doc-cover-meta">${formatInline(c.meta)}</div>` : ''}${c.copyright ? `<div class="doc-cover-copyright">${formatInline(c.copyright)}</div>` : ''}</div>` : '<div></div>'}
      </section>
    `;
  }

  function renderTocPage() {
    if (!data.showTocPage) return '';
    const items = [];
    (data.sections || []).forEach((sec) => {
      const cls = sec.isPart ? ' class="doc-toc-part"' : '';
      items.push(`<li${cls}><a href="#${escapeHtml(sec.id)}">${escapeHtml(stripTags(sec.title))}</a></li>`);
      (sec.blocks || []).forEach((b) => {
        if (b.type === 'heading' && b.id) {
          items.push(`<li class="doc-toc-sub"><a href="#${escapeHtml(b.id)}">${escapeHtml(stripTags(b.text))}</a></li>`);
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

  root.innerHTML = renderCover() + renderTocPage() + renderHeader() + renderSections();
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

  // 深淺色模式（預設深色）
  const savedTheme = localStorage.getItem('manual-theme');
  const initTheme = savedTheme || 'dark';
  document.documentElement.setAttribute('data-theme', initTheme);

  document.getElementById('themeToggle').addEventListener('click', () => {
    const current = document.documentElement.getAttribute('data-theme');
    const next = current === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    localStorage.setItem('manual-theme', next);
  });

  // 字體大小三段切換 (小 / 中 / 大)
  const fontBtns = Array.from(document.querySelectorAll('.font-seg'));
  let fontScale = localStorage.getItem('manual-font-scale') || '1';
  if (!['0.9', '1', '1.2'].includes(fontScale)) fontScale = '1';

  function applyFontScale(val) {
    fontScale = val;
    document.documentElement.style.setProperty('--font-scale', val);
    localStorage.setItem('manual-font-scale', val);
    fontBtns.forEach((b) => b.classList.toggle('active', b.dataset.font === val));
  }

  fontBtns.forEach((b) => b.addEventListener('click', () => applyFontScale(b.dataset.font)));
  applyFontScale(fontScale);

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
