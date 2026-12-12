'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { TOPIC_MAP } from '@/lib/topics';
import type { Question } from '@/lib/types';

type Filter = 'open' | 'all' | 'pinned' | 'answered';

function formatWhen(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleString('ko-KR', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function HostConsole() {
  const [host, setHost] = useState<boolean | null>(null);
  const [pin, setPin] = useState('');
  const [pinError, setPinError] = useState('');
  const [items, setItems] = useState<Question[]>([]);
  const [filter, setFilter] = useState<Filter>('open');
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [toast, setToast] = useState('');

  const load = useCallback(async () => {
    const res = await fetch('/api/questions?limit=300', { cache: 'no-store' });
    if (!res.ok) return;
    const data = (await res.json()) as { items: Question[] };
    setItems(data.items);
  }, []);

  useEffect(() => {
    (async () => {
      const res = await fetch('/api/host/login', { cache: 'no-store' });
      const data = (await res.json()) as { host: boolean };
      setHost(data.host);
      if (data.host) await load();
    })();
  }, [load]);

  useEffect(() => {
    if (host !== true) return;
    const timer = window.setInterval(load, 5000);
    return () => window.clearInterval(timer);
  }, [host, load]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(''), 2200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const login = async () => {
    setPinError('');
    const res = await fetch('/api/host/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pin }),
    });
    if (!res.ok) {
      const data = (await res.json()) as { error?: string };
      setPinError(data.error ?? 'PIN이 맞지 않습니다.');
      return;
    }
    setHost(true);
    await load();
  };

  const logout = async () => {
    await fetch('/api/host/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'logout' }),
    });
    setHost(false);
    setPin('');
  };

  const clearBoard = async () => {
    const ok = window.confirm(
      '보드의 모든 질문과 답변을 삭제합니다. 되돌릴 수 없습니다. 강연 시작 전 정리할 때만 사용하세요. 계속할까요?'
    );
    if (!ok) return;
    const res = await fetch('/api/questions', { method: 'DELETE' });
    if (res.ok) {
      setItems([]);
      setToast('보드를 비웠습니다.');
    } else {
      setToast('비우기에 실패했습니다.');
    }
  };

  const save = async (q: Question) => {
    const text = (drafts[q.id] ?? q.instructor?.text ?? '').trim();
    if (!text) {
      setToast('답변 내용을 입력해 주세요.');
      return;
    }
    setBusy(q.id);
    try {
      const res = await fetch(`/api/questions/${q.id}/answer`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
      });
      const data = (await res.json()) as { question?: Question; error?: string };
      if (!res.ok || !data.question) {
        setToast(data.error ?? '저장에 실패했습니다.');
        return;
      }
      setItems((prev) => prev.map((it) => (it.id === q.id ? data.question! : it)));
      setToast('강사 답변을 저장했습니다. 카톡 「내 질문 확인」에도 반영됩니다.');
    } finally {
      setBusy(null);
    }
  };

  const patch = async (q: Question, body: { pinned?: boolean; answered?: boolean }) => {
    const res = await fetch(`/api/questions/${q.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = (await res.json()) as { question?: Question };
    if (res.ok && data.question) {
      setItems((prev) => prev.map((it) => (it.id === q.id ? data.question! : it)));
      setToast(body.pinned !== undefined ? (body.pinned ? '보드 상단에 고정했습니다.' : '고정을 해제했습니다.') : '표시를 바꿨습니다.');
    }
  };

  const counts = useMemo(() => {
    return {
      all: items.length,
      open: items.filter((q) => !q.answered).length,
      answered: items.filter((q) => q.answered).length,
      pinned: items.filter((q) => q.pinned).length,
    };
  }, [items]);

  const visible = useMemo(() => {
    const list =
      filter === 'open'
        ? items.filter((q) => !q.answered)
        : filter === 'answered'
          ? items.filter((q) => q.answered)
          : filter === 'pinned'
            ? items.filter((q) => q.pinned)
            : items;
    return [...list].reverse();
  }, [items, filter]);

  if (host === null) {
    return (
      <div className="host-wrap">
        <p style={{ color: '#5d6e7c', fontSize: 14 }}>불러오는 중…</p>
      </div>
    );
  }

  if (!host) {
    return (
      <div className="host-wrap">
        <div className="pin-gate">
          <h2>강사 답변 콘솔</h2>
          <p>
            강연 중 청중 질문에 추가 답변을 달고, 보드에 고정합니다.
            <br />
            4자리 PIN을 입력해 주세요.
          </p>
          <label className="sr-only" htmlFor="pin">
            PIN
          </label>
          <input
            id="pin"
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 8))}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void login();
            }}
            inputMode="numeric"
            autoComplete="one-time-code"
            placeholder="••••"
            type="password"
          />
          {pinError ? <p className="pin-error">{pinError}</p> : null}
          <button type="button" onClick={() => void login()}>
            콘솔 열기
          </button>
          <p style={{ marginTop: 14, marginBottom: 0, fontSize: 12 }}>
            PIN은 운영 환경변수 <code>HOST_PIN</code> 으로 바꿀 수 있습니다.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="host-wrap">
      <div className="host-head">
        <div>
          <h1>강사 답변 콘솔</h1>
          <p>질문에 추가 답변을 달면 카카오톡 「내 질문 확인」과 웹 보드에 바로 반영됩니다.</p>
        </div>
        <div className="spacer" />
        <div className="host-stat">
          <div>
            <b>{counts.open}</b>미답변
          </div>
          <div>
            <b>{counts.answered}</b>답변완료
          </div>
          <div>
            <b>{counts.pinned}</b>고정
          </div>
        </div>
        <a className="btn" href="/" target="_blank" rel="noreferrer">
          보드 보기 ↗
        </a>
        <button type="button" className="btn" onClick={() => void clearBoard()}>
          보드 비우기
        </button>
        <button type="button" className="btn" onClick={() => void logout()}>
          나가기
        </button>
      </div>

      <div className="host-filters" role="group" aria-label="질문 필터">
        {(
          [
            ['open', `미답변 ${counts.open}`],
            ['all', `전체 ${counts.all}`],
            ['answered', `답변완료 ${counts.answered}`],
            ['pinned', `고정 ${counts.pinned}`],
          ] as [Filter, string][]
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            className="chip"
            aria-pressed={filter === key}
            onClick={() => setFilter(key)}
          >
            {label}
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <div className="q-card" style={{ textAlign: 'center', padding: '38px 18px', color: '#5d6e7c' }}>
          <p style={{ margin: 0, fontSize: 14 }}>
            {filter === 'open' ? '미답변 질문이 없습니다. 모두 답변했습니다.' : '해당하는 질문이 없습니다.'}
          </p>
        </div>
      ) : null}

      {visible.map((q) => {
        const topic = TOPIC_MAP[q.topicId];
        return (
          <div key={q.id} className={`q-card ${q.pinned ? 'pinned' : ''}`}>
            <div className="q-top">
              <span className="who">{q.nickname}</span>
              <span className={`badge tone-${topic.tone}`}>{topic.short}</span>
              <span className="badge live">{q.kind === 'audience' ? '카톡' : '웹'}</span>
              <span>{formatWhen(q.createdAt)}</span>
              <span>· {q.id}</span>
              {q.answered ? <span className="badge live">답변완료</span> : null}
              {q.pinned ? <span className="badge pin">고정</span> : null}
            </div>
            <p className="q-text">{q.text}</p>

            <div className="ai-box">
              <span className="ai-label">
                AI 1차 답변 · {q.ai.source === 'llm' ? '생성형' : q.ai.source === 'kb' ? '지식베이스' : '확인 필요'} ·{' '}
                {(q.ai.latencyMs / 1000).toFixed(1)}초
              </span>
              {q.ai.text}
            </div>

            {q.instructor ? (
              <div className="instructor-saved">
                <span className="lbl">등록된 강사 답변 · {formatWhen(q.instructor.at)}</span>
                {q.instructor.text}
              </div>
            ) : null}

            <div className="reply-row">
              <label className="sr-only" htmlFor={`reply-${q.id}`}>
                강사 추가 답변
              </label>
              <textarea
                id={`reply-${q.id}`}
                value={drafts[q.id] ?? q.instructor?.text ?? ''}
                onChange={(e) => setDrafts((prev) => ({ ...prev, [q.id]: e.target.value }))}
                placeholder="강사 추가 답변을 입력하세요. (카톡 「내 질문 확인」에 그대로 표시됩니다)"
              />
              <div className="reply-actions">
                <button
                  type="button"
                  className="btn primary"
                  disabled={busy === q.id}
                  onClick={() => void save(q)}
                >
                  {busy === q.id ? '저장 중…' : q.instructor ? '답변 수정 저장' : '답변 등록'}
                </button>
                <button
                  type="button"
                  className="btn warn"
                  onClick={() => void patch(q, { pinned: !q.pinned })}
                >
                  {q.pinned ? '고정 해제' : '보드에 고정'}
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={() => void patch(q, { answered: !q.answered })}
                >
                  {q.answered ? '답변완료 해제' : '답변완료 표시'}
                </button>
              </div>
            </div>
          </div>
        );
      })}

      {toast ? <div className="toast">{toast}</div> : null}
    </div>
  );
}
