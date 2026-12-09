// 호출 검증·표시·종료 필드. Firebase에 의존하지 않는 순수 모듈이다.

export const CALL_LIMITS = { target: 20, message: 100 };

export function toDate(v) {
  if (v && typeof v.toDate === 'function') return v.toDate();
  return v ?? null;
}

export function validateCallInput({ classId, target, message }) {
  const value = {
    classId: String(classId ?? '').trim(),
    target: String(target ?? '').trim(),
    message: String(message ?? '').trim(),
  };
  if (!value.classId) return { ok: false, error: '반을 골라 주세요' };
  if (!value.target) return { ok: false, error: '학생 번호나 이름을 입력해 주세요' };
  if (value.target.length > CALL_LIMITS.target) return { ok: false, error: `학생 칸은 ${CALL_LIMITS.target}자까지 쓸 수 있어요` };
  if (!value.message) return { ok: false, error: '메시지를 입력해 주세요' };
  if (value.message.length > CALL_LIMITS.message) return { ok: false, error: `메시지는 ${CALL_LIMITS.message}자까지 쓸 수 있어요` };
  return { ok: true, value };
}

export function endFields(status, endedAt) {
  return { status, target: '', message: '', endedAt };
}

export function callFromDoc(id, data) {
  return {
    id,
    ...data,
    createdAt: toDate(data.createdAt),
    expiresAt: toDate(data.expiresAt),
    endedAt: toDate(data.endedAt),
  };
}

export function isOverdue(call, now) {
  return call.status === 'active' && !!call.expiresAt && call.expiresAt <= now;
}

export function visibleCalls(calls, now) {
  return calls
    .filter((c) => c.status === 'active' && !isOverdue(c, now))
    .sort((a, b) => (a.createdAt?.getTime?.() ?? 0) - (b.createdAt?.getTime?.() ?? 0));
}
