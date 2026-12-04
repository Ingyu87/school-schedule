# 학교 담당자 로그인 설정

Firebase 프로젝트는 `school-schedule-d16bc`입니다. Authentication의 로그인 제공업체에서 Google을 사용 설정하고 지원 이메일을 선택합니다. 승인된 도메인에 실제 서비스 도메인이 있는지 확인합니다.

Firestore의 `schoolStaff` 컬렉션에 담당자의 Google 이메일을 문서 ID로 등록합니다. 문자열 필드 `school`에는 기존 시간표에 쓰인 학교 문서 ID를 그대로 넣습니다. 다른 학교 담당자도 같은 방법으로 등록합니다. 권한을 회수할 때는 담당자 문서를 삭제합니다. 등록과 변경은 Firebase 콘솔에서만 진행합니다.

시간표는 `schools/{학교}/data/schedule`에 저장됩니다. 새 로그인 화면과 이 저장소의 `firestore.rules`를 함께 반영해야 합니다. 기존 로그인 화면은 새 규칙으로 접속할 수 없습니다.

규칙 시험에는 가상 계정과 로컬 Firestore 에뮬레이터를 사용합니다. 의존성 설치 후 Firebase CLI에서 다음 명령을 실행합니다.

```sh
firebase emulators:exec --only firestore --project demo-schedule "node --test tests/firestore.test.mjs"
```
