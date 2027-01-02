export function passwordIssue(value: string) {
  const length = Array.from(value).length;
  if (!value.trim() || length < 8 || length > 256)
    return '密码须为 8 至 256 个字符，不能全为空白。';
  if (new TextEncoder().encode(value).length > 72) return '密码不能超过 72 个 UTF-8 字节。';
}
