import type { InstructorAnswer, Question, TopicId } from './types';

/**
 * 저장소 추상화.
 *
 * - 운영(Upstash Redis REST): Vercel Storage 로 만든 Upstash for Redis 를 그대로 쓴다.
 *   환경변수 `UPSTASH_REDIS_REST_URL/TOKEN` 또는 `KV_REST_API_URL/TOKEN`.
 * - 로컬/미설정: 프로세스 메모리(서버 인스턴스가 살아 있는 동안 유지).
 *
 * 비밀값은 코드에 두지 않는다. 없으면 메모리 모드로 동작하고 /api/health 가 그 사실을 알린다.
 */

const URL_ENV = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || '';
const TOKEN_ENV = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || '';

const K = {
  seq: 'lq:seq',
  hash: 'lq:q',
  index: 'lq:idx',
  version: 'lq:v',
  userList: (u: string) => `lq:u:${u}:qs`,
  userTopic: (u: string) => `lq:u:${u}:topic`,
  userPending: (u: string) => `lq:u:${u}:pending`,
};

export type BackendName = 'upstash' | 'memory';

export function backendName(): BackendName {
  return URL_ENV && TOKEN_ENV ? 'upstash' : 'memory';
}

type RedisReply = { result?: unknown; error?: string };

async function redis(commands: (string | number)[][]): Promise<RedisReply[]> {
  const res = await fetch(`${URL_ENV}/pipeline`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${TOKEN_ENV}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(commands),
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`redis ${res.status}`);
  const data = (await res.json()) as RedisReply[];
  const failed = data.find((d) => d?.error);
  if (failed) throw new Error(`redis: ${failed.error}`);
  return data;
}

/* ── 메모리 백엔드 ───────────────────────────────────────────────────── */

interface MemState {
  seq: number;
  version: number;
  items: Map<string, Question>;
  userLists: Map<string, string[]>;
  userTopics: Map<string, TopicId>;
  userPending: Map<string, string>;
}

const globalForStore = globalThis as unknown as { __lqMemory?: MemState };
const mem: MemState =
  globalForStore.__lqMemory ??
  (globalForStore.__lqMemory = {
    seq: 0,
    version: 0,
    items: new Map(),
    userLists: new Map(),
    userTopics: new Map(),
    userPending: new Map(),
  });

/* ── 공개 API ────────────────────────────────────────────────────────── */

export async function nextId(): Promise<string> {
  if (backendName() === 'memory') {
    mem.seq += 1;
    return `q${String(mem.seq).padStart(4, '0')}`;
  }
  const [r] = await redis([['INCR', K.seq]]);
  return `q${String(Number(r?.result ?? 0)).padStart(4, '0')}`;
}

export async function saveQuestion(q: Question): Promise<void> {
  if (backendName() === 'memory') {
    mem.items.set(q.id, q);
    mem.version += 1;
    const list = mem.userLists.get(q.userKey) ?? [];
    list.push(q.id);
    mem.userLists.set(q.userKey, list);
    return;
  }
  await redis([
    ['HSET', K.hash, q.id, JSON.stringify(q)],
    ['ZADD', K.index, Date.parse(q.createdAt), q.id],
    ['RPUSH', K.userList(q.userKey), q.id],
    ['INCR', K.version],
  ]);
}

/** 보드 폴링 최적화용 버전 — 바뀐 게 없으면 목록을 다시 읽지 않는다 */
export async function getVersion(): Promise<string> {
  if (backendName() === 'memory') return String(mem.version);
  const [r] = await redis([['GET', K.version]]);
  return String(r?.result ?? '0');
}

export async function getQuestion(id: string): Promise<Question | null> {
  if (backendName() === 'memory') return mem.items.get(id) ?? null;
  const [r] = await redis([['HGET', K.hash, id]]);
  const raw = r?.result;
  return typeof raw === 'string' ? (JSON.parse(raw) as Question) : null;
}

