import { afterEach, describe, expect, it } from 'vitest';
import { applyLanguage } from '../src/web/i18n/i18n';
import { ApiError, describeError } from '../src/web/lib/api';

describe('describeError', () => {
  afterEach(() => applyLanguage('fr'));

  it('explains each kind of failure', () => {
    expect(describeError(new TypeError('Failed to fetch'))).toMatch(/connexion/);
    expect(describeError(new ApiError(401, 'UNAUTHENTICATED'))).toMatch(/Session expirée/);
    expect(describeError(new ApiError(502, 'UNKNOWN'))).toMatch(/erreur 502/);
    expect(describeError(new ApiError(400, 'SOMETHING_NEW'))).toMatch(/SOMETHING_NEW/);
  });

  it('turns a known server code into a sentence, in the language in use', () => {
    expect(describeError(new ApiError(409, 'NO_SEATS'))).toBe('Il n’y a plus de place pour le moment.');
    applyLanguage('en');
    expect(describeError(new ApiError(409, 'NO_SEATS'))).toBe('There are no spots left for now.');
    applyLanguage('ko');
    expect(describeError(new ApiError(409, 'USERNAME_TAKEN'))).toBe('이미 사용 중인 아이디예요.');
    applyLanguage('th');
    expect(describeError(new ApiError(429, 'RATE_LIMITED'))).toContain('15');
  });

  it('never mistakes an inherited property for a server code', () => {
    expect(describeError(new ApiError(400, 'toString'))).toMatch(/toString/);
  });
});
