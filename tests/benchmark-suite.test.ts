import { describe, expect, it } from 'vitest';
import cases from '../src/lib/validation/benchmark-data';
import { runBenchmark } from '../src/lib/validation/benchmark-runner';
import { verifyBenchmarkMetadata } from '../src/lib/validation/benchmark-verify';

describe('bundled analysis benchmarks', () => {
  it('keeps benchmark metadata consistent with its input sequences', () => {
    expect(verifyBenchmarkMetadata().results.filter((result) => !result.ok)).toEqual([]);
  });

  it.each(cases)('$id: $name', (testCase) => {
    const result = runBenchmark(testCase);
    expect(result.passed, result.detail).toBe(true);
  });
});
