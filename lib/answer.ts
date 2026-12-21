import type { AiAnswer, FaqEntry, TopicId } from './types';
import { FAQ, FAQ_BY_ID, TOPIC_MAP, faqOfTopic } from './topics';
import { directFaqId } from './intents';

/**
 * AI 1차 답변.
 *
 * 1) 주제별 지식베이스(예상 Q&A + 키워드)에서 근거를 찾아 즉답한다. — 키·네트워크 없이도 항상 동작
 * 2) OPENAI_API_KEY 또는 ANTHROPIC_API_KEY 가 있으면 3.5초 안에 생성형 답변을 시도하고,
 *    실패·시간 초과면 지식베이스 답변으로 폴백한다. (카카오 5초 타임아웃 안쪽)
 */

const LLM_TIMEOUT_MS = 3500;

function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '')
    .trim();
}

function bigrams(text: string): Set<string> {
  const t = normalize(text);
  const out = new Set<string>();
  if (t.length === 0) return out;
  if (t.length === 1) {
    out.add(t);
    return out;
  }
  for (let i = 0; i < t.length - 1; i += 1) out.add(t.slice(i, i + 2));
  return out;
}

function scoreEntry(query: string, entry: FaqEntry): number {
  const q = normalize(query);
  const qg = bigrams(query);
  const eg = bigrams(`${entry.q} ${entry.tags.join(' ')} ${entry.summary}`);
  let hits = 0;
  for (const g of qg) if (eg.has(g)) hits += 1;
  const overlap = qg.size ? hits / qg.size : 0;

  let tagBoost = 0;
  for (const tag of entry.tags) {
    if (q.includes(normalize(tag))) tagBoost += 0.12;
  }
  // 같은 단어가 질문 문장에 그대로 들어 있으면 가산
  const questionCore = normalize(entry.q);
  let sameSeq = 0;
  for (let len = 4; len <= 10; len += 2) {
    for (let i = 0; i + len <= q.length; i += 1) {
      if (questionCore.includes(q.slice(i, i + len))) {
        sameSeq = Math.max(sameSeq, len / 40);
      }
    }
  }
  return overlap + Math.min(tagBoost, 0.36) + sameSeq;
}

export function retrieve(topicId: TopicId, query: string, limit = 3): { entry: FaqEntry; score: number }[] {
  const pool = [...faqOfTopic(topicId), ...FAQ.filter((f) => f.topic !== topicId)];
  return pool
    .map((entry) => ({ entry, score: scoreEntry(query, entry) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

function kbAnswer(topicId: TopicId, text: string, startedAt: number): AiAnswer {
  // 정의 질문(예: "R1-13은 무엇이죠?")은 점수 검색보다 먼저 해당 FAQ로 정확히 연결
  const directedId = directFaqId(topicId, text);
  const directed = directedId ? FAQ_BY_ID[directedId] : undefined;
  if (directed) {
    return {
      text: directed.a,
      source: 'kb',
      matchedFaqId: directed.id,
      latencyMs: Date.now() - startedAt,
    };
  }

  const ranked = retrieve(topicId, text, 3);
  const best = ranked[0];

  if (best && best.score >= 0.34) {
    return {
      text: best.entry.a,
      source: 'kb',
      matchedFaqId: best.entry.id,
      latencyMs: Date.now() - startedAt,
    };
  }

  const related = ranked.filter((r) => r.score >= 0.14).slice(0, 2);
  const relatedLine = related.length
    ? `\n\n이런 질문도 함께 살펴보세요.\n${related.map((r) => `· ${r.entry.q}`).join('\n')}`
    : '';
  return {
    text: `질문 잘 받았어요! 준비된 답변 중에 딱 맞는 내용이 아직 없어서, 강사가 직접 확인한 뒤 추가 답변을 달아 드리겠습니다.${relatedLine}`,
    source: 'fallback',
    latencyMs: Date.now() - startedAt,
  };
}

function systemPrompt(topicId: TopicId): string {
  const topic = TOPIC_MAP[topicId];
  const kb = faqOfTopic(topicId)
    .map((f) => `Q: ${f.q}\nA: ${f.a}`)
    .join('\n\n');
  return [
    `당신은 송창기(국가기록원 기록관리교육센터, 인공지능 담당) 강사의 강연 「${topic.name}」 실시간 Q&A 도우미입니다.`,
    '한국어로, 공공기관 실무자에게 말하듯 담백하게 3~5문장으로 답합니다.',
    '아래 지식베이스에 있는 사실만 사용하고, 수치·기관명·제품명을 새로 만들지 않습니다.',
    '모르면 모른다고 말하고 "강사가 확인 후 추가 답변을 달겠다"고 안내합니다.',
    '개인정보·실명·계좌번호를 요구하거나 출력하지 않습니다. 특정 업체 홍보나 단정적 법률 판단은 피합니다.',
    '',
    '[지식베이스]',
    kb,
  ].join('\n');
}

async function callOpenAI(topicId: TopicId, text: string, signal: AbortSignal): Promise<string | null> {
  const key = process.env.OPENAI_API_KEY;
  if (!key) return null;
  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    signal,
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: process.env.LLM_MODEL || 'gpt-4o-mini',
      temperature: 0.3,
      max_tokens: 420,
      messages: [
        { role: 'system', content: systemPrompt(topicId) },
        { role: 'user', content: text },
      ],
    }),
  });
  if (!res.ok) return null;
  const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
  const out = data.choices?.[0]?.message?.content?.trim();
  return out && out.length > 10 ? out : null;
}

async function callAnthropic(topicId: TopicId, text: string, signal: AbortSignal): Promise<string | null> {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return null;
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    signal,
    headers: {
      'x-api-key': key,
      'anthropic-version': '2023-06-01',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: process.env.LLM_MODEL || 'claude-sonnet-4-5',
      max_tokens: 500,
      system: systemPrompt(topicId),
      messages: [{ role: 'user', content: text }],
    }),
  });
  if (!res.ok) return null;
  const data = (await res.json()) as { content?: { type: string; text?: string }[] };
  const out = data.content?.find((c) => c.type === 'text')?.text?.trim();
  return out && out.length > 10 ? out : null;
}

export function llmEnabled(): boolean {
  return Boolean(process.env.OPENAI_API_KEY || process.env.ANTHROPIC_API_KEY);
}

export async function answerQuestion(topicId: TopicId, text: string): Promise<AiAnswer> {
  const startedAt = Date.now();

  if (llmEnabled()) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), LLM_TIMEOUT_MS);
    try {
      const out =
        (await callAnthropic(topicId, text, controller.signal)) ??
        (await callOpenAI(topicId, text, controller.signal));
      if (out) {
        return { text: out, source: 'llm', latencyMs: Date.now() - startedAt };
      }
    } catch {
      // 시간 초과·네트워크 실패 → 지식베이스 즉답으로 폴백
    } finally {
      clearTimeout(timer);
    }
  }

  return kbAnswer(topicId, text, startedAt);
}

/** 카톡에서 예상 Q&A 항목을 눌렀을 때 — 답변 + 강사 팁 */
export function faqReply(faqId: string): { faq: FaqEntry; text: string } | null {
  const faq = FAQ_BY_ID[faqId];
  if (!faq) return null;
  return {
    faq,
    text: `${faq.a}\n\n[강사 한마디] ${faq.tip}`,
  };
}

export { FAQ };
