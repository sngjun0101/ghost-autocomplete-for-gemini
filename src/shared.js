export const STORAGE_KEY = 'gca_config_v1';

export const ALLOWED_EFFORTS = Object.freeze([
  'minimal',
  'low',
  'medium',
  'high',
  'none',
  'default',
]);

export const ALLOWED_PROTOCOLS = Object.freeze(['auto', 'openai-compat', 'gemini', 'anthropic']);
export const ALLOWED_DISPLAY_MODES = Object.freeze(['ghost', 'card', 'both']);

export const PROVIDER_PRESETS = Object.freeze({
  'gemini-openai': {
    label: 'Google AI Studio (OpenAI 호환 · 추천)',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    protocol: 'openai-compat',
    model: 'gemini-helium',
    fallbackModel: 'gemini-3.5-flash-lite',
    effort: 'low',
  },
  'gemini-native': {
    label: 'Google AI Studio (Gemini 네이티브)',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    protocol: 'gemini',
    model: 'gemini-helium',
    fallbackModel: 'gemini-3.5-flash-lite',
    effort: 'low',
  },
  openai: {
    label: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    protocol: 'openai-compat',
    model: 'gpt-4.1-mini',
    fallbackModel: 'gpt-4o-mini',
    effort: 'default',
  },
  anthropic: {
    label: 'Anthropic (Claude)',
    baseUrl: 'https://api.anthropic.com/v1',
    protocol: 'anthropic',
    model: 'claude-haiku-4-5',
    fallbackModel: '',
    effort: 'default',
  },
  openrouter: {
    label: 'OpenRouter',
    baseUrl: 'https://openrouter.ai/api/v1',
    protocol: 'openai-compat',
    model: 'google/gemini-2.5-flash-lite',
    fallbackModel: '',
    effort: 'low',
  },
  deepseek: {
    label: 'DeepSeek',
    baseUrl: 'https://api.deepseek.com/v1',
    protocol: 'openai-compat',
    model: 'deepseek-chat',
    fallbackModel: '',
    effort: 'default',
  },
  groq: {
    label: 'Groq',
    baseUrl: 'https://api.groq.com/openai/v1',
    protocol: 'openai-compat',
    model: 'llama-3.3-70b-versatile',
    fallbackModel: '',
    effort: 'default',
  },
  ollama: {
    label: 'Ollama (로컬)',
    baseUrl: 'http://localhost:11434/v1',
    protocol: 'openai-compat',
    model: 'qwen2.5:7b',
    fallbackModel: '',
    effort: 'default',
  },
  lmstudio: {
    label: 'LM Studio (로컬)',
    baseUrl: 'http://localhost:1234/v1',
    protocol: 'openai-compat',
    model: 'local-model',
    fallbackModel: '',
    effort: 'default',
  },
});

export const DEFAULT_SYSTEM_PROMPT = [
  "This is a system-generated request to predict the user's next message, not a message written by the user.",
  'The predicted text will appear as an editable draft inside the empty composer and will never be sent automatically; the user may accept, edit, or ignore it.',
  '',
  "Read the entire visible conversation, not just the latest turn, to infer the user's underlying goal and predict the single message they are most likely to type next.",
  '- Ground the prediction in concrete topics, actions, or objects already present in the conversation, rather than generic conversation-fillers, empty praise, or textbook prompts.',
  '- Stay strictly within the background and familiarity the user has explicitly shown in prior turns; never assume knowledge they have not demonstrated or ask about basics they clearly know.',
  "- Write strictly from the human user's perspective, matching their tone, phrasing, and level of formality. Never speak as the AI assistant.",
  '- Never fabricate placeholder brackets such as [paste logs here]. If continuing strictly requires unseen files, logs, or external data from the user, return null.',
  '- When multiple valid continuations exist, commit to the single most strongly grounded move instead of returning null over minor wording uncertainty.',
  '',
  'Return null ONLY when:',
  '1. The conversation has cleanly concluded and there is no meaningful next step to pursue.',
  '2. The thread involves personal, emotional, or interpersonal matters.',
  '3. The user asked to be quizzed and a suggestion could reveal or spoil the answer.',
  '',
  'Output constraints:',
  '- Produce exactly one single-line user message of at most 240 characters, or null.',
  '- Include no alternatives, bullet points, or explanations.',
].join('\n');

