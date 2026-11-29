import { describe, it, expect } from 'vitest';
import { searchMotif, searchCGRich } from '../src/lib/bio/motif-search';
import { validateMotifResult } from '../src/lib/validation/motifValidation';

describe('searchMotif', () => {
  it('finds EcoRI site GAATTC at zero-based position 42', () => {
    const seq = 'ATGGCTAGCATGACTGGTGGACAGCAAATGGGTACCGGATCCGAATTCGAGCTCCGTCGACAAGCTTGCGGCCGCACTCGAGCACCACCACCACCACCACACTGCTGATCCGGCTGCTAACAAAGCCCGAAAGGAAGCTGAGTTGGCTGCTGCCACCGCTGAGCAATAACTAGCATAACCCCTTGGGGCCTCTAAACGGGTCTTGAGGGGTTTTTTGCTGAAAGGAGGAACTATATCCGGATCTGGCGTAATAGCGAAGAGGCCCGCACCGATCGCCCTTCCCAACAGTTGCGCAGCCTGAATGGCGAATGGCGCTTTGCCTGGTTTCCGGCACCAGAAGCGGTGCCG';
    const result = searchMotif(seq, 'GAATTC');
    expect(result.totalMatches).toBe(1);
    expect(result.matches[0].start).toBe(42);
    expect(result.matches[0].strand).toBe('+');
  });

  it('finds 1 match for single GAATTC sequence', () => {
    const result = searchMotif('GAATTC', 'GAATTC');
    expect(result.totalMatches).toBe(1);
    expect(result.matches.length).toBe(1);
    expect(result.matches[0].start).toBe(0);
  });

  it('finds 2 matches for GAATTCAAAAAGAATTC', () => {
    const result = searchMotif('GAATTCAAAAAGAATTC', 'GAATTC');
    expect(result.totalMatches).toBe(2);
    expect(result.matches.length).toBe(2);
    expect(result.matches[0].start).toBe(0);
    expect(result.matches[1].start).toBe(11);
  });

  it('reports unique positions only for palindromic motifs', () => {
    const result = searchMotif('GAATTC', 'GAATTC');
    const positions = result.matches.map((m) => m.start);
    expect(new Set(positions).size).toBe(positions.length);
  });

  it('matches.length equals totalMatches', () => {
    const result = searchMotif('GAATTCAAAAAGAATTC', 'GAATTC');
    expect(result.matches.length).toBe(result.totalMatches);
  });

  it('returns empty result for no matches', () => {
    const result = searchMotif('AAAAAA', 'GGG');
    expect(result.totalMatches).toBe(0);
    expect(result.matches).toEqual([]);
  });

  it('validates correctly via validation module', () => {
    const result = searchMotif('GAATTCAAAAAGAATTC', 'GAATTC');
    const errors = validateMotifResult(result);
    expect(errors).toEqual([]);
  });

  it('handles ambiguous nucleotide N', () => {
    const result = searchMotif('ANC', 'ANC');
    expect(result.totalMatches).toBe(1);
  });

  it('uses regex mode when useRegex is true', () => {
    const result = searchMotif('ABC', 'A.C', true);
    expect(result.totalMatches).toBe(1);
  });

  it('handles empty sequence', () => {
    const result = searchMotif('', 'GAATTC');
    expect(result.totalMatches).toBe(0);
  });

  it('handles empty motif', () => {
    const result = searchMotif('GAATTC', '');
    expect(result.totalMatches).toBe(0);
  });

  it('ignores zero-length regex matches and continues to nonempty matches', () => {
    const result = searchMotif('GA', '(?=G)|A', true);
    expect(result.matches).toEqual([{ start: 1, end: 2, sequence: 'A', strand: '+' }]);
    expect(result.totalMatches).toBe(1);
  });

  it.each(['^', '$', '(?=A)', 'A*'])('terminates for zero-width regex %s', (pattern) => {
    const result = searchMotif('GG', pattern, true);
    expect(result.matches).toEqual([]);
    expect(result.totalMatches).toBe(0);
  });
});

describe('searchCGRich', () => {
  it('supports a one-base window without getting stuck', () => {
    const result = searchCGRich('GAG', 1, 65);
    expect(result.matches.map((match) => match.start)).toEqual([0, 2]);
  });

  it.each([0, -1, 1.5, NaN, Infinity])('rejects invalid window size %s', (windowSize) => {
    expect(() => searchCGRich('GCGC', windowSize)).toThrow(RangeError);
  });

  it('finds CG-rich regions in GC-heavy sequence', () => {
    const result = searchCGRich('GCGCGCGCGCGCGCGCGCGC', 10, 65);
    expect(result.totalMatches).toBeGreaterThan(0);
  });

  it('returns empty for AT-rich sequence', () => {
    const result = searchCGRich('ATATATATATATATAT', 10, 65);
    expect(result.totalMatches).toBe(0);
  });

  it('validates CG-rich results', () => {
    const result = searchCGRich('GCGCGCGCGCGCGCGCGCGC', 10, 65);
    const errors = validateMotifResult(result);
    expect(errors).toEqual([]);
  });
});
