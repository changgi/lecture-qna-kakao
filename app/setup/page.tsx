import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { FAQ, TOPICS } from '@/lib/topics';

export const metadata: Metadata = {
  title: '카카오 채널 연동 안내 — 강연 실시간 Q&A',
  robots: { index: false, follow: false },
};

export const dynamic = 'force-dynamic';

export default async function SetupPage() {
  const h = await headers();
  const host = h.get('host') ?? 'localhost:3000';
  const proto = /^(localhost|127\.)/.test(host) ? 'http' : 'https';
  const origin = (process.env.NEXT_PUBLIC_BASE_URL || `${proto}://${host}`).replace(/\/$/, '');
  return (
    <div className="doc-page">
      <p className="doc-eyebrow">SETUP · 카카오 i 오픈빌더</p>
      <h1>카카오톡 채널과 연결하기</h1>
      <p className="doc-lead">
        이 앱은 카카오 스킬 v2.0 규격으로 응답합니다. 오픈빌더에서 스킬 URL 한 줄만 등록하면, 청중이
        카카오톡 채널에서 질문하고 AI 1차 답변과 강사 추가 답변을 받아 볼 수 있습니다.
      </p>

      <section>
        <h2>1. 스킬 주소</h2>
        <pre>
          <code>{`POST ${origin}/api/kakao/skill
GET  ${origin}/api/kakao/skill   (상태 확인용)`}</code>
        </pre>
        <p>
          응답은 <code>version: &quot;2.0&quot;</code> 의 <code>simpleText</code>·<code>listCard</code>·
          <code>quickReplies</code> 로 구성되고, 5초 제한 안에서 즉답합니다. 생성형 모델을 쓰는 경우에도
          3.5초에서 끊고 지식베이스 답변으로 폴백합니다.
        </p>
      </section>

      <section>
        <h2>2. 오픈빌더 설정 순서</h2>
        <ol>
          <li>
            <b>봇 만들기</b> — 카카오 i 오픈빌더에서 새 봇을 만들고 사용할 채널을 연결합니다.
          </li>
          <li>
            <b>스킬 등록</b> — [스킬] → [스킬 만들기] → 이름 <code>강연QnA</code>, URL에 위 주소를 넣고
            저장합니다. (GET 으로 상태를 확인할 수 있습니다.)
          </li>
          <li>
            <b>블록 만들기</b> — [블록] → 기본 블록 하나를 만들고, 인사말에 스킬을 연결합니다. 발화 예시는
            아래 &quot;3. 발화 설계&quot;를 참고하세요.
          </li>
          <li>
            <b>파라미터(선택)</b> — 블록에 <code>topic</code> 파라미터를 만들고 값
            <code>fiu / ax / archive / etc</code> 중 하나를 넘기면, 그 강의로 바로 연결됩니다.
            (없어도 사용자가 "강의 fiu"처럼 고를 수 있습니다.) <code>subtopic</code> 파라미터로 세부 주제 id
            (예: <code>fiu-mask</code>)를 넘길 수도 있습니다.
          </li>
          <li>
            <b>배포</b> — [배포]에서 봇을 배포하고 채널을 연결하면 카톡에서 대화가 시작됩니다.
          </li>
        </ol>
      </section>

      <section>
        <h2>3. 발화 설계 (스킬이 처리하는 문장)</h2>
        <table>
          <thead>
            <tr>
              <th>사용자가 보내는 말</th>
              <th>스킬 동작</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>안녕 / 안녕하세요 / 시작 / 메뉴 / 사용법 / 도움말 / (빈 값)</td>
              <td>첫 화면 허브 카드 — 「송창기 강연 실시간 Q&amp;A — 이렇게 쓰세요」 + 사용법 3줄 + 강의 목록 4개 + 버튼 9개(강의 4 · 공지 · 자료실 · 링크 모음 · 질문 보드 · 내 질문 확인) — 바로 강의별로 골라 질문할 수 있습니다</td>
            </tr>
            <tr>
              <td>나 배곺 · 배고파 · ㅋㅋ · 화이팅 · 감사합니다 · 네 · 하이 …</td>
              <td>일상 잡담·오타·초단문은 <b>Q&amp;A 보드에 접수하지 않고</b> 재치 있게 1~2줄 받아친 뒤 강의 선택 버튼만 보여 줍니다</td>
            </tr>
            <tr>
              <td>강의 fiu · 강의 archive · 강의 etc · 강의 ax<br />또는 &quot;12/21 FIU 특강&quot; 같은 강의 이름</td>
              <td>강의를 연결하고 그 강의에 맞는 <b>세부 주제 버튼</b> 4개를 보여 줍니다</td>
            </tr>
            <tr>
              <td>세부 fiu-mask · 세부 ar-lacuna … (세부 주제 버튼)</td>
              <td>그 세부 주제의 예상 Q&amp;A 카드를 먼저 보여 줍니다</td>
            </tr>
            <tr>
              <td>
                공지 · 자료 · 자료실 · 강의자료 · 링크 · 링크 모음<br />
                (또는 첫 화면의 📢 공지 · 📎 자료실 · 🔗 링크 모음 버튼)
              </td>
              <td>
                <b>📢 공지</b>(특강 일시·방식·질문 방법) · <b>📎 자료실</b>(강의 포털·오프라인 PPTX·발표 스크립트
                PDF·드라이브 폴더) · <b>🔗 링크 모음</b>(강의 포털·실시간 Q&amp;A 보드·자료 폴더) 카드로 바로
                안내합니다. 질문으로 접수하지 않습니다.
              </td>
            </tr>
            <tr>
              <td>예상 Q&amp;A · 자주 묻는 질문</td>
              <td>선택한 강의의 예상 Q&amp;A 5문항을 listCard로 표시 (다음 5개 버튼)</td>
            </tr>
            <tr>
              <td>예상Q&amp;A fiu-1</td>
              <td>그 문항의 AI 답변 + 강사 한마디를 한 번에 표시</td>
            </tr>
            <tr>
              <td>내 질문 확인</td>
              <td>내가 남긴 질문의 AI 답변 + 강사 추가 답변을 최근 5건까지 표시</td>
            </tr>
            <tr>
              <td>그 밖의 문장 (질문)</td>
              <td>강의를 고른 뒤: 강의 지식베이스/생성형으로 즉답 → DB 저장 → 보드에 익명으로 게시.<br />강의를 아직 고르지 않았으면 질문을 기억해 두고 강의 선택을 먼저 받습니다(누르면 바로 답변). <code>kofiu.archives.ai.kr</code> 링크는 FIU 특강 질문일 때만 붙습니다.</td>
            </tr>
          </tbody>
        </table>
      </section>

      <section>
        <h2>4. 준비된 예상 Q&amp;A {FAQ.length}문항</h2>
        <ul className="doc-list">
          {TOPICS.map((t) => (
            <li key={t.id}>
              <b>{t.name}</b> — {FAQ.filter((f) => f.topic === t.id).length}문항 · {t.meta}
            </li>
          ))}
        </ul>
        <p>
          각 문항은 질문·AI 답변·강사 한마디 세 부분으로 되어 있고, 웹 보드의 「예상 Q&A」 탭과 카톡
          「자주 묻는 질문」 카드가 같은 데이터를 씁니다.
        </p>
      </section>

      <section>
        <h2>5. 운영 환경변수</h2>
        <table>
          <thead>
            <tr>
              <th>이름</th>
              <th>용도</th>
              <th>없을 때</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>
                <code>UPSTASH_REDIS_REST_URL</code> / <code>_TOKEN</code>
              </td>
              <td>질문·답변 영구 저장 (Vercel Storage → Upstash for Redis)</td>
              <td>프로세스 메모리(재시작 시 초기화)</td>
            </tr>
            <tr>
              <td>
                <code>HOST_PIN</code>
              </td>
              <td>강사 콘솔 PIN (기본 1212)</td>
              <td>기본값 사용</td>
            </tr>
            <tr>
              <td>
                <code>HOST_SECRET</code>
              </td>
              <td>PIN 세션 서명 키</td>
              <td>내장 기본값</td>
            </tr>
            <tr>
              <td>
                <code>OPENAI_API_KEY</code> 또는 <code>ANTHROPIC_API_KEY</code>
              </td>
              <td>생성형 1차 답변 (3.5초 타임아웃)</td>
              <td>주제 지식베이스 즉답만 동작</td>
            </tr>
            <tr>
              <td>
                <code>LLM_MODEL</code>
              </td>
              <td>사용할 모델 이름</td>
              <td>gpt-4o-mini / claude-sonnet-4-5</td>
            </tr>
            <tr>
              <td>
                <code>NEXT_PUBLIC_BASE_URL</code>
              </td>
              <td>카톡 버튼의 &quot;웹 보기&quot; 주소</td>
              <td>요청 호스트에서 자동 계산</td>
            </tr>
            <tr>
              <td>
                <code>USER_HASH_SALT</code>
              </td>
              <td>카카오 사용자 id 해시 솔트</td>
              <td>내장 기본값</td>
            </tr>
          </tbody>
        </table>
      </section>

      <section>
        <h2>6. 직접 호출해 보기</h2>
        <pre>
          <code>{`curl -s ${origin}/api/kakao/skill \\
  -H 'Content-Type: application/json' \\
  -d '{"userRequest":{"utterance":"내부망에서 개인정보 엑셀은 어떻게 분석하나요?","user":{"id":"demo-user"}}}'`}</code>
        </pre>
        <p>
          개인정보: 카카오 사용자 식별값은 SHA-256 해시 앞 16자리만 저장하고, 보드에는 익명 닉네임만
          표시합니다. 질문 원문 외의 개인정보는 수집하지 않습니다.
        </p>
      </section>

      <p className="doc-back">
        <a href="/">← 실시간 Q&amp;A 보드로</a> · <a href="/host">강사 콘솔</a>
      </p>
    </div>
  );
}