export const DEFAULT_CONFIG = Object.freeze({
  enabled: true,
  autoTrigger: true,
  apiKey: '',
  baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
  protocol: 'auto',
  model: 'gemini-helium',
  fallbackModel: 'gemini-3.5-flash-lite',
  reasoningEffort: 'low',
  displayMode: 'ghost',
  maxTurns: 12,
  maxTotalChars: 16000,
  customPrompt: '',
});

export function normalizeEffort(raw) {
  const v = String(raw || '').trim().toLowerCase();
  return ALLOWED_EFFORTS.includes(v) ? v : 'low';
}

export function normalizeProtocol(raw) {
  const v = String(raw || '').trim().toLowerCase();
  return ALLOWED_PROTOCOLS.includes(v) ? v : 'auto';
}

export function normalizeDisplayMode(raw) {
  const v = String(raw || '').trim().toLowerCase();
  return ALLOWED_DISPLAY_MODES.includes(v) ? v : 'ghost';
}

export function normalizeBaseUrl(raw) {
  let s = String(raw || '').trim();
  if (!s) return DEFAULT_CONFIG.baseUrl;
  if (!/^[a-z][a-z\d+.-]*:\/\//i.test(s)) {
    s = (/^(localhost|127\.0\.0\.1|\[::1\])(?=[:/]|$)/i.test(s) ? 'http://' : 'https://') + s;
  }
  return s.replace(/\/+$/, '');
}

export function normalizeConfig(raw = {}) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const turns = Number(src.maxTurns);
  const chars = Number(src.maxTotalChars);
  return {
    enabled: src.enabled === undefined ? DEFAULT_CONFIG.enabled : Boolean(src.enabled),
    autoTrigger: src.autoTrigger === undefined ? DEFAULT_CONFIG.autoTrigger : Boolean(src.autoTrigger),
    apiKey: typeof src.apiKey === 'string' ? src.apiKey.trim() : '',
    baseUrl: normalizeBaseUrl(src.baseUrl || DEFAULT_CONFIG.baseUrl),
    protocol: normalizeProtocol(src.protocol),
    model: typeof src.model === 'string' && src.model.trim() ? src.model.trim() : DEFAULT_CONFIG.model,
    fallbackModel:
      src.fallbackModel === undefined
        ? DEFAULT_CONFIG.fallbackModel
        : typeof src.fallbackModel === 'string'
          ? src.fallbackModel.trim()
          : '',
    reasoningEffort: normalizeEffort(src.reasoningEffort),
    displayMode: normalizeDisplayMode(src.displayMode),
    maxTurns: Number.isFinite(turns) ? Math.max(2, Math.min(30, Math.round(turns))) : DEFAULT_CONFIG.maxTurns,
    maxTotalChars: Number.isFinite(chars) ? Math.max(2000, Math.min(60000, Math.round(chars))) : DEFAULT_CONFIG.maxTotalChars,
    customPrompt: typeof src.customPrompt === 'string' ? src.customPrompt.trim() : '',
  };
}

export function inferProtocol(baseUrl, explicit = 'auto') {
  const p = normalizeProtocol(explicit);
  if (p !== 'auto') return p;
  const u = String(baseUrl || '').trim().toLowerCase();
  try {
    const parsed = new URL(u);
    if (parsed.hostname === 'api.anthropic.com' || /\/messages$/i.test(parsed.pathname)) {
      return 'anthropic';
    }
    if (parsed.hostname === 'generativelanguage.googleapis.com' && !/\/openai(?:\/|$)/i.test(parsed.pathname)) {
      return 'gemini';
    }
  } catch {}
  return 'openai-compat';
}

export function redactSecret(text, apiKey = '') {
  let out = String(text ?? '');
  const key = String(apiKey || '').trim();
  if (key.length >= 4) {
    out = out.split(key).join('***');
    try {
      const enc = encodeURIComponent(key);
      if (enc !== key && enc.length >= 4) out = out.split(enc).join('***');
    } catch {}
  }
  return out
    .replace(/AIza[0-9A-Za-z_-]{20,}/g, 'AIza***')
    .replace(/sk-ant-[0-9A-Za-z_-]{10,}/g, 'sk-ant-***')
    .replace(/sk-[0-9A-Za-z_-]{10,}/g, 'sk-***')
    .replace(/gsk_[0-9A-Za-z_-]{10,}/g, 'gsk_***');
}

