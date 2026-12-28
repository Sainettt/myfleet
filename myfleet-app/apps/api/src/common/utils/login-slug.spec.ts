// The slug itself is tested in shared (`packages/shared/tests/login-slug.test.ts`,
// moved there with the function). Here: the api util is
// the shared function, not a drifting copy.

import { buildLoginSlug as sharedBuildLoginSlug } from '@myfleet/shared';

import { buildLoginSlug } from './login-slug';

describe('buildLoginSlug (api re-export)', () => {
  it('is the shared implementation', () => {
    expect(buildLoginSlug).toBe(sharedBuildLoginSlug);
  });

  it('builds firstname.lastname', () => {
    expect(buildLoginSlug('Łukasz', 'Żółć')).toBe('lukasz.zolc');
  });
});
