# Uber Translate — 개인정보 처리방침 / Privacy Policy

_최종 수정: 2026-09-20 · Last updated: 2026-09-20_

---

## 한국어

Uber Translate("본 확장")는 사용자가 직접 선택한 번역 서비스로 텍스트를 번역해 주는 Chrome 확장 프로그램입니다. 개발자는 **자체 서버를 운영하지 않으며**, 본 확장을 통해 사용자의 설정이나 번역 내용을 수집하지 않습니다. 확장은 아래에 설명한 정보를 브라우저에 저장하고, 사용자가 실행한 번역 요청을 선택한 서비스로 전송합니다.

### 1. 로컬에만 저장되는 정보

다음 정보는 사용자의 브라우저 안(`chrome.storage.local`)에 저장됩니다. 개발자의 서버로 업로드하거나 브라우저 계정 동기화 저장소(`chrome.storage.sync`)에 저장하지 않습니다. 번역 서비스 요청에 사용되는 정보는 아래 2절에 설명합니다.

- **번역 서비스 설정** — 사용자가 입력한 API 키, 엔드포인트 URL, 모델명, 프롬프트 등
- **번역 이력** — 선택 텍스트 번역과 팝업 번역의 원문·번역문, 번역 시각, 언어, 사용한 서비스 등 최대 20건. 전체 페이지 번역과 입력창 번역은 이력에 추가하지 않습니다. 확장 팝업의 **이력 → 모두 지우기**에서 삭제할 수 있습니다.
- **환경 설정** — 활성 번역 서비스, 출발/대상 언어, 작성 대상 언어, 드래그 번역 버튼을 숨긴 사이트의 호스트 목록

API 키를 포함한 위 정보는 확장을 삭제하면 함께 제거됩니다.

사이트별 숨김 목록에는 사용자가 지정한 호스트 이름만 저장하며 방문 기록을 수집하지 않습니다. 목록은 설정 화면에서 편집·삭제할 수 있습니다.

### 2. 번역을 위한 데이터 전송

번역을 실행하면, 번역할 텍스트가 **사용자가 선택한 번역 서비스로만** 전송됩니다. 본 확장은 여러 서비스 중 하나를 사용자가 고르는 구조이며, 선택하지 않은 서비스로는 어떤 데이터도 전송되지 않습니다.

외부 서비스 요청에는 필요한 인증 정보(API 키 등), 출발·대상 언어가 포함될 수 있습니다. LLM을 선택한 경우 모델명과 번역 프롬프트도 설정한 엔드포인트로 전송됩니다. 설정의 연결 테스트는 서비스에 따라 언어 목록·사용량·모델 목록을 조회하며, 번역 테스트 또는 연결 테스트 대체 번역은 샘플 텍스트를 전송합니다. 인증이 필요한 요청에는 해당 서비스의 API 키가 사용됩니다. 모델 선택에 참고하는 Models.dev 메타데이터는 확장에 포함되어 로컬에서 읽습니다.

입력창 번역은 사용자가 버튼이나 메뉴로 실행한 경우에만 입력창 전체 텍스트를 번역합니다. 입력하거나 포커스하는 것만으로는 전송하지 않습니다. 미리보기와 되돌리기용 원문은 일시적으로 메모리에 보관하며 번역 이력에는 추가하지 않습니다.

| 선택한 서비스 | 텍스트 전송 대상 |
|---|---|
| Chrome 내장 번역기 | 기기 내(온디바이스) 처리 — 외부 전송 없음 |
| DeepL | `api.deepl.com` / `api-free.deepl.com` |
| LibreTranslate | 사용자가 입력한 인스턴스 URL |
| OpenAI | `api.openai.com` |
| Anthropic | `api.anthropic.com` |
| Gemini | `generativelanguage.googleapis.com` |
| Ollama·OpenAI 호환 | 사용자 지정 엔드포인트 (Ollama 기본값 `http://localhost:11434`) |
| Google 번역 | `translation.googleapis.com` |

