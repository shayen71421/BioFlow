import { describe, expect, it, vi } from 'vitest';
import type { Node } from '@xyflow/react';

const state = vi.hoisted(() => ({ nodes: [] as Node[], sequences: [] }));
vi.mock('@/store/workflow-store', () => ({
  useWorkflowStore: (selector: (value: typeof state) => unknown) => selector(state),
}));
vi.mock('@/store/sequence-store', () => ({
  useSequenceStore: (selector: (value: typeof state) => unknown) => selector(state),
}));
import { useScientificValidation } from '../src/hooks/use-scientific-validation';

describe('workflow sequence statistics', () => {
  it('counts bases in every FASTA record rather than counting the array entries', () => {
    state.nodes = [
      {
        id: 'input',
        type: 'bioNode',
        position: { x: 0, y: 0 },
        data: {
          type: 'fasta-input',
          config: {
            sequenceData: [
              { id: 'first', header: 'first', sequence: 'ATGC', length: 4 },
              { id: 'second', header: 'second', sequence: 'AAA', length: 3 },
            ],
          },
        },
      },
    ];
    const result = useScientificValidation();
    expect(result.seqStats).toEqual([
      { header: 'first', length: 4 },
      { header: 'second', length: 3 },
    ]);
    expect(result.nodeResults[0].checks[0].message).toBe('7 bp from FASTA Input');
  });
});