export async function listQuestions(opts?: {
  topicId?: TopicId;
  limit?: number;
}): Promise<Question[]> {
  const limit = opts?.limit ?? 500;
  let all: Question[] = [];

  if (backendName() === 'memory') {
    all = [...mem.items.values()].sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
  } else {
    const [z] = await redis([['ZRANGE', K.index, 0, -1]]);
    const ids = Array.isArray(z?.result) ? (z.result as string[]) : [];
    if (ids.length === 0) return [];
    const slice = ids.slice(-limit);
    const [h] = await redis([['HMGET', K.hash, ...slice]]);
    const values = Array.isArray(h?.result) ? (h.result as (string | null)[]) : [];
    all = values
      .filter((v): v is string => typeof v === 'string' && v.length > 0)
      .map((v) => JSON.parse(v) as Question)
      .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
  }

  const filtered = opts?.topicId ? all.filter((q) => q.topicId === opts.topicId) : all;
  return filtered.slice(-limit);
}

export async function updateQuestion(
  id: string,
  patch: Partial<Pick<Question, 'pinned' | 'answered' | 'instructor' | 'topicId'>> & {
    instructor?: InstructorAnswer;
  }
): Promise<Question | null> {
  const current = await getQuestion(id);
  if (!current) return null;
  const next: Question = { ...current, ...patch };
  if (backendName() === 'memory') {
    mem.items.set(id, next);
    mem.version += 1;
    return next;
  }
  await redis([
    ['HSET', K.hash, id, JSON.stringify(next)],
    ['INCR', K.version],
  ]);
  return next;
}

export async function getUserTopic(userKey: string): Promise<TopicId | null> {
  if (backendName() === 'memory') return mem.userTopics.get(userKey) ?? null;
  const [r] = await redis([['GET', K.userTopic(userKey)]]);
  const v = r?.result;
  return typeof v === 'string' && v ? (v as TopicId) : null;
}

export async function setUserTopic(userKey: string, topicId: TopicId): Promise<void> {
  if (backendName() === 'memory') {
    mem.userTopics.set(userKey, topicId);
    return;
  }
  await redis([['SET', K.userTopic(userKey), topicId, 'EX', 60 * 60 * 24 * 7]]);
}

/**
 * 강의를 아직 고르지 않은 사용자가 보낸 진짜 질문을 30분간 기억해 둔다.
 * 강의를 고르면 그 질문에 바로 답하고 보드에 읹명으로 올린다.
 */
export async function getPendingQuestion(userKey: string): Promise<string | null> {
  if (backendName() === 'memory') return mem.userPending.get(userKey) ?? null;
  const [r] = await redis([['GET', K.userPending(userKey)]]);
  return typeof r?.result === 'string' && r.result ? r.result : null;
}

export async function setPendingQuestion(userKey: string, text: string): Promise<void> {
  if (backendName() === 'memory') {
    mem.userPending.set(userKey, text);
    return;
  }
  await redis([['SET', K.userPending(userKey), text, 'EX', 60 * 30]]);
}

export async function clearPendingQuestion(userKey: string): Promise<void> {
  if (backendName() === 'memory') {
    mem.userPending.delete(userKey);
    return;
  }
  await redis([['DEL', K.userPending(userKey)]]);
}

export async function listUserQuestions(userKey: string, limit = 5): Promise<Question[]> {
  let ids: string[] = [];
  if (backendName() === 'memory') {
    ids = mem.userLists.get(userKey) ?? [];
  } else {
    const [r] = await redis([['LRANGE', K.userList(userKey), 0, -1]]);
    ids = Array.isArray(r?.result) ? (r.result as string[]) : [];
  }
  const recent = ids.slice(-limit).reverse();
  const found = await Promise.all(recent.map((id) => getQuestion(id)));
  return found.filter((q): q is Question => Boolean(q));
}

/** 보드 초기화(데모 데이터 정리) — 강사 전용 */
export async function clearAll(): Promise<void> {
  if (backendName() === 'memory') {
    mem.items.clear();
    mem.userLists.clear();
    mem.userTopics.clear();
    mem.userPending.clear();
    mem.seq = 0;
    mem.version += 1;
    return;
  }
  await redis([
    ['DEL', K.hash],
    ['DEL', K.index],
    ['INCR', K.version],
  ]);
}

export async function stats(): Promise<{
  backend: BackendName;
  total: number;
  answered: number;
  byTopic: Record<string, number>;
}> {
  const all = await listQuestions({ limit: 2000 });
  const byTopic: Record<string, number> = {};
  for (const q of all) byTopic[q.topicId] = (byTopic[q.topicId] ?? 0) + 1;
  return {
    backend: backendName(),
    total: all.length,
    answered: all.filter((q) => q.answered).length,
    byTopic,
  };
}
