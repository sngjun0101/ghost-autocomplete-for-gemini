# Gemini Ghost Autocomplete

Inline ghost-text next-message autocomplete for `gemini.google.com` and Chrome or Edge PWA desktop windows, powered by your own Google AI Studio free-tier API key or a local OpenAI-compatible LLM server.

Gemini 웹 공홈과 Chrome 또는 Edge PWA 단독 데스크톱 창에서 빈 입력창 고스트 텍스트와 `Tab` 수락을 제공하는 Manifest V3 확장 프로그램입니다.

## Disclaimer

- Independent open-source project under the MIT License
- Not affiliated with, endorsed by, or sponsored by Google LLC or OpenAI
- Your API key is stored locally in `chrome.storage.local` and is sent only to the endpoint you configure

## Features

- Context-aware single next-message prediction using the full visible conversation up to 12 turns
- Inline ghost text inside the empty Gemini composer with automatic height expansion for multi-line suggestions
- `Tab` to accept the entire suggestion, `Ctrl + →` to accept word-by-word, `Esc` to dismiss, and `Alt + G` to trigger or regenerate manually
- Three display modes: inline ghost text, clickable card above the composer, or both
- Configurable reasoning effort levels: `minimal`, `low`, `medium`, `high`, `none`, `default`
- Automatic fallback model support on HTTP 429 or 5xx rate limits
- One-line diagnostic bar with latency, finish reason, raw preview, and one-click retry when a suggestion is skipped or fails
- Supports Google AI Studio free tier and local Ollama or LM Studio servers without an API key

## Installation

- Clone or download this repository
- Open `chrome://extensions` in Chrome or `edge://extensions` in Edge
- Enable Developer mode in the top-right corner
- Click Load unpacked and select this project folder
- Click the extension icon, paste your Google AI Studio API key, choose a model such as `gemini-helium` or `gemini-3.5-flash-lite`, and click Test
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
- 확장 아이콘을 눌러 AI Studio API 키와 모델, 추론 강도를 저장한 뒤 테스트 버튼으로 연결을 확인합니다
- Chrome이나 Edge에서 `gemini.google.com`을 앱으로 설치하면 주소창 없는 단독 데스크톱 창에서도 확장이 그대로 작동합니다

## Keyboard Shortcuts

- `Tab`: accept the full ghost text or remaining partial suggestion
- `Ctrl + →`: accept one word at a time
- `Esc`: dismiss the active suggestion or diagnostic bar
- `Alt + G`: trigger prediction manually or force regenerate

## Recommended Free-Tier Setup

- Base URL: `https://generativelanguage.googleapis.com/v1beta/openai`
- Primary model: `gemini-helium`
- Fallback model: `gemini-3.5-flash-lite`
- Reasoning effort: `minimal` or `low`
- Free-tier note: Google AI Studio free tier without a linked billing account has daily and per-minute quotas, and Google may use free-tier traffic to improve its products; avoid sending confidential or private data on the free tier

## License

MIT
