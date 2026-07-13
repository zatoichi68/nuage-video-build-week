export function hasValidProPassword(value: unknown) {
  const expected = process.env.PRO_ACCESS_PASSWORD;
  if (!expected || typeof value !== "string" || value.length !== expected.length) return false;

  let difference = 0;
  for (let index = 0; index < expected.length; index++) {
    difference |= expected.charCodeAt(index) ^ value.charCodeAt(index);
  }
  return difference === 0;
}
