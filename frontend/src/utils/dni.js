export function normalizeDni(value) {
  return (value ?? '').replace(/[.\s-]/gu, '').toUpperCase();
}
