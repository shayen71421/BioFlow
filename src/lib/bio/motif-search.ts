import type { MotifResult, MotifMatch } from '@/types/sequence';

export function searchMotif(sequence: string, motif: string, useRegex: boolean = false): MotifResult {
  const seq = sequence.toUpperCase();
  const pattern = useRegex ? motif : motif.toUpperCase().replace(/[ACTGN]/g, (c) => {
    const amb: Record<string, string> = { A: 'A', C: 'C', T: 'T', G: 'G', N: '[ACTGN]' };
    return amb[c] || c;
  });

  const matches: MotifMatch[] = [];
  const seen = new Set<number>();
  if (!motif) return { motif, pattern, matches, totalMatches: 0 };

  try {
    const regex = new RegExp(pattern, 'g');
    let m: RegExpExecArray | null;

    while ((m = regex.exec(seq)) !== null) {
      if (m[0].length === 0) {
        regex.lastIndex = m.index + 1;
        continue;
      }
      if (!seen.has(m.index)) {
        seen.add(m.index);
        matches.push({
          start: m.index,
          end: m.index + m[0].length,
          sequence: m[0],
          strand: '+',
        });
      }
      if (!regex.global) break;
    }
  } catch {
    return { motif, pattern, matches: [], totalMatches: 0 };
  }

  matches.sort((a, b) => a.start - b.start);
  return { motif, pattern, matches, totalMatches: matches.length };
}

export function searchCGRich(sequence: string, windowSize: number = 50, threshold: number = 65): MotifResult {
  if (!Number.isInteger(windowSize) || windowSize < 1) {
    throw new RangeError('Window size must be a positive integer');
  }
  const seq = sequence.toUpperCase();
  const matches: MotifMatch[] = [];
  const step = Math.max(1, Math.floor(windowSize / 2));

  for (let i = 0; i + windowSize <= seq.length; i += step) {
    const window = seq.slice(i, i + windowSize);
    let gc = 0;
    for (const b of window) {
      if (b === 'G' || b === 'C') gc++;
    }
    const pct = (gc / windowSize) * 100;
    if (pct >= threshold) {
      matches.push({
        start: i,
        end: i + windowSize,
        sequence: window,
        strand: '+',
      });
    }
  }

  return { motif: `CG-rich (>${threshold}%)`, pattern: `window=${windowSize}`, matches, totalMatches: matches.length };
}
