# Ghost Autocomplete for Gemini

Unofficial inline ghost-text next-message autocomplete extension for `gemini.google.com` and Chrome or Edge PWA desktop windows, powered by any Gemini, OpenAI, Anthropic Claude, OpenRouter, DeepSeek, Groq, or local LLM API you configure.

Gemini 웹 공홈과 Chrome 또는 Edge PWA 단독 데스크톱 창에서 빈 입력창 고스트 텍스트와 `Tab` 수락을 제공하는 비공식 Manifest V3 확장 프로그램입니다.

## Disclaimer and Privacy

- Independent third-party open-source project under the MIT License
- Not affiliated with, endorsed by, or sponsored by Google LLC, OpenAI, or Anthropic
- Google and Gemini are trademarks of Google LLC
- Your API key is stored only in `chrome.storage.local` and is sent only over `https://` to the API Base URL you explicitly configure, with HTTP redirects disabled (`redirect: 'error'`) and `http://` restricted strictly to `localhost`
- Requests `https://*/*` plus `localhost` host permissions solely so you can connect any provider or custom relay endpoint

## Features

- Context-aware single next-message prediction using the full visible conversation up to 12 turns
- Clean inline ghost text inside the empty Gemini composer with automatic height expansion and zero clutter on success
- `Tab` to accept the entire suggestion, `Ctrl + →` to accept word-by-word, `Esc` to dismiss, and `Alt + G` to trigger or regenerate manually
- Multi-provider presets and protocol support: Google AI Studio OpenAI-compatible and native Gemini, OpenAI, Anthropic Claude, OpenRouter, DeepSeek, Groq, Ollama, LM Studio, and custom OpenAI-compatible endpoints
- Configurable reasoning effort levels: `minimal`, `low`, `medium`, `high`, `none`, `default`
- Automatic fallback model switching on HTTP 429 or 5xx errors
- One-line diagnostic bar with latency, finish reason, raw preview, and one-click retry only when a suggestion fails or returns `null`

## Installation

- Clone or download this repository
- Open `chrome://extensions` in Chrome or `edge://extensions` in Edge
- Enable Developer mode in the top-right corner
- Click Load unpacked and select this project folder
- Click the extension icon, choose a provider preset or enter your own Base URL and API key, select a model, and click Test
- Refresh `https://gemini.google.com`

## Using as a Standalone Desktop App via PWA

- Open `https://gemini.google.com` in Chrome or Edge
- Click the Install app icon in the address bar, or open the browser menu and select Cast, save, and share -> Install page as app
- Pin the installed Gemini window to your taskbar
- Because a PWA window runs on the browser engine, this extension works identically inside the standalone desktop window and normal browser tabs

## 한국어 설치 및 사용 가이드

- 이 저장소를 내려받거나 클론합니다
- Chrome 주소창에 `chrome://extensions`, Edge 주소창에 `edge://extensions`를 입력합니다
- 우측 상단 개발자 모드를 켜고 압축해제된 확장 프로그램을 로드합니다 버튼으로 이 폴더를 선택합니다
- 확장 아이콘을 눌러 프로바이더 프리셋을 고르거나 원하는 Base URL과 API 키, 모델을 입력한 뒤 테스트 버튼으로 확인합니다
- Chrome이나 Edge에서 `gemini.google.com`을 앱으로 설치하면 주소창 없는 단독 데스크톱 창에서도 확장이 그대로 작동합니다

## Keyboard Shortcuts

- `Tab`: accept the full ghost text or remaining partial suggestion
- `Ctrl + →`: accept one word at a time
- `Esc`: dismiss the active suggestion or diagnostic bar
- `Alt + G`: trigger prediction manually or force regenerate

## Recommended Free-Tier Setup

- Preset: Google AI Studio OpenAI-compatible
- Base URL: `https://generativelanguage.googleapis.com/v1beta/openai`
- Primary model: `gemini-helium`
- Fallback model: `gemini-3.5-flash-lite`
- Reasoning effort: `minimal` or `low`
- Free-tier note: Google AI Studio free tier without a linked billing account has daily and per-minute quotas, and Google may use free-tier traffic to improve its products; avoid sending confidential or private data on the free tier

## License

MIT
