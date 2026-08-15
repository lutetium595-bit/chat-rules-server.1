# 채팅 규칙 웹사이트 - 서버 인증 완성형

## 기능

- 공개 채팅 규칙 페이지
- 관리자 로그인
- 서버 측 bcrypt 비밀번호 해시
- HTTP-only + SameSite 쿠키 인증
- JWT 로그인 세션(2시간)
- 관리자 로그아웃
- 사이트 제목/설명 수정
- 규칙 추가/삭제/수정
- 서버 파일에 규칙 저장
- 관리자 비밀번호 변경
- 관리자 비밀번호 초기화용 별도 서버 시크릿 API
- 다크모드
- 모바일 반응형
- GitHub Pages처럼 HTML만 올리는 방식이 아니라 Node.js 서버에서 실행

## 1. Node.js 설치

Node.js 18 이상을 설치합니다.

## 2. 프로젝트 폴더에서 설치

```bash
npm install
```

## 3. 환경변수 설정

`.env.example`을 참고해 배포 서비스의 환경변수를 설정하세요.

로컬 테스트라면 `.env` 파일을 만들고 다음과 같이 설정할 수 있습니다.

```env
PORT=3000
JWT_SECRET=아주_긴_랜덤_문자열
ADMIN_RESET_SECRET=아주_긴_리셋용_랜덤_문자열
COOKIE_SECURE=false
ADMIN_USERNAME=admin
ADMIN_PASSWORD=10자_이상의_강한_초기비밀번호
```

## 4. 실행

```bash
npm start
```

브라우저에서:

`http://localhost:3000`

## 중요: 공개 HTTPS 배포

HTTPS가 적용된 배포 환경에서는:

```env
COOKIE_SECURE=true
```

로 설정하세요.

## 비밀번호

- 관리자 비밀번호는 평문으로 DB에 저장하지 않습니다.
- bcrypt 해시로 저장합니다.
- 브라우저 JavaScript에 관리자 비밀번호를 넣지 않습니다.
- 로그인 성공 시 서버가 HTTP-only 쿠키를 발급합니다.

## 데이터 저장

현재는 `data/data.json`을 서버에서 관리합니다.

작은 개인 사이트에는 간단하고 편리하지만, 여러 관리자/대규모 서비스/서버가 여러 대인 경우에는 PostgreSQL, MySQL 등의 DB로 교체하는 것을 권장합니다.

## 배포

Node.js 서버를 실행할 수 있는 호스팅이 필요합니다.

예:
- Render
- Railway
- Fly.io
- VPS

GitHub Pages는 이 프로젝트의 `server.js`를 실행할 수 없으므로 서버 인증용 호스팅으로 사용할 수 없습니다.

## 주의

`data/data.json`에는 관리자 비밀번호의 bcrypt 해시가 저장됩니다. 실제 배포에서는 이 파일을 Git 저장소에 올리지 말고 `.gitignore`를 유지하세요.

또한 무료/임시 서버의 파일 시스템이 재시작 때 초기화될 수 있는 호스팅에서는 데이터가 사라질 수 있으므로 PostgreSQL 같은 영구 DB를 사용하는 것이 좋습니다.
