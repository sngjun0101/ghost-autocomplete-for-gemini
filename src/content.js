(() => {
  'use strict';

  const STORAGE_KEY = 'gca_config_v1';
  const GHOST_ID = 'gca-ghost-overlay';
  const DOCK_ID = 'gca-dock-wrap';
  const SETTLE_MS = 950;

  let cfg = {
    enabled: true,
    autoTrigger: true,
    displayMode: 'ghost',
    showStatusBar: true,
    model: 'gemini-helium',
    reasoningEffort: 'low',
    maxTurns: 12,
  };

  const state = {
    url: location.href,
    suggestion: '',
    partialRemaining: '',
    metaLabel: '',
    debugNote: '',
    loading: false,
    dismissed: false,
    lastSampledSig: '',
    baselineSig: '',
    wasStreaming: false,
    lastTurnLen: 0,
    lastChangeTs: 0,
    reqSeq: 0,
  };

  let settleTimer = null;
  let pollTimer = null;
  let editorBound = null;
  let resizeObserver = null;
  let lastAppliedMinH = 0;
  let repositionRaf = 0;

  const isVisible = (el) => {
    if (!el || el.isConnected === false || el.hidden) return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 4 && rect.height > 4;
  };

  function detectTheme() {
    try {
      const bg = getComputedStyle(document.body).backgroundColor || '';
      const m = /rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/.exec(bg);
      if (m) {
        const lum = (Number(m[1]) * 299 + Number(m[2]) * 587 + Number(m[3]) * 114) / 1000;
        return lum > 140 ? 'light' : 'dark';
      }
    } catch {}
    return window.matchMedia?.('(prefers-color-scheme: light)')?.matches ? 'light' : 'dark';
  }

  function findEditor() {
    const selectors = [
      'rich-textarea .ql-editor[contenteditable="true"]',
      'div.ql-editor[contenteditable="true"][role="textbox"]',
      'rich-textarea [contenteditable="true"]',
      '[data-test-id="input-box"] [contenteditable="true"]',
      'div[contenteditable="true"][role="textbox"]',
      'textarea[aria-label]',
    ];
    for (const sel of selectors) {
      const nodes = document.querySelectorAll(sel);
      for (const n of nodes) {
        if (isVisible(n)) return n;
      }
    }
    return null;
  }

  function findOuterPill(editor) {
    if (!editor) return null;
    const edRect = editor.getBoundingClientRect();
    let best = null;
    let cur = editor.parentElement;
    for (let depth = 0; cur && cur !== document.body && depth < 10; depth++, cur = cur.parentElement) {
      const r = cur.getBoundingClientRect();
      if (r.width < edRect.width || r.height < edRect.height) continue;
      if (r.width > window.innerWidth * 0.96 || r.height > window.innerHeight * 0.55) break;
      const st = getComputedStyle(cur);
      const rad = parseFloat(st.borderTopLeftRadius) || 0;
      const hasShadow = st.boxShadow && st.boxShadow !== 'none';
      const hasBorder = (parseFloat(st.borderTopWidth) || 0) > 0 && st.borderTopColor !== 'rgba(0, 0, 0, 0)';
      const bg = st.backgroundColor || '';
      const hasBg = bg && bg !== 'transparent' && bg !== 'rgba(0, 0, 0, 0)';
      if (rad >= 12 && (hasShadow || hasBorder || hasBg)) {
        best = cur;
      }
    }
    return best || editor.closest('input-area-v2, .input-area-container, .text-input-field, rich-textarea') || editor.parentElement;
  }

  function restoreHiddenPlaceholders() {
    document.querySelectorAll('[data-gca-ph-hidden]').forEach((el) => el.removeAttribute('data-gca-ph-hidden'));
    document.querySelectorAll('[data-gca-saved-data-ph]').forEach((el) => {
      el.setAttribute('data-placeholder', el.getAttribute('data-gca-saved-data-ph') || '');
      el.removeAttribute('data-gca-saved-data-ph');
    });
    document.querySelectorAll('[data-gca-saved-ph]').forEach((el) => {
      el.setAttribute('placeholder', el.getAttribute('data-gca-saved-ph') || '');
      el.removeAttribute('data-gca-saved-ph');
    });
  }

  function hideOverlappingPlaceholders(editor) {
    if (!editor) return;
    const scope = editor.closest('rich-textarea, .text-input-field, .input-area-container, input-area-v2') || editor.parentElement;
    if (!scope) return;
    const phTargets = [scope, editor, ...scope.querySelectorAll('[data-placeholder], [placeholder]')];
    for (const t of phTargets) {
      if (t.hasAttribute?.('data-placeholder') && !t.hasAttribute('data-gca-saved-data-ph')) {
        const val = t.getAttribute('data-placeholder');
        if (val) {
          t.setAttribute('data-gca-saved-data-ph', val);
          t.setAttribute('data-placeholder', '');
        }
      }
      if (t.hasAttribute?.('placeholder') && !t.hasAttribute('data-gca-saved-ph')) {
        const val = t.getAttribute('placeholder');
        if (val) {
          t.setAttribute('data-gca-saved-ph', val);
          t.setAttribute('placeholder', '');
        }
      }
    }
    const edRect = editor.getBoundingClientRect();
    const candidates = scope.querySelectorAll('*');
    for (const el of candidates) {
      if (el === editor || editor.contains(el) || el.contains(editor)) continue;
      if (el.closest('button, [role="button"], mat-icon, svg')) continue;
      const txt = String(el.textContent || '').trim();
      if (!txt || txt.length > 80) continue;
      const cls = String(el.className || '');
      const isNamedPh = /placeholder/i.test(cls) || el.hasAttribute('data-placeholder');
      const r = el.getBoundingClientRect();
      if (r.width < 8 || r.height < 8) continue;
      const overlapsHoriz = r.left < edRect.right - 4 && r.right > edRect.left + 4;
      const overlapsVert = r.top < edRect.bottom - 2 && r.bottom > edRect.top + 2;
      if ((isNamedPh || (overlapsHoriz && overlapsVert)) && !el.querySelector('button, [role="button"], input, textarea, [contenteditable]')) {
        el.setAttribute('data-gca-ph-hidden', '1');
      }
    }
  }

  function getEditorText(editor) {
    if (!editor) return '';
    if (typeof editor.value === 'string') return editor.value;
    const raw = String(editor.innerText ?? editor.textContent ?? '').replace(/\u200B/g, '');
    return raw.trim();
  }

  function insertTextIntoEditor(editor, text) {
    if (!editor || !text) return false;
    editor.focus();

    if (typeof editor.value === 'string') {
      editor.value = text;
      editor.selectionStart = editor.selectionEnd = text.length;
      editor.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    }

    try {
      const sel = window.getSelection();
      const range = document.createRange();
      range.selectNodeContents(editor);
      sel.removeAllRanges();
      sel.addRange(range);
      if (document.execCommand('insertText', false, text)) {
        return true;
      }
    } catch {}

    try {
      const p = editor.querySelector('p') || editor;
      p.textContent = text;
      editor.classList?.remove?.('ql-blank');
      editor.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: text }));
      const sel = window.getSelection();
      const range = document.createRange();
      range.selectNodeContents(p);
      range.collapse(false);
      sel.removeAllRanges();
      sel.addRange(range);
      return true;
    } catch {
      return false;
    }
  }

  const SKIP_NODE_SEL = [
    'model-thoughts',
    '.thoughts-container',
    '.thought-panel',
    '[data-test-id*="thought" i]',
    'message-actions',
    '.response-footer',
    '.action-buttons',
    'feedback-buttons',
    'tts-control',
    'source-footnote',
    'sources-carousel',
    '.code-block-decoration',
    'button',
    'mat-icon',
    'svg',
    'script',
    'style',
    '[aria-hidden="true"]',
  ].join(', ');

  function extractCleanText(root) {
    if (!root) return '';
    const blockTags = /^(?:P|DIV|LI|PRE|H[1-6]|BLOCKQUOTE|SECTION|ARTICLE|TR)$/;
    const walk = (node) => {
      if (!node) return '';
      if (node.nodeType === 3) return node.nodeValue || '';
      if (node.nodeType !== 1) return '';
      if (node.matches?.(SKIP_NODE_SEL)) return '';
      const tag = String(node.tagName || '').toUpperCase();
      if (tag === 'BR') return '\n';
      let out = '';
      for (let c = node.firstChild; c; c = c.nextSibling) out += walk(c);
      return blockTags.test(tag) ? `${out}\n` : out;
    };
    return walk(root)
      .replace(/\r\n/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  function extractTurns() {
    const turnSelector = [
      'user-query',
      'model-response',
      '[data-test-id="user-query"]',
      '[data-test-id="model-response"]',
    ].join(', ');

    const nodes = [...document.querySelectorAll(turnSelector)].filter((el) => {
      if (!isVisible(el)) return false;
      let p = el.parentElement;
      while (p) {
        if (p.matches?.(turnSelector)) return false;
        p = p.parentElement;
      }
      return true;
    });

    const turns = [];
    for (const el of nodes) {
      const tag = String(el.tagName || '').toLowerCase();
      const tid = String(el.getAttribute('data-test-id') || '').toLowerCase();
      const isUser = tag === 'user-query' || tid.includes('user');
      const role = isUser ? 'user' : 'assistant';

      let target = el;
      if (isUser) {
        target = el.querySelector('.query-text, .user-query-bubble-with-background, [data-test-id="query-text"]') || el;
      } else {
        target = el.querySelector('message-content, .model-response-text, .markdown') || el;
      }

      const text = extractCleanText(target);
      if (!text) continue;
      const prev = turns[turns.length - 1];
      if (prev && prev.role === role) {
        prev.text = `${prev.text}\n\n${text}`.slice(-2800);
      } else {
        turns.push({ role, text });
      }
    }

    const limit = Number(cfg.maxTurns) || 12;
    return turns.slice(-limit);
  }

  function isGeminiStreaming() {
    const stopSelectors = [
      'button[aria-label*="Stop" i]',
      'button[aria-label*="중지"]',
      'button[aria-label*="멈춤"]',
      'button[mattooltip*="Stop" i]',
      'button[mattooltip*="중지"]',
      'mat-icon[fonticon="stop"]',
      'mat-icon[data-mat-icon-name="stop"]',
      '.stop-icon',
      'model-response [aria-busy="true"]',
      'model-response .loading-indicator',
      'model-response mat-progress-bar',
    ];
    for (const sel of stopSelectors) {
      const hits = document.querySelectorAll(sel);
      for (const el of hits) {
        if (isVisible(el)) return true;
      }
    }
    return false;
  }

  function computeTurnsSig(turns) {
    if (!turns.length) return '';
    return turns.map((t) => `${t.role[0]}:${t.text.length}:${t.text.slice(-48)}`).join('|');
  }

  function removeGhostOverlay() {
    if (repositionRaf) {
      cancelAnimationFrame(repositionRaf);
      repositionRaf = 0;
    }
    lastAppliedMinH = 0;
    document.getElementById(GHOST_ID)?.remove();
    restoreHiddenPlaceholders();
    document.querySelectorAll('[data-gca-ghost-active]').forEach((el) => {
      el.removeAttribute('data-gca-ghost-active');
    });
    document.querySelectorAll('[data-gca-ghost-editor]').forEach((el) => {
      el.removeAttribute('data-gca-ghost-editor');
      el.style?.removeProperty?.('--gca-ghost-min-h');
    });
  }

  function removeDockWrap() {
    document.getElementById(DOCK_ID)?.remove();
  }

  function syncDockPosition(editor) {
    const wrap = document.getElementById(DOCK_ID);
    if (!wrap || !editor) return;
    const pill = findOuterPill(editor);
    const rect = (pill || editor).getBoundingClientRect();
    if (rect.width < 40 || rect.height < 12) return;
    const bottomGap = Math.max(8, window.innerHeight - rect.top + 8);
    wrap.style.left = `${Math.max(8, rect.left)}px`;
    wrap.style.width = `${Math.min(rect.width, window.innerWidth - 16)}px`;
    wrap.style.bottom = `${bottomGap}px`;
  }

  function syncOverlayPosition(editor, overlay) {
    if (!editor || !overlay || !overlay.isConnected) return;
    const rect = editor.getBoundingClientRect();
    if (rect.width < 20 || rect.height < 12) return;
    overlay.style.left = `${rect.left}px`;
    overlay.style.top = `${rect.top}px`;
    overlay.style.width = `${rect.width}px`;
    syncDockPosition(editor);
  }

  function renderGhostOverlay(editor) {
    const showGhost =
      cfg.enabled &&
      (cfg.displayMode === 'ghost' || cfg.displayMode === 'both') &&
      Boolean(state.suggestion) &&
      !state.dismissed &&
      editor &&
      getEditorText(editor).length === 0;

    if (!showGhost) {
      removeGhostOverlay();
      syncDockPosition(editor);
      return;
    }

    const rect = editor.getBoundingClientRect();
    if (rect.width < 20 || rect.height < 12) {
      removeGhostOverlay();
      return;
    }

    editor.setAttribute('data-gca-ghost-active', '1');
    editor.setAttribute('data-gca-ghost-editor', '1');
    const richParent = editor.closest('rich-textarea');
    if (richParent) richParent.setAttribute('data-gca-ghost-active', '1');
    hideOverlappingPlaceholders(editor);

    const style = getComputedStyle(editor);
    const theme = detectTheme();

    let overlay = document.getElementById(GHOST_ID);
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.id = GHOST_ID;
      document.body.appendChild(overlay);
    }

    overlay.setAttribute('data-gca-theme', theme);
    overlay.style.left = `${rect.left}px`;
    overlay.style.top = `${rect.top}px`;
    overlay.style.width = `${rect.width}px`;
    overlay.style.height = 'auto';
    overlay.style.maxHeight = '156px';
    overlay.style.paddingTop = style.paddingTop;
    overlay.style.paddingRight = style.paddingRight;
    overlay.style.paddingBottom = style.paddingBottom;
    overlay.style.paddingLeft = style.paddingLeft;
    overlay.style.fontFamily = style.fontFamily;
    overlay.style.fontSize = style.fontSize;
    overlay.style.lineHeight = style.lineHeight;
    overlay.style.letterSpacing = style.letterSpacing;

    if (overlay.dataset.gcaText !== state.suggestion) {
      overlay.dataset.gcaText = state.suggestion;
      overlay.replaceChildren();
      overlay.appendChild(document.createTextNode(state.suggestion));
      const badge = document.createElement('span');
      badge.className = 'gca-tab-badge';
      badge.textContent = 'Tab';
      overlay.appendChild(badge);
    }

    const neededH = Math.min(156, Math.ceil(overlay.getBoundingClientRect().height));
    if (neededH > 0 && Math.abs(neededH - lastAppliedMinH) > 2) {
      lastAppliedMinH = neededH;
      editor.style.setProperty('--gca-ghost-min-h', `${neededH}px`);
      if (repositionRaf) cancelAnimationFrame(repositionRaf);
      repositionRaf = requestAnimationFrame(() => {
        repositionRaf = 0;
        syncOverlayPosition(editor, overlay);
      });
      setTimeout(() => syncOverlayPosition(editor, overlay), 120);
    } else {
      syncOverlayPosition(editor, overlay);
    }
  }

  function appendTextIntoEditor(editor, chunk) {
    if (!editor || !chunk) return false;
    editor.focus();
    if (typeof editor.value === 'string') {
      editor.value += chunk;
      editor.selectionStart = editor.selectionEnd = editor.value.length;
      editor.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    }
    try {
      const sel = window.getSelection();
      const range = document.createRange();
      range.selectNodeContents(editor);
      range.collapse(false);
      sel.removeAllRanges();
      sel.addRange(range);
      if (document.execCommand('insertText', false, chunk)) {
        return true;
      }
    } catch {}
    return insertTextIntoEditor(editor, `${getEditorText(editor)}${chunk}`);
  }

  function acceptSuggestion() {
    const editor = findEditor();
    const text = state.partialRemaining || state.suggestion;
    if (!editor || !text) return false;
    const ok = state.partialRemaining ? appendTextIntoEditor(editor, text) : insertTextIntoEditor(editor, text);
    if (!ok) return false;
    state.dismissed = true;
    state.suggestion = '';
    state.partialRemaining = '';
    renderAll();
    return true;
  }

  function acceptNextWord() {
    const editor = findEditor();
    const pool = state.partialRemaining || state.suggestion;
    if (!editor || !pool) return false;
    const m = /^\S+\s*/.exec(pool);
    const chunk = m ? m[0] : pool;
    const rest = pool.slice(chunk.length);
    const ok = state.partialRemaining ? appendTextIntoEditor(editor, chunk) : insertTextIntoEditor(editor, chunk);
    if (!ok) return false;
    if (!rest) {
      state.dismissed = true;
      state.suggestion = '';
      state.partialRemaining = '';
    } else {
      state.suggestion = '';
      state.partialRemaining = rest;
    }
    renderAll();
    return true;
  }

  function dismissSuggestion() {
    state.dismissed = true;
    state.suggestion = '';
    state.partialRemaining = '';
    state.debugNote = '';
    renderAll();
  }

  function renderDockBar(editor) {
    if (!cfg.enabled || !editor) {
      removeDockWrap();
      return;
    }

    const showCard = (cfg.displayMode === 'card' || cfg.displayMode === 'both') && Boolean(state.suggestion) && !state.dismissed;
    const showErrorBar = Boolean(state.debugNote) && !state.dismissed;
    const showLoadingBar = state.loading;
    const showPartialBar = Boolean(state.partialRemaining) && !state.dismissed;
    const showSuccessBar = cfg.showStatusBar && Boolean(state.suggestion) && !state.dismissed;

    if (!showCard && !showErrorBar && !showLoadingBar && !showPartialBar && !showSuccessBar) {
      removeDockWrap();
      return;
    }

    let wrap = document.getElementById(DOCK_ID);
    if (!wrap) {
      wrap = document.createElement('div');
      wrap.id = DOCK_ID;
      document.body.appendChild(wrap);
    }

    wrap.setAttribute('data-gca-theme', detectTheme());
    wrap.replaceChildren();

    if (showCard) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'gca-card';
      btn.addEventListener('click', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        acceptSuggestion();
      });
      const txt = document.createElement('span');
      txt.className = 'gca-card-text';
      txt.textContent = state.suggestion;
      const hint = document.createElement('span');
      hint.className = 'gca-card-hint';
      hint.textContent = 'Tab / 클릭';
      btn.append(txt, hint);
      wrap.appendChild(btn);
    }

    if (showLoadingBar || showErrorBar || showPartialBar || showSuccessBar) {
      const bar = document.createElement('div');
      bar.className = showErrorBar ? 'gca-bar is-error' : 'gca-bar';

      const txt = document.createElement('span');
      txt.className = 'gca-bar-text';
      if (showLoadingBar) {
        txt.textContent = `[AutoComplete · ${cfg.model} · ${cfg.reasoningEffort}] 다음 입력 예측 중...`;
      } else if (showErrorBar) {
        txt.textContent = state.debugNote;
      } else if (showPartialBar) {
        txt.textContent = `[남은 제안 · Ctrl+→ 어절 / Tab 전체] ${state.partialRemaining}`;
      } else {
        txt.textContent = `[${state.metaLabel || `${cfg.model} · ${cfg.reasoningEffort}`}] Tab 전체 · Ctrl+→ 어절 · Alt+G 재생성`;
      }

      const acts = document.createElement('span');
      acts.className = 'gca-bar-actions';

      const mkBtn = (label, title, onClick) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'gca-mini-btn';
        b.textContent = label;
        b.title = title;
        b.addEventListener('click', (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          onClick();
        });
        return b;
      };

      if ((showSuccessBar && !showCard) || showPartialBar) {
        acts.appendChild(mkBtn('적용', '나머지 전체 적용 (Tab)', () => acceptSuggestion()));
      }
      if (!showLoadingBar) {
        acts.appendChild(mkBtn('↻', '다시 생성 (Alt+G)', () => void requestSuggestion({ forceRefresh: true })));
      }
      acts.appendChild(mkBtn('×', '닫기 (Esc)', () => dismissSuggestion()));

      bar.append(txt, acts);
      wrap.appendChild(bar);
    }

    syncDockPosition(editor);
  }

  function renderAll() {
    const editor = findEditor();
    renderDockBar(editor);
    renderGhostOverlay(editor);
    syncDockPosition(editor);
  }

  function formatDebugNote(res) {
    const d = res?.debugInfo || {};
    const parts = ['AutoComplete'];
    if (d.model) parts.push(d.model);
    if (d.effort) parts.push(d.effort);
    if (typeof d.latencyMs === 'number' && d.latencyMs > 0) parts.push(`${(d.latencyMs / 1000).toFixed(1)}s`);
    if (d.finishReason) parts.push(d.finishReason);
    const head = `[${parts.join(' · ')}]`;
    const body = String(d.detail || res?.reason || '제안 생성 실패').trim();
    const raw = d.rawPreview ? ` — raw: ${d.rawPreview}` : '';
    return `${head} ${body}${raw}`;
  }

  async function requestSuggestion({ forceRefresh = false } = {}) {
    if (!cfg.enabled) return;
    const editor = findEditor();
    if (!editor) return;
    if (!forceRefresh && getEditorText(editor).length > 0) return;

    const turns = extractTurns();
    if (!turns.length || turns[turns.length - 1].role !== 'assistant') {
      if (forceRefresh) {
        state.debugNote = '[AutoComplete] 완료된 Gemini 응답을 찾지 못함';
        state.dismissed = false;
        renderAll();
      }
      return;
    }

    const sig = computeTurnsSig(turns);
    if (!forceRefresh && sig === state.lastSampledSig) return;

    const seq = ++state.reqSeq;
    state.lastSampledSig = sig;
    state.loading = true;
    state.dismissed = false;
    state.debugNote = '';
    state.partialRemaining = '';
    if (forceRefresh) state.suggestion = '';
    renderAll();

    try {
      const res = await chrome.runtime.sendMessage({
        type: 'GCA_SUGGEST',
        payload: { turns, forceRefresh },
      });
      if (seq !== state.reqSeq) return;
      state.loading = false;

      if (res?.cancelled) {
        renderAll();
        return;
      }

      if (res?.ok && res.suggestion) {
        state.suggestion = res.suggestion;
        state.partialRemaining = '';
        const m = res.meta || {};
        state.metaLabel = [
          m.model || cfg.model,
          m.fallbackUsed ? 'fallback' : '',
          m.effort || cfg.reasoningEffort,
          typeof m.latencyMs === 'number' ? `${(m.latencyMs / 1000).toFixed(1)}s` : '',
          res.cached ? 'cache' : '',
        ]
          .filter(Boolean)
          .join(' · ');
        state.debugNote = '';
      } else {
        state.suggestion = '';
        state.metaLabel = '';
        state.debugNote = formatDebugNote(res);
      }
      renderAll();
    } catch (err) {
      if (seq !== state.reqSeq) return;
      state.loading = false;
      state.suggestion = '';
      state.debugNote = `[AutoComplete] 확장 통신 실패: ${String(err?.message || err)}`;
      renderAll();
    }
  }

  function bindEditor(editor) {
    if (!editor || editor === editorBound) return;
    editorBound = editor;

    const onInput = (ev) => {
      if (ev?.isTrusted && state.partialRemaining) {
        state.partialRemaining = '';
        renderAll();
      }
      if (getEditorText(editor).length > 0) {
        removeGhostOverlay();
      } else {
        renderGhostOverlay(editor);
      }
    };

    editor.addEventListener('input', onInput, true);
    editor.addEventListener('compositionstart', () => removeGhostOverlay(), true);
    editor.addEventListener('keyup', onInput, true);
    editor.addEventListener('focus', () => renderGhostOverlay(editor), true);

    if (resizeObserver) resizeObserver.disconnect();
    resizeObserver = new ResizeObserver(() => renderGhostOverlay(editor));
    resizeObserver.observe(editor);
  }

  document.addEventListener(
    'keydown',
    (ev) => {
      if (!cfg.enabled || ev.isComposing || ev.keyCode === 229) return;

      if (ev.altKey && !ev.ctrlKey && !ev.metaKey && String(ev.key || '').toLowerCase() === 'g') {
        ev.preventDefault();
        ev.stopPropagation();
        void requestSuggestion({ forceRefresh: true });
        return;
      }

      if (ev.key === 'Escape' && (state.suggestion || state.partialRemaining || state.debugNote)) {
        dismissSuggestion();
        return;
      }

      if (ev.key === 'ArrowRight' && ev.ctrlKey && !ev.shiftKey && !ev.altKey && !ev.metaKey) {
        const editor = findEditor();
        const hasPool = Boolean(state.partialRemaining || (state.suggestion && getEditorText(editor).length === 0));
        if (!editor || !hasPool || state.dismissed) return;
        const active = document.activeElement;
        const inEditor = active === editor || editor.contains(active) || active === document.body;
        if (!inEditor) return;
        ev.preventDefault();
        ev.stopPropagation();
        acceptNextWord();
        return;
      }

      if (ev.key === 'Tab' && !ev.shiftKey && !ev.ctrlKey && !ev.altKey && !ev.metaKey) {
        const editor = findEditor();
        const hasPool = Boolean(state.partialRemaining || (state.suggestion && getEditorText(editor).length === 0));
        if (!editor || !hasPool || state.dismissed) return;
        const active = document.activeElement;
        const inEditor = active === editor || editor.contains(active) || active === document.body;
        if (!inEditor) return;
        ev.preventDefault();
        ev.stopPropagation();
        acceptSuggestion();
      }
    },
    true
  );

  window.addEventListener('resize', () => {
    const ed = findEditor();
    renderGhostOverlay(ed);
    syncDockPosition(ed);
  }, { passive: true });
  window.addEventListener('scroll', () => {
    const ed = findEditor();
    renderGhostOverlay(ed);
    syncDockPosition(ed);
  }, true);

  function resetForConversationChange() {
    if (settleTimer) {
      clearTimeout(settleTimer);
      settleTimer = null;
    }
    state.reqSeq++;
    state.loading = false;
    state.suggestion = '';
    state.partialRemaining = '';
    state.debugNote = '';
    state.metaLabel = '';
    state.dismissed = false;
    state.wasStreaming = false;
    const turns = extractTurns();
    const sig = computeTurnsSig(turns);
    state.baselineSig = sig;
    state.lastSampledSig = sig;
    state.lastTurnLen = turns.length ? turns[turns.length - 1].text.length : 0;
    state.lastChangeTs = Date.now();
    chrome.runtime.sendMessage({ type: 'GCA_CANCEL' }).catch(() => {});
    renderAll();
  }

  function tick() {
    if (!cfg.enabled) {
      removeGhostOverlay();
      removeDockWrap();
      return;
    }

    if (location.href !== state.url) {
      state.url = location.href;
      resetForConversationChange();
      return;
    }

    const editor = findEditor();
    if (editor) bindEditor(editor);

    const turns = extractTurns();
    const streaming = isGeminiStreaming();
    const lastTurn = turns[turns.length - 1];
    const lastIsAssistant = Boolean(lastTurn && lastTurn.role === 'assistant');
    const curLen = lastTurn ? lastTurn.text.length : 0;
    const curSig = computeTurnsSig(turns);

    if (!state.baselineSig && curSig && !streaming) {
      state.baselineSig = curSig;
      state.lastSampledSig = curSig;
      state.lastTurnLen = curLen;
      return;
    }

    if (curLen !== state.lastTurnLen) {
      state.lastTurnLen = curLen;
      state.lastChangeTs = Date.now();
      if (lastIsAssistant) {
        state.wasStreaming = true;
        if (state.suggestion || state.debugNote) {
          state.suggestion = '';
          state.debugNote = '';
          renderAll();
        }
      }
    }

    if (streaming) {
      state.wasStreaming = true;
      if (settleTimer) {
        clearTimeout(settleTimer);
        settleTimer = null;
      }
      if (state.suggestion || state.debugNote) {
        state.suggestion = '';
        state.debugNote = '';
        renderAll();
      }
      return;
    }

    if (state.wasStreaming && lastIsAssistant && curSig && curSig !== state.lastSampledSig) {
      const idleFor = Date.now() - state.lastChangeTs;
      if (idleFor >= SETTLE_MS) {
        state.wasStreaming = false;
        if (cfg.autoTrigger) {
          void requestSuggestion({ forceRefresh: false });
        }
      } else if (!settleTimer) {
        settleTimer = setTimeout(() => {
          settleTimer = null;
          tick();
        }, SETTLE_MS - idleFor + 60);
      }
      return;
    }

    renderGhostOverlay(editor);
  }

  async function init() {
    try {
      const stored = await chrome.storage.local.get(STORAGE_KEY);
      if (stored?.[STORAGE_KEY]) {
        cfg = { ...cfg, ...stored[STORAGE_KEY] };
      }
    } catch {}

    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local' || !changes[STORAGE_KEY]) return;
      cfg = { ...cfg, ...(changes[STORAGE_KEY].newValue || {}) };
      if (!cfg.enabled) {
        removeGhostOverlay();
        removeDockWrap();
      } else {
        renderAll();
      }
    });

    resetForConversationChange();
    pollTimer = setInterval(tick, 350);
  }

  void init();
})();
