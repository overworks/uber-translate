# Uber Translate

번역 서비스를 **직접 골라 쓰는** Chrome 확장 프로그램 (Manifest V3).

## 지원 번역 서비스

- **Chrome 내장 번역기** — API 키 불필요, 온디바이스 (Chrome 138+ 데스크톱)
- **Google 번역** — Cloud Translation v2 (API 키)
- **DeepL** — 무료(`:fx`)/Pro 자동 판별
- **LibreTranslate** — 오픈소스 self-host/공개 인스턴스 (인스턴스 URL + 선택 API 키)
- **AI 모델** — OpenAI, Anthropic, Gemini, Ollama 네이티브 드라이버와 OpenAI 호환 서버를 지원합니다.

## AI 프로바이더 설정

1. **설정 → 번역 서비스 및 언어 → AI 프로바이더**에서 드라이버를 고르고 연결 정보를 저장합니다.
   OpenAI·Anthropic·Gemini는 각 서비스의 API 키를, Ollama·OpenAI 호환은 Base URL과 필요한 경우 API 키를 입력합니다.
2. **모델 목록 불러오기**에서 모델을 고르거나 모델 ID를 직접 입력하고 **모델 추가**를 누릅니다.
   선택한 모델의 시스템 프롬프트에서 `{{target}}`과 `{{source}}`는 언어 코드로 치환됩니다.
3. **활성 번역 대상**에서 등록한 모델을 고른 뒤 **설정 저장**을 누릅니다.
   **연결 테스트**는 모델 목록을 조회하며, **번역 테스트**는 선택한 모델로 샘플을 번역합니다.

기존 LLM 설정은 OpenAI 호환 프로바이더와 그 하위 모델로 자동 이관됩니다.
Ollama 네이티브 드라이버의 기본 URL은 `http://localhost:11434`입니다. OpenAI 호환 드라이버에는 서비스를
제공하는 버전 경로까지 입력하세요. 예를 들어 LM Studio에는 `http://localhost:1234/v1`을 사용합니다.
Ollama가 확장 프로그램 요청에 403을 반환하면 `OLLAMA_ORIGINS=chrome-extension://*`로 Ollama를 실행하세요.

[Models.dev](https://models.dev/)의 SDK를 버전 고정해 번역 후보 필터에 필요한 메타데이터를 빌드에 포함합니다.
SDK 버전을 갱신하고 다시 빌드하면 포함된 데이터가 갱신됩니다. 모델 목록의 실제 사용 가능 여부는 등록한
프로바이더가 결정합니다.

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
- **AI 모델·LibreTranslate·Chrome 내장** — 소비자 측 어트리뷰션 의무가
  없어 별도 표기하지 않습니다.

## 아키텍처

- 네트워크 provider(Google/DeepL/LibreTranslate/AI 모델)는 **background service worker**에서 실행해 CORS 회피
- Chrome 내장 Translator는 window 컨텍스트가 필요하므로 **content script/popup**에서 직접 실행
- 새 번역 서비스 추가는 `src/providers/`에 `TranslationProvider` 구현 파일 하나 추가 → `index.ts` 등록

## 구조

```
src/
  background/   # 메시지 라우터 → 네트워크 provider
  content/      # 선택 번역 · 전체 페이지 번역
  providers/    # 번역 서비스 · AI 모델 조회 및 번역
  popup/        # 미니 번역기 + 페이지 제어
  options/      # 프로바이더 등록 · 모델 선택 · 언어 설정
  lib/          # settings · languages · messaging · translate-client
```
