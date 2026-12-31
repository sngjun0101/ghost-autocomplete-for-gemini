import {
  DEFAULT_CONFIG,
  DEFAULT_SYSTEM_PROMPT,
  PROVIDER_PRESETS,
  STORAGE_KEY,
  normalizeConfig,
} from './shared.js';

const $ = (id) => document.getElementById(id);

const els = {
  enabled: $('enabled'),
  providerPreset: $('providerPreset'),
  protocol: $('protocol'),
  apiKey: $('apiKey'),
  toggleKey: $('toggleKey'),
  baseUrl: $('baseUrl'),
  model: $('model'),
  fallbackModel: $('fallbackModel'),
  modelList: $('modelList'),
  fetchModelsBtn: $('fetchModelsBtn'),
  testBtn: $('testBtn'),
  testResult: $('testResult'),
  reasoningEffort: $('reasoningEffort'),
  displayMode: $('displayMode'),
  maxTurns: $('maxTurns'),
  autoTrigger: $('autoTrigger'),
  customPrompt: $('customPrompt'),
  resetPromptBtn: $('resetPromptBtn'),
  clearPromptBtn: $('clearPromptBtn'),
  clearCacheBtn: $('clearCacheBtn'),
  saveBtn: $('saveBtn'),
  saveToast: $('saveToast'),
};

function showBox(el, text, tone = '') {
  el.textContent = text;
  el.className = tone ? `status is-${tone}` : 'status';
  el.hidden = !text;
}

function readFormConfig() {
  return normalizeConfig({
    enabled: els.enabled.checked,
    autoTrigger: els.autoTrigger.checked,
    apiKey: els.apiKey.value,
    baseUrl: els.baseUrl.value,
    protocol: els.protocol.value,
    model: els.model.value,
    fallbackModel: els.fallbackModel.value,
    reasoningEffort: els.reasoningEffort.value,
    displayMode: els.displayMode.value,
    maxTurns: els.maxTurns.value,
    customPrompt: els.customPrompt.value,
  });
}

function fillForm(cfg) {
  els.enabled.checked = cfg.enabled;
  els.autoTrigger.checked = cfg.autoTrigger;
  els.apiKey.value = cfg.apiKey;
  els.baseUrl.value = cfg.baseUrl;
  els.protocol.value = cfg.protocol;
  els.model.value = cfg.model;
  els.fallbackModel.value = cfg.fallbackModel;
  els.reasoningEffort.value = cfg.reasoningEffort;
  els.displayMode.value = cfg.displayMode;
  els.maxTurns.value = String(cfg.maxTurns);
  els.customPrompt.value = cfg.customPrompt;
}

async function init() {
  const stored = await chrome.storage.local.get(STORAGE_KEY);
  const cfg = normalizeConfig(stored?.[STORAGE_KEY] || DEFAULT_CONFIG);
  fillForm(cfg);
}

els.providerPreset.addEventListener('change', () => {
  const preset = PROVIDER_PRESETS[els.providerPreset.value];
  if (!preset) return;
  els.baseUrl.value = preset.baseUrl;
  els.protocol.value = preset.protocol;
  els.model.value = preset.model;
  els.fallbackModel.value = preset.fallbackModel;
  els.reasoningEffort.value = preset.effort;
  showBox(els.testResult, `${preset.label} 프리셋을 채웠습니다. API 키 확인 후 저장하십시오.`);
});

els.toggleKey.addEventListener('click', () => {
  const nextType = els.apiKey.type === 'password' ? 'text' : 'password';
  els.apiKey.type = nextType;
  els.toggleKey.textContent = nextType === 'password' ? '보기' : '숨기기';
});

els.resetPromptBtn.addEventListener('click', () => {
  els.customPrompt.value = DEFAULT_SYSTEM_PROMPT;
});

els.clearPromptBtn.addEventListener('click', () => {
  els.customPrompt.value = '';
});

els.fetchModelsBtn.addEventListener('click', async () => {
  els.fetchModelsBtn.disabled = true;
  showBox(els.testResult, '모델 목록을 불러오는 중...');
  try {
    const res = await chrome.runtime.sendMessage({ type: 'GCA_FETCH_MODELS', payload: readFormConfig() });
    if (res?.ok && Array.isArray(res.models) && res.models.length) {
      els.modelList.replaceChildren();
      for (const m of res.models) {
        const opt = document.createElement('option');
        opt.value = m;
        els.modelList.appendChild(opt);
      }
      showBox(els.testResult, `${res.models.length}개 모델을 불러왔습니다. 모델 입력칸 드롭다운에서 선택할 수 있습니다.`, 'ok');
    } else {
      showBox(els.testResult, res?.error || '모델 목록을 불러오지 못했습니다.', 'err');
    }
  } catch (err) {
    showBox(els.testResult, String(err?.message || err), 'err');
  } finally {
    els.fetchModelsBtn.disabled = false;
  }
});

els.testBtn.addEventListener('click', async () => {
  els.testBtn.disabled = true;
  showBox(els.testResult, '연결 테스트 중...');
  try {
    const res = await chrome.runtime.sendMessage({ type: 'GCA_TEST', payload: readFormConfig() });
    if (res?.ok) {
      showBox(els.testResult, `정상 응답 (${(res.latencyMs / 1000).toFixed(1)}s · ${res.model} · ${res.proto}): ${res.reply}`, 'ok');
    } else {
      showBox(els.testResult, res?.error || '연결 실패', 'err');
    }
  } catch (err) {
    showBox(els.testResult, String(err?.message || err), 'err');
  } finally {
    els.testBtn.disabled = false;
  }
});

els.clearCacheBtn.addEventListener('click', async () => {
  await chrome.runtime.sendMessage({ type: 'GCA_CLEAR_CACHE' }).catch(() => {});
  showBox(els.saveToast, '메모리 캐시를 비웠습니다.', 'ok');
});

els.saveBtn.addEventListener('click', async () => {
  const cfg = readFormConfig();
  await chrome.storage.local.set({ [STORAGE_KEY]: cfg });
  await chrome.runtime.sendMessage({ type: 'GCA_CLEAR_CACHE' }).catch(() => {});
  fillForm(cfg);
  showBox(els.saveToast, '설정을 저장했습니다.', 'ok');
  setTimeout(() => {
    els.saveToast.hidden = true;
  }, 2200);
});

void init();