export function detectConversationLang(turns = [], fallback = 'Korean') {
  for (let i = turns.length - 1; i >= 0; i--) {
    const t = turns[i];
    if (!t || t.role !== 'user') continue;
    const sample = String(t.text || '')
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/`[^`\n]+`/g, ' ')
      .replace(/https?:\/\/\S+/g, ' ')
      .trim();
    if (!sample) continue;
    if ((sample.match(/[\uac00-\ud7af\u1100-\u11ff\u3130-\u318f]/g) || []).length >= 2) return 'Korean';
    if ((sample.match(/[\u3040-\u30ff]/g) || []).length >= 2) return 'Japanese';
    if ((sample.match(/[\u4e00-\u9fff]/g) || []).length >= 2) return 'Chinese';
    if ((sample.match(/[A-Za-z]{2,}/g) || []).length >= 2) return 'English';
  }
  return fallback;
}

const STOP_RE = /^(?:suggestion|suggestions|output|none|null|nothing|n\/a|empty|silence)\s*:?\.?$/i;

export function parseSuggestionResponse(rawText = '') {
  const cleaned = String(rawText || '')
    .replace(/<think(?:ing)?\b[^>]*>[\s\S]*?<\/think(?:ing)?>/gi, '')
    .replace(/```[\w-]*|```/g, '')
    .trim();

  if (!cleaned) return { suggestion: '', isNull: false, reason: 'empty' };
  if (/^(?:NOTHING|NONE|NULL)\b[\s.!。]*$/i.test(cleaned)) {
    return { suggestion: '', isNull: true, reason: 'explicit-null' };
  }

  const normalizeCandidate = (s) =>
    String(s || '')
      .replace(/[\r\n]+/g, ' ')
      .replace(/^\s*(?:[-*•]\s+|\d+[.)]\s+)/, '')
      .replace(/^["'「『“”]+|["'」』“”]+$/g, '')
      .replace(/\s+/g, ' ')
      .trim();

  const tryParseJson = (str) => {
    try {
      const obj = JSON.parse(str);
      if (obj === null) return { matched: true, isNull: true, value: '' };
      if (typeof obj === 'string') return { matched: true, isNull: false, value: obj };
      if (Array.isArray(obj)) {
        const first = obj.find((item) => typeof item === 'string' || typeof item?.suggestion === 'string');
        if (first === undefined) return { matched: true, isNull: true, value: '' };
        return { matched: true, isNull: false, value: typeof first === 'string' ? first : first.suggestion };
      }
      if (obj && typeof obj === 'object') {
        if (obj.suggestion === null) return { matched: true, isNull: true, value: '' };
        if (typeof obj.suggestion === 'string') return { matched: true, isNull: false, value: obj.suggestion };
        if (Array.isArray(obj.suggestions) && typeof obj.suggestions[0] === 'string') {
          return { matched: true, isNull: false, value: obj.suggestions[0] };
        }
      }
    } catch {}
    return { matched: false, isNull: false, value: '' };
  };

  let candidate = '';
  const direct = tryParseJson(cleaned);
  if (direct.matched) {
    if (direct.isNull) return { suggestion: '', isNull: true, reason: 'json-null' };
    candidate = direct.value;
  } else {
    const objMatch = /\{[\s\S]*\}/.exec(cleaned);
    if (objMatch) {
      const inner = tryParseJson(objMatch[0]);
      if (inner.matched) {
        if (inner.isNull) return { suggestion: '', isNull: true, reason: 'json-null' };
        candidate = inner.value;
      }
    }
    if (!candidate) {
      const firstLine = cleaned.split(/\r?\n/).map((l) => l.trim()).find((l) => l && !/^[{}\[\]]+$/.test(l));
      candidate = firstLine || '';
    }
  }

  const finalText = normalizeCandidate(candidate);
  if (!finalText || STOP_RE.test(finalText)) {
    return { suggestion: '', isNull: false, reason: 'filtered' };
  }
  if (finalText.length > 240) {
    return { suggestion: finalText.slice(0, 240).trim(), isNull: false, reason: 'trimmed' };
  }
  return { suggestion: finalText, isNull: false, reason: 'ok' };
}