전송된 정보에 대한 각 서비스의 처리 방침은 해당 서비스의 개인정보 처리방침을 따릅니다. 개발자는 해당 정보를 별도 서버에 보관하지 않습니다. 브라우저 내 번역 이력 저장은 위 1절과 같습니다.

### 3. 권한 사용 이유

- **storage** — 위 설정·이력을 로컬에 저장
- **contextMenus** — 우클릭 메뉴로 번역 실행
- **콘텐츠 스크립트(모든 사이트)** — 선택 텍스트·전체 페이지·사용자가 요청한 입력창의 글을 번역하고 결과를 표시·적용
- **호스트 권한(선택적 포함)** — 번역 서비스에 요청을 보내는 데 사용합니다. Google·DeepL 엔드포인트는 사전에 선언합니다. AI 프로바이더와 LibreTranslate의 호스트 권한은 활성 대상 저장, 모델 목록 조회 또는 테스트 시 요청합니다.

### 4. 수집하지 않는 것

- 분석/추적(analytics) 도구를 사용하지 않습니다.
- 광고를 게재하지 않습니다.
- 원격 코드를 내려받아 실행하지 않습니다.
- 개인정보를 제3자에게 판매·양도하지 않습니다.

---

## English

Uber Translate ("the Extension") is a Chrome extension that translates text using a translation service **chosen by the user**. The developer operates **no servers of their own** and does not collect your settings or translation content through the Extension. The Extension stores the information described below in your browser and sends translation requests you initiate to your selected service.

### 1. Information stored locally only

The following is stored within your browser (`chrome.storage.local`). It is not uploaded to a developer-operated server or stored in browser account sync storage (`chrome.storage.sync`). Information used in translation service requests is described in section 2.

- **Service settings** — API keys, endpoint URLs, model names, and prompts entered by the user
- **Translation history** — up to 20 entries from selection and popup translations, including source and translated text, time, languages, and service. Full-page and writing translations are not added to history. Delete entries using **History → Clear all** in the extension popup.
- **Preferences** — active service, source/target languages, writing target language, and hostnames where the selection button is hidden

Uninstalling the Extension removes all of the above, including API keys.

The site exclusion list stores only hostnames you specify; the Extension does not collect browsing history. You can edit or remove these entries in settings.

### 2. Data sent for translation

When you translate, the text is sent **only to the translation service you selected**. No data is sent to any service you did not choose.

External service requests may include required authentication information (such as API keys) and source/target languages. When using an LLM, the model name and translation prompt are also sent to your configured endpoint. Connection tests in settings may query supported languages, usage, or available models. Translation tests, and fallback translations for connection tests, send sample text. Requests requiring authentication use that service's API key. The extension reads bundled Models.dev metadata locally when displaying model choices.

Writing translation sends the entire editor text only when you explicitly use its button or menu. Typing or focusing an editor does not send text. Previews and originals used for undo are held temporarily in memory and are not added to translation history.

| Selected service | Text is sent to |
|---|---|
| Chrome built-in translator | On-device — no external transmission |
| DeepL | `api.deepl.com` / `api-free.deepl.com` |
| LibreTranslate | The instance URL you entered |
| OpenAI | `api.openai.com` |
| Anthropic | `api.anthropic.com` |
| Gemini | `generativelanguage.googleapis.com` |
| Ollama and OpenAI-compatible services | The configured endpoint (Ollama defaults to `http://localhost:11434`) |
| Google Translate | `translation.googleapis.com` |

Information sent to a service is governed by that service's own privacy policy. The developer does not retain it on a separate server. Local translation history is described in section 1.

### 3. Permissions

- **storage** — persist the settings/history above locally
- **contextMenus** — trigger translation from the right-click menu
- **content script (all sites)** — translate selections, pages, or editor text requested by the user, and display or apply results
- **host permissions (including optional permissions)** — allow requests to translation services. Google and DeepL endpoints are declared in advance. The extension requests permission for AI provider and LibreTranslate endpoints when saving the active target, loading models, or testing settings.

### 4. What we do not do

No analytics or tracking; no ads; no remote code execution; no sale or transfer of personal data to third parties.
