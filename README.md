# Uber Translate

번역 서비스를 **직접 골라 쓰는** Chrome 확장 프로그램 (Manifest V3).

## 지원 번역 서비스

- **Chrome 내장 번역기** — API 키 불필요, 온디바이스 (Chrome 138+ 데스크톱)
- **Google 번역** — Cloud Translation v2 (API 키)
- **DeepL** — 무료(`:fx`)/Pro 자동 판별
- **LibreTranslate** — 오픈소스 self-host/공개 인스턴스 (인스턴스 URL + 선택 API 키)
- **LLM (OpenAI 호환)** — `baseUrl`/`apiKey`/`model`만 넣으면 OpenAI, OpenRouter,
  Groq, DeepSeek, LM Studio, Ollama(`/v1`), vLLM 등 어떤 호환 엔드포인트든 사용.
  설정에서 system 프롬프트를 직접 지정할 수 있고(비우면 기본값), `{{target}}`·`{{source}}`가
  번역 시 대상/출발 언어 코드로 치환됩니다.
  - **Ollama 로컬 사용 시 주의**: Ollama는 기본적으로 `127.0.0.1`/`0.0.0.0` 외의 origin을
    차단하므로, 확장에서 호출하면 **403**이 납니다. `OLLAMA_ORIGINS=chrome-extension://*`로
    Ollama를 실행(또는 systemd `Environment=`에 추가 후 재시작)하면 해결됩니다.

## 번역 방식

- **선택 텍스트 번역** — 기본은 우클릭 메뉴로 실행. 설정에서 선택 시 또는 Alt/Option을 누르고 선택할 때 버튼 표시 가능
- **전체 페이지 번역** — 팝업 또는 우클릭 메뉴의 "이 페이지 번역" → 인라인 치환, "원문 복원"으로 되돌리기
- **팝업 미니 번역기** — 텍스트 직접 입력 번역
- **사이트별 드래그 버튼 숨김** — 확장 팝업의 체크박스로 현재 사이트에서 숨기기/다시 표시. 설정에서 호스트 목록을 편집할 수 있으며 우클릭 번역은 계속 사용 가능
- **입력창 번역** — 기본은 입력창의 우클릭 메뉴로 실행. 설정에서 자동 버튼을 켜면 포커스 시 화면 오른쪽 아래에 "입력창 번역" 표시. 입력창 전체를 번역해 미리보기 → "입력창에 적용" → "되돌리기" 제공
  - 설정의 **작성 대상 언어**(기본 영어)는 읽기 번역 언어와 별도이며 미리보기에서도 변경 가능
  - 미리보기를 닫기 전까지 되돌리기 가능. 번역 대기 중이나 적용 후 사용자가 내용을 수정한 경우 덮어쓰지 않음
  - 서식 있는 글은 적용 시 일반 텍스트로 바뀌며 되돌리면 원래 서식도 복원. 비밀번호·읽기 전용 입력창은 제외
  - 자체 편집 모델을 쓰는 고급 편집기에서는 자동 적용이 호환되지 않을 수 있음. 이 경우 미리보기의 번역문을 복사해 사용

## 표시 및 실행 설정

설정을 **표시 및 실행 / 사이트별 예외 / 번역 서비스 및 언어**로 구분했습니다.

- 선택 버튼과 입력창 버튼은 기본적으로 **수동 실행**입니다. 기존 설치에서도 새 표시 설정을 저장한 적이 없으면 수동으로 전환됩니다. 기존 API 키·언어·사이트 예외는 유지됩니다.
- 선택 버튼: 수동 / 선택하면 표시 / Alt(Option)을 누르고 선택하면 표시, 최소 선택 글자 수(1~1,000자).
- 입력창 버튼: 수동 / 포커스하면 표시. 일반 입력창·검색창·여러 줄 입력창·댓글 편집 영역 및 빈 입력창의 표시 여부를 각각 설정합니다. 검색창과 빈 입력창의 자동 표시는 기본으로 꺼져 있습니다.
- 사이트 예외: 선택 버튼과 입력창 버튼의 숨김 호스트 목록을 각각 관리합니다. 하위 도메인은 별도 입력합니다.
- **모두 수동으로**를 누른 뒤 **설정 저장**하면 자동 버튼을 한 번에 숨길 수 있습니다. 저장한 설정은 열린 페이지에도 반영됩니다.
- 자동 버튼을 숨겨도 우클릭 번역·팝업 번역·수동 전체 페이지 번역은 사용할 수 있습니다. 이미 직접 연 입력창 미리보기는 유지되어 적용한 내용을 되돌릴 수 있습니다.

