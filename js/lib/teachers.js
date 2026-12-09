// 교사 입력 검증. Firebase에 의존하지 않는 순수 모듈이다.

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeEmail(s) {
  return String(s ?? '').trim().toLowerCase();
}

export function validateTeacherInput({ email, name, role, homeroom }) {
  const value = {
    email: normalizeEmail(email),
    name: String(name ?? '').trim(),
    role,
    homeroom: String(homeroom ?? '').trim() || null,
  };
  if (!EMAIL_RE.test(value.email)) return { ok: false, error: '이메일 형식이 올바르지 않아요' };
  if (!value.name) return { ok: false, error: '이름을 입력해 주세요' };
  if (value.name.length > 20) return { ok: false, error: '이름은 20자까지 쓸 수 있어요' };
  if (role !== 'admin' && role !== 'teacher') return { ok: false, error: '역할을 골라 주세요' };
  return { ok: true, value };
}
