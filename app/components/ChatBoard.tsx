'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FAQ, TOPICS, TOPIC_MAP, faqOfTopic } from '@/lib/topics';
import type { FaqEntry, Question, TopicId } from '@/lib/types';

type Tab = 'all' | 'faq' | 'live';

interface ApiResponse {
  items: Question[];
  stats: { backend: string; total: number; answered: number; byTopic: Record<string, number> };
  v?: string;
  unchanged?: boolean;
  serverTime: string;
}

const TONE_CLASS: Record<string, string> = {
  blue: 'tone-blue',
  teal: 'tone-teal',
  amber: 'tone-amber',
  slate: 'tone-slate',
};

function formatTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

function formatDay(iso: string): string {
  const d = new Date(iso);
  const days = ['일', '월', '화', '수', '목', '금', '토'];
  return `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일 ${days[d.getDay()]}요일`;
}

function initial(name: string): string {
  const cleaned = name.replace(/\s/g, '');
  return cleaned.slice(0, 1) || 'Q';
}

function readMine(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem('lq_mine');
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

function writeMine(ids: string[]) {
  try {
    window.localStorage.setItem('lq_mine', JSON.stringify(ids.slice(-50)));
  } catch {
    /* 저장 실패는 무시 */
  }
}

function webKey(): string {
  if (typeof window === 'undefined') return 'server';
  let key = window.localStorage.getItem('lq_web_key');
  if (!key) {
    key = `w${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`;
    window.localStorage.setItem('lq_web_key', key);
  }
  return key;
}

/* ── 말풍선들 ────────────────────────────────────────────────────────── */

function FaqMessage({
  faq,
  expanded,
  onToggle,
}: {
  faq: FaqEntry;
  expanded: boolean;
  onToggle: () => void;
}) {
  const topic = TOPIC_MAP[faq.topic];
  const PREVIEW = 118;
  const preview =
    faq.a.length > PREVIEW ? `${faq.a.slice(0, PREVIEW).trimEnd()}…` : faq.a;
  return (
    <div className="msg">
      <div className="avatar faq" aria-hidden="true">
        Q
      </div>
      <div className="msg-col">
        <div className="msg-who">
          <span className={`badge ${TONE_CLASS[topic.tone]}`}>{topic.short}</span>
          <span className="badge faq">예상 Q&amp;A</span>
        </div>
        <div className="bubble-row">
          <div className="bubble faq-q">{faq.q}</div>
        </div>
        <div className="bubble-row">
          <div className="bubble a">
            {expanded ? (
              <>
                {faq.a}
                <div className="tip-inline">
                  <b>강사 한마디</b> — {faq.tip}
                </div>
              </>
            ) : (
              preview
            )}
          </div>
        </div>
        <div className="bubble-meta">
          <button type="button" className="more-btn" onClick={onToggle} aria-expanded={expanded}>
            {expanded ? '접어 두기' : '답변 전체 보기'}
          </button>
        </div>
      </div>
    </div>
  );
}

function QuestionMessage({
  q,
  mine,
  highlight,
}: {
  q: Question;
  mine: boolean;
  highlight: boolean;
}) {
  const topic = TOPIC_MAP[q.topicId];
  return (
    <div className={`msg ${mine ? 'mine' : ''}`} id={`q-${q.id}`}>
      {mine ? null : (
        <div className="avatar" aria-hidden="true">
          {initial(q.nickname)}
        </div>
      )}
      <div className="msg-col">
        {mine ? null : (
          <div className="msg-who">
            <span className="who-name">{q.nickname}</span>
            <span className={`badge ${TONE_CLASS[topic.tone]}`}>{topic.short}</span>
            <span className="badge live">{q.kind === 'audience' ? '카톡' : '웹'}</span>
            {q.pinned ? <span className="badge pin">고정</span> : null}
            {q.answered ? <span className="badge live">답변완료</span> : null}
          </div>
        )}
        <div className="bubble-row">
          <div
            className="bubble q"
            style={highlight ? { outline: '2px solid #1d4ed8', outlineOffset: '2px' } : undefined}
          >
            {q.text}
          </div>
          <span className="bubble-time">{formatTime(q.createdAt)}</span>
        </div>

        <div className="msg" style={{ margin: 0 }}>
          <div className="avatar ai" aria-hidden="true">
            AI
          </div>
          <div className="msg-col" style={{ maxWidth: '100%' }}>
            <div className="msg-who">
              <span className="who-name">AI 1차 답변</span>
              <span className="ai-src">
                {q.ai.source === 'llm' ? '생성형 응답' : q.ai.source === 'kb' ? '지식베이스 즉답' : '확인 필요'}
                {' · '}
                {(q.ai.latencyMs / 1000).toFixed(1)}초
              </span>
            </div>
            <div className="bubble a">{q.ai.text}</div>
          </div>
        </div>

        {q.instructor ? (
          <div className="msg" style={{ margin: '2px 0 0' }}>
            <div className="avatar tutor" aria-hidden="true">
              송
            </div>
            <div className="msg-col" style={{ maxWidth: '100%' }}>
              <div className="msg-who">
                <span className="who-name">송창기 강사</span>
                <span className="badge tone-teal">강사 추가 답변</span>
              </div>
              <div className="bubble tutor">{q.instructor.text}</div>
              <div className="bubble-meta">{formatTime(q.instructor.at)}</div>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}

/* ── 본체 ────────────────────────────────────────────────────────────── */

export default function ChatBoard() {
  const [items, setItems] = useState<Question[]>([]);
  const [stats, setStats] = useState<ApiResponse['stats'] | null>(null);
  const [tab, setTab] = useState<Tab>('all');
  const [topic, setTopic] = useState<'all' | TopicId>('all');
  const [proj, setProj] = useState(false);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [text, setText] = useState('');
  const [askTopic, setAskTopic] = useState<TopicId>('fiu');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [mine, setMine] = useState<string[]>([]);
  const [highlight, setHighlight] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<string>('');
  const [dday, setDday] = useState<string>('');
  const [origin, setOrigin] = useState('');
  const [dayLabel, setDayLabel] = useState<string>('');

  const bodyRef = useRef<HTMLDivElement | null>(null);
  const pinnedBottom = useRef(true);
  const vRef = useRef('');

  const load = useCallback(async () => {
    try {
      const url = vRef.current ? `/api/questions?since=${encodeURIComponent(vRef.current)}` : '/api/questions';
      const res = await fetch(url, { cache: 'no-store' });
      if (!res.ok) return;
      const data = (await res.json()) as ApiResponse;
      if (data.unchanged) return;
      if (data.v) vRef.current = data.v;
      setItems(data.items);
      setStats(data.stats);
      setUpdatedAt(new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' }));
    } catch {
      /* 폴링 실패는 조용히 넘긴다 */
    }
  }, []);

  useEffect(() => {
    setMine(readMine());
    setOrigin(window.location.origin);
    void load();
    const timer = window.setInterval(load, 4000);
    return () => window.clearInterval(timer);
  }, [load]);

  useEffect(() => {
    const target = new Date('2026-12-21T14:00:00+09:00').getTime();
    const days = Math.ceil((target - Date.now()) / 86400000);
    setDday(days > 0 ? `D-${days}` : days === 0 ? 'D-DAY' : '종료');
    setDayLabel(formatDay(new Date().toISOString()));
  }, []);

  const visibleFaq = useMemo(() => {
    const pool = topic === 'all' ? FAQ : faqOfTopic(topic);
    return pool;
  }, [topic]);

  const visibleItems = useMemo(() => {
    return items.filter((q) => topic === 'all' || q.topicId === topic);
  }, [items, topic]);

  const counts = useMemo(() => {
    const all = items.length;
    const answered = items.filter((q) => q.answered).length;
    return { all, answered, faq: visibleFaq.length, live: visibleItems.length };
  }, [items, visibleFaq, visibleItems]);

  const pinned = useMemo(() => items.filter((q) => q.pinned).slice(-1)[0], [items]);

  const fromTop = () => {
    const el = bodyRef.current;
    if (!el) return;
    el.style.scrollBehavior = 'auto';
    el.scrollTop = el.scrollHeight;
    window.setTimeout(() => {
      if (!pinnedBottom.current) return;
      el.scrollTop = el.scrollHeight;
      el.style.scrollBehavior = '';
    }, 320);
  };

  useEffect(() => {
    if (!pinnedBottom.current) return;
    const id = window.setTimeout(fromTop, 80);
    return () => window.clearTimeout(id);
  }, [items, tab, topic]);

  const onScroll = () => {
    const el = bodyRef.current;
    if (!el) return;
    pinnedBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
  };

  const toggleProjector = () => {
    const next = !proj;
    setProj(next);
    document.body.classList.toggle('proj', next);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === 'p' && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        toggleProjector();
      }
      if (e.key === 'Escape' && proj) {
        setProj(false);
        document.body.classList.remove('proj');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [proj]);

  const send = async () => {
    const value = text.trim();
    if (value.length < 2 || sending) return;
    setSending(true);
    setError('');
    try {
      const res = await fetch('/api/questions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-web-key': webKey() },
        body: JSON.stringify({ text: value, topicId: askTopic }),
      });
      const data = (await res.json()) as { question?: Question; error?: string };
      if (!res.ok || !data.question) {
        setError(data.error ?? '질문을 보내지 못했습니다.');
        return;
      }
      const ids = [...readMine(), data.question.id];
      writeMine(ids);
      setMine(ids);
      setText('');
      pinnedBottom.current = true;
      setHighlight(data.question.id);
      window.setTimeout(() => setHighlight(null), 2400);
      await load();
    } catch {
      setError('네트워크 오류로 보내지 못했습니다. 잠시 뒤 다시 시도해 주세요.');
    } finally {
      setSending(false);
    }
  };

  const boardUrl = origin;

  return (
    <div className="shell">
      <aside className="side">
        <div className="side-card">
          <div className="side-eyebrow">
            <span className={`dot-live ${proj ? '' : 'pulse'}`} aria-hidden="true" />
            LIVE Q&amp;A · 2026
          </div>
          <h2 className="side-title">강연 실시간 Q&amp;A</h2>
          <p className="side-meta">
            송창기 · 국가기록원 기록관리교육센터
            <br />
            FIU 생성형 AI 특강 · 12.21(월) 14:00
          </p>
          <span className="side-dday">강연까지 {dday || 'D-9'}</span>

          <ol className="steps">
            <li>
              <span className="step-no">1</span>
              <span>
                카카오톡 채널 <b>「강연 실시간 Q&amp;A」</b>에서 강연 주제를 고릅니다.
              </span>
            </li>
            <li>
              <span className="step-no">2</span>
              <span>
                궁금한 점을 그대로 보냅니다. <b>AI가 3초 안에 1차 답변</b>을 드립니다.
              </span>
            </li>
            <li>
              <span className="step-no">3</span>
              <span>
                <b>「내 질문 확인」</b>을 누르면 강사 추가 답변까지 카톡에서 바로 확인합니다.
              </span>
            </li>
          </ol>

          <div className="side-stats">
            <div>
              <div className="stat-num">{stats?.total ?? 0}</div>
              <div className="stat-label">질문</div>
            </div>
            <div>
              <div className="stat-num">{stats?.answered ?? 0}</div>
              <div className="stat-label">강사 답변</div>
            </div>
            <div>
              <div className="stat-num">{FAQ.length}</div>
              <div className="stat-label">예상 Q&amp;A</div>
            </div>
          </div>

          {boardUrl ? (
            <div className="qr-wrap">
              <div className="qr-box">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/api/qr?text=${encodeURIComponent(boardUrl)}`} alt="이 보드 주소 QR 코드" width={84} height={84} />
              </div>
              <div className="qr-caption">
                <b>휴대폰으로 이 보드 열기</b>
                카메라로 QR을 찍으면 지금 이 Q&amp;A 화면이 열립니다.
              </div>
            </div>
          ) : null}

          <div className="side-links">
            <a className="ghost-btn" href="/host">
              강사 답변 콘솔 (PIN)
            </a>
            <a className="ghost-btn" href="/setup">
              카카오 채널 연동 안내
            </a>
            <a className="ghost-btn" href="https://kofiu.archives.ai.kr/" target="_blank" rel="noreferrer">
              강의 포털 열기 ↗
            </a>
          </div>
        </div>
        <p className="side-foot">
          질문은 익명 닉네임으로 표시됩니다. 카카오 사용자 식별값은 해시 앞자리만 보관하며 원문은 저장하지
          않습니다.
        </p>
      </aside>

      <main className="chat" aria-label="강연 실시간 질문과 답변">
        <header className="chat-head">
          <a className="head-icon" href="/" aria-label="새로 고침">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M15 18l-6-6 6-6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </a>
          <div className="chat-title">
            <h1>강연 실시간 Q&amp;A</h1>
            <p>
              <span className="live-tag">
                <span className="dot-live pulse" aria-hidden="true" /> LIVE
              </span>
              <span className="head-sub">AI 1차 답변 · 강사 추가 답변</span>
              {updatedAt ? <span className="head-updated">· {updatedAt} 갱신</span> : null}
            </p>
          </div>
          <button
            type="button"
            className="toggle-btn"
            aria-pressed={proj}
            onClick={toggleProjector}
            title="강연장 프로젝터 모드 (Ctrl/Cmd + P)"
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <rect x="2" y="4" width="20" height="13" rx="2" />
              <path d="M8 21h8M12 17v4" strokeLinecap="round" />
            </svg>
            <span>프로젝터</span>
          </button>
          <a className="head-icon" href="/host" aria-label="강사 콘솔">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="12" cy="8" r="4" />
              <path d="M4 21c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5" strokeLinecap="round" />
            </svg>
          </a>
        </header>

        <div className="filters" role="group" aria-label="질문 필터">
          <button
            type="button"
            className="chip"
            aria-pressed={tab === 'all' && topic === 'all'}
            onClick={() => {
              setTab('all');
              setTopic('all');
            }}
          >
            전체 <span className="count">{counts.all + FAQ.length}</span>
          </button>
          <button
            type="button"
            className="chip"
            aria-pressed={tab === 'faq'}
            onClick={() => setTab('faq')}
          >
            예상 Q&amp;A <span className="count">{counts.faq}</span>
          </button>
          <button
            type="button"
            className="chip"
            aria-pressed={tab === 'live'}
            onClick={() => setTab('live')}
          >
            실시간 질문 <span className="count">{counts.live}</span>
          </button>
          <span className="divider-line" aria-hidden="true" />
          {TOPICS.map((t) => (
            <button
              key={t.id}
              type="button"
              className={`chip ${TONE_CLASS[t.tone]}`}
              aria-pressed={topic === t.id}
              onClick={() => setTopic(topic === t.id ? 'all' : t.id)}
            >
              {t.short}
            </button>
          ))}
        </div>

        {pinned ? (
          <div className="notice">
            <b>공지</b>
            <span>{pinned.text}</span>
          </div>
        ) : null}

        <div className="chat-body" ref={bodyRef} onScroll={onScroll} aria-live="polite">
          <div className="day-pill">{dayLabel || '오늘'}</div>
          <div className="sys-line">
            강연 실시간 Q&amp;A에 오신 것을 환영합니다. 카카오톡으로 질문하시면 AI가 1차 답변을 드리고,
            강사가 확인해 추가 답변을 답니다.
          </div>

          {tab !== 'live' && visibleFaq.length > 0 ? (
            <>
              <div className="section-label">
                예상 Q&amp;A · 미리 준비한 {visibleFaq.length}문항
              </div>
              {visibleFaq.map((f) => (
                <FaqMessage
                  key={f.id}
                  faq={f}
                  expanded={Boolean(expanded[f.id])}
                  onToggle={() => setExpanded((prev) => ({ ...prev, [f.id]: !prev[f.id] }))}
                />
              ))}
            </>
          ) : null}

          {tab !== 'faq' ? (
            <>
              <div className="section-label">실시간 질문 · {visibleItems.length}건</div>
              {visibleItems.length === 0 ? (
                <div className="empty">
                  <h3>아직 도착한 질문이 없습니다</h3>
                  <p>
                    카카오톡 채널에서 첫 질문을 남겨 보세요.
                    <br />
                    아래 입력창에서도 바로 보낼 수 있습니다.
                  </p>
                </div>
              ) : (
                visibleItems.map((q) => (
                  <QuestionMessage
                    key={q.id}
                    q={q}
                    mine={mine.includes(q.id)}
                    highlight={highlight === q.id}
                  />
                ))
              )}
            </>
          ) : null}
        </div>

        {error ? <div className="send-error">{error}</div> : null}

        <div className="composer">
          <label className="sr-only" htmlFor="ask-topic">
            질문 주제
          </label>
          <select
            id="ask-topic"
            value={askTopic}
            onChange={(e) => setAskTopic(e.target.value as TopicId)}
            aria-label="질문 주제 선택"
          >
            {TOPICS.map((t) => (
              <option key={t.id} value={t.id}>
                {t.short}
              </option>
            ))}
          </select>
          <label className="sr-only" htmlFor="ask-input">
            질문 입력
          </label>
          <input
            id="ask-input"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void send();
              }
            }}
            placeholder="궁금한 점을 남겨 주세요 (AI가 바로 1차 답변)"
            maxLength={500}
          />
          <button
            type="button"
            className="send-btn"
            onClick={() => void send()}
            disabled={sending || text.trim().length < 2}
            aria-label="질문 보내기"
          >
            {sending ? (
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#1a1a1a" strokeWidth="2.4">
                <circle cx="12" cy="12" r="9" strokeDasharray="28" strokeLinecap="round" />
              </svg>
            ) : (
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="#1a1a1a" strokeWidth="2.2">
                <path d="M12 20V5M12 5l-6 6M12 5l6 6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            )}
          </button>
        </div>
        <div className="toolbar-hint">프로젝터 모드 · Ctrl/Cmd + P 로 전환 · ESC 로 나가기</div>
      </main>
    </div>
  );
}