## 개발 / 실행

```bash
npm install
npm run dev      # 개발 (HMR) — dist/ 생성
# 또는
npm run build    # 프로덕션 빌드
```

1. Chrome에서 `chrome://extensions` 열기 → **개발자 모드** 켜기
2. **압축해제된 확장 프로그램 로드** → `dist/` 폴더 선택
3. 확장 아이콘 → **설정**에서 번역 서비스와 API 키 구성

## 웹스토어 배포

`npm run package:store`를 실행하면 타입 검사와 프로덕션 빌드 후
`releases/uber-translate-<버전>.zip` 및 SHA-256 검증 파일을 생성합니다. 시스템의 `zip` 명령이 필요합니다.
ZIP 최상위에 `manifest.json`이 포함되며 소스·개인 설정은 패키징하지 않습니다.

새 버전은 `package.json`과 `package-lock.json`의 버전을 함께 올린 뒤 생성하세요.
웹스토어 개발자 대시보드에서 기존 항목의 새 패키지로 업로드하고 심사에 제출합니다.
변경 사항은 [CHANGELOG.md](CHANGELOG.md), 스토어 설명은 [docs/webstore-description-ko.txt](docs/webstore-description-ko.txt)를 참고하세요.

## Google 번역 설정

Cloud Translation **v2**(API 키)만 사용합니다. 만료되는 토큰도, OAuth 설정도 없습니다.

1. GCP 콘솔에서 대상 프로젝트에 **Cloud Translation API 활성화** + 결제 계정 연결.
2. **API 및 서비스 → 사용자 인증 정보 → API 키 만들기**로 키를 발급
   (키 제한은 **Cloud Translation API**로 걸어두는 것을 권장).
3. 확장 **설정** → 활성 서비스 **Google 번역** → 발급한 API 키 입력 → 저장.

## 번역 서비스 어트리뷰션

일부 provider는 번역물 노출 시 출처 표기를 요구합니다. 해당 provider가 **활성일
때만** 번역 결과·트리거 옆에 조건부로 배지를 표시하며(팝업·선택 툴팁·전체 페이지·
설정 페이지), 다른 provider에서는 표시하지 않습니다. 관련 코드는
`src/lib/attribution.ts` 한 곳에 모여 있습니다.

- **Google (Cloud Translation)** — [어트리뷰션 요건](https://cloud.google.com/translate/attribution)에
  따라 공식 **"powered by Google Translate"** 배지(→ `translate.google.com`)와
  보증 부인 문구를 표시. 배지는 Google 공식 에셋 무수정 사용.
- **DeepL** — [Pro License §8.3.3](https://www.deepl.com/en/pro-license)에 따라
  수정 없이 노출되는 번역물에 **브랜드명(도메인 포함)** 을 표기. 공식 워드마크로
  "powered by DeepL" 배지(→ `deepl.com`)를 Google과 동일한 형식으로 표시.
- **LLM(OpenAI 호환)·LibreTranslate·Chrome 내장** — 소비자 측 어트리뷰션 의무가
  없어 별도 표기하지 않습니다.

## 아키텍처

- 네트워크 provider(Google/DeepL/LLM)는 **background service worker**에서 실행해 CORS 회피
- Chrome 내장 Translator는 window 컨텍스트가 필요하므로 **content script/popup**에서 직접 실행
- 새 번역 서비스 추가는 `src/providers/`에 `TranslationProvider` 구현 파일 하나 추가 → `index.ts` 등록

## 구조

```
src/
  background/   # 메시지 라우터 → 네트워크 provider
  content/      # 선택 번역 · 전체 페이지 번역
  providers/    # google · deepl · llm · builtin (+ 레지스트리)
  popup/        # 미니 번역기 + 페이지 제어
  options/      # provider 선택 · 키 · 언어 설정
  lib/          # settings · languages · messaging · translate-client
```
