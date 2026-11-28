import { describe, expect, it } from 'vitest';
import { ApiError, describeError } from '../src/web/lib/api';

describe('describeError', () => {
  it('explains each kind of failure', () => {
    expect(describeError(new TypeError('Failed to fetch'))).toMatch(/connexion/);
    expect(describeError(new ApiError(401, 'UNAUTHENTICATED'))).toMatch(/Session expirée/);
    expect(describeError(new ApiError(502, 'UNKNOWN'))).toMatch(/erreur 502/);
    expect(describeError(new ApiError(400, 'INVALID_INPUT'))).toMatch(/INVALID_INPUT/);
  });
});
