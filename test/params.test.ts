// Every optional field of every call also takes `undefined`, so that a project with
// `exactOptionalPropertyTypes` can pass a value that it may not have. The compiler does the work here.
import { expectTypeOf, it } from 'vitest';
import type { deploy, startDeploy } from '../src/deploy/index.js';
import type { Ignitify, signWebhook, TypedTask, verifyCallback } from '../src/index.js';

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the constraint of any function
type Call = (...args: any) => unknown;

/** The optional fields of a parameter that refuse `undefined`. */
type Strict<P> = P extends Call | string
  ? never
  : P extends object
    ? {
        [K in keyof P]-?: object extends Pick<P, K> ? (undefined extends Required<P>[K] ? never : K) : never;
      }[keyof P]
    : never;
type StrictOf<F> = F extends Call ? Strict<Parameters<F>[number]> : never;
/** `resource.method.field` of all calls of an object. */
type StrictIn<R> = {
  [M in keyof R & string]: R[M] extends Call
    ? `${M}.${StrictOf<R[M]> & string}`
    : { [N in keyof R[M] & string]: `${M}.${N}.${StrictOf<R[M][N]> & string}` }[keyof R[M] & string];
}[keyof R & string];

interface AnyTask {
  run(payload: { readonly a: number }): number;
}

it('no optional field refuses undefined', () => {
  expectTypeOf<StrictIn<Ignitify>>().toBeNever();
  expectTypeOf<StrictIn<TypedTask<AnyTask>>>().toBeNever();
  expectTypeOf<StrictIn<{ d: typeof deploy; s: typeof startDeploy }>>().toBeNever();
  expectTypeOf<StrictIn<{ s: typeof signWebhook; v: typeof verifyCallback }>>().toBeNever();
});

it('the check sees a field that does', () => {
  expectTypeOf<
    StrictIn<{ r: { m(p?: { a?: string; b?: string | undefined; c: string }): void } }>
  >().toEqualTypeOf<'r.m.a'>();
});
