# 학교 담당자 로그인 설정

Firebase 프로젝트는 `school-schedule-d16bc`입니다. Authentication의 로그인 제공업체에서 Google을 사용 설정하고 지원 이메일을 선택합니다. 승인된 도메인에 실제 서비스 도메인이 있는지 확인합니다.

Firestore의 `schoolStaff` 컬렉션에 담당자의 Google 이메일을 문서 ID로 등록합니다. 문자열 필드 `school`에는 기존 시간표에 쓰인 학교 문서 ID를 그대로 넣습니다. 다른 학교 담당자도 같은 방법으로 등록합니다. 권한을 회수할 때는 담당자 문서를 삭제합니다. 등록과 변경은 Firebase 콘솔에서만 진행합니다.

시간표는 `schools/{학교}/data/schedule`에 저장됩니다. 새 로그인 화면과 이 저장소의 `firestore.rules`를 함께 반영해야 합니다. 기존 로그인 화면은 새 규칙으로 접속할 수 없습니다.

규칙 시험에는 가상 계정과 로컬 Firestore 에뮬레이터를 사용합니다. 의존성 설치 후 Firebase CLI에서 다음 명령을 실행합니다.

```sh
firebase emulators:exec --only firestore --project demo-schedule "node --test tests/firestore.test.mjs"
```

## 학교별 공동 접속

가동초와 인계를 마친 학교는 담당자 Google 계정에 기존 학교 문서를 연결합니다. 인계 요청은 학교 대표 연락처 등 독립된 경로에서 담당자를 확인한 후 처리합니다. 신규 담당자는 Google 로그인 후 본인 계정의 별도 시간표를 만들 수 있습니다.

담당자는 시간표에서 **공동 접속 설정**을 열어 학교명과 10자 이상의 비밀번호를 저장합니다. 참여자는 **공동 시간표 열기**에서 같은 학교명과 비밀번호를 입력합니다. Firebase의 익명 인증은 브라우저 접속을 식별하는 데 사용하며, 서버가 비밀번호를 확인해 발급한 해당 학교의 세션이 있어야 자료를 열 수 있습니다. 세션은 12시간 유효합니다. 비밀번호를 다시 설정하면 기존 세션의 읽기·쓰기 권한이 만료됩니다.

서버 함수와 규칙은 Firebase CLI로 배포합니다. 공동 접속 및 동시 수정 시험은 functions 폴더에서도 의존성을 설치한 후 실행합니다.

```sh
firebase emulators:exec --only firestore --project demo-schedule "node --test tests/firestore.test.mjs tests/rooms.test.mjs"
```
