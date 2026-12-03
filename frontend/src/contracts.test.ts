import { describe, expect, it } from 'vitest';
import { canCancel, canRetry, parsePayload } from './contracts';

describe('job input and actions', () => {
  it('accepts a JSON object and rejects malformed, non-object and overlong payloads', () => {
    expect(parsePayload('{"values":[1,2]}')).toEqual({ values: [1, 2] });
    expect(() => parsePayload('{bad')).toThrow(/valid JSON/);
    expect(() => parsePayload('[]')).toThrow(/object/);
    expect(() => parsePayload(JSON.stringify({ text: 'x'.repeat(32768) }))).toThrow(/32 KiB/);
  });
  it('offers job controls only for eligible states', () => {
    expect(canCancel('PENDING')).toBe(true);
    expect(canCancel('RETRY_WAIT')).toBe(true);
    expect(canCancel('RUNNING')).toBe(false);
    expect(canRetry('FAILED')).toBe(true);
    expect(canRetry('DEAD_LETTER')).toBe(true);
    expect(canRetry('COMPLETED')).toBe(false);
  });
});
