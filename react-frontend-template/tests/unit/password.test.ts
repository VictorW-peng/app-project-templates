import { describe, expect, it } from 'vitest';

import { passwordIssue } from '@/shared/auth/password';

describe('passwordIssue', () => {
  it('counts astral / surrogate-pair characters by Unicode code point', () => {
    // 7 个 emoji 在 UTF-16 中为 14 个码元，但按码点计仅 7 个字符，必须被拒绝。
    expect(passwordIssue('😀'.repeat(7))).toBe('密码须为 8 至 256 个字符，不能全为空白。');
    expect(passwordIssue('abc😀def')).toBe('密码须为 8 至 256 个字符，不能全为空白。');

    // 8 个 emoji 为 8 个码点、32 个 UTF-8 字节，应允许通过。
    expect(passwordIssue('😀'.repeat(8))).toBeUndefined();
    // 18 个 emoji 为 18 个码点、72 个 UTF-8 字节，处于上限内。
    expect(passwordIssue('😀'.repeat(18))).toBeUndefined();
  });

  it('rejects passwords exceeding 72 UTF-8 bytes', () => {
    // 19 个 emoji 为 19 个码点、76 个 UTF-8 字节。
    expect(passwordIssue('😀'.repeat(19))).toBe('密码不能超过 72 个 UTF-8 字节。');
    expect(passwordIssue('a'.repeat(73))).toBe('密码不能超过 72 个 UTF-8 字节。');
    expect(passwordIssue('密'.repeat(25))).toBe('密码不能超过 72 个 UTF-8 字节。');
  });

  it('rejects blank passwords and values longer than 256 code points', () => {
    expect(passwordIssue('')).toBe('密码须为 8 至 256 个字符，不能全为空白。');
    expect(passwordIssue('        ')).toBe('密码须为 8 至 256 个字符，不能全为空白。');
    expect(passwordIssue('a'.repeat(257))).toBe('密码须为 8 至 256 个字符，不能全为空白。');
  });
});
