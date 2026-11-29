import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Edge, Node } from '@xyflow/react';
import type { BioSequence } from '../src/types/sequence';
import {
  executeWorkflow,
  topologicalSort,
  type ExecutionContext,
} from '../src/lib/workflow/execution';
import { WORKFLOW_TEMPLATES } from '../src/lib/workflow/templates';

const sequence = (value: string): BioSequence => ({
  id: 'sample',
  header: 'sample',
  sequence: value,
  length: value.length,
});
const node = (id: string, type: string, config: Record<string, unknown> = {}): Node => ({
  id,
  type: 'bioNode',
  position: { x: 0, y: 0 },
  data: { type, config },
});
const edge = (source: string, target: string): Edge => ({
  id: `${source}-${target}`,
  source,
  target,
});

async function run(
  nodes: Node[],
  edges: Edge[],
  sequences: BioSequence[] = [],
  cache?: ExecutionContext['nodeCache'],
  changed?: string[],
  onStatus: Parameters<typeof executeWorkflow>[3] = vi.fn(),
) {
  const outcome = executeWorkflow(nodes, edges, sequences, onStatus, cache, changed).then(
    (context) => ({ context, error: null }),
    (error: Error) => ({ context: null, error }),
  );
  await vi.runAllTimersAsync();
  const result = await outcome;
  if (result.error) throw result.error;
  return result.context!;
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('workflow execution', () => {
  it('passes FASTQ read sequences to downstream analysis', async () => {
    const nodes = [
      node('input', 'fastq-input', {
        reads: [{ id: 'read', sequence: 'GCGC', quality: 'IIII', length: 4 }],
      }),
      node('gc', 'gc-content'),
    ];
    const context = await run(nodes, [edge('input', 'gc')]);
    expect(context.results.get('gc')).toMatchObject({ overall: 100, total: 4 });
  });

  it('keeps source DNA available through analysis nodes that return measurements', async () => {
    const nodes = [
      node('input', 'fasta-input', { sequenceData: [sequence('ATGAAATAG')] }),
      node('gc', 'gc-content'),
      node('orfs', 'orf-finder', { minOrfLength: 1 }),
    ];
    const context = await run(nodes, [edge('input', 'gc'), edge('gc', 'orfs')]);
    expect(context.results.get('orfs')).toEqual(
      expect.arrayContaining([expect.objectContaining({ protein: 'MK' })]),
    );
  });

  it('invalidates downstream DNA analysis even when intermediate measurements stay equal', async () => {
    const input = node('input', 'fasta-input', { sequenceData: [sequence('ATGAAATAG')] });
    const nodes = [
      input,
      node('gc', 'gc-content'),
      node('orfs', 'orf-finder', { minOrfLength: 1 }),
    ];
    const edges = [edge('input', 'gc'), edge('gc', 'orfs')];
    const first = await run(nodes, edges);
    input.data.config = { sequenceData: [sequence('TAGAAATAG')] };
    const second = await run(nodes, edges, [], first.nodeCache, ['input']);
    expect(second.results.get('gc')).toEqual(first.results.get('gc'));
    expect(second.results.get('orfs')).toEqual([]);
  });

  it('passes a reverse complement to downstream analysis', async () => {
    const nodes = [
      node('input', 'fasta-input', { sequenceData: [sequence('ATGC')] }),
      node('reverse', 'reverse-complement'),
      node('motif', 'motif-search', { motif: 'GCAT' }),
    ];
    const context = await run(nodes, [edge('input', 'reverse'), edge('reverse', 'motif')]);
    expect(context.results.get('motif')).toMatchObject({ totalMatches: 1 });
  });

  it.each(['alignment', 'alignment-local'])('uses both connected inputs for %s', async (type) => {
    const nodes = [
      node('first', 'fasta-input', { sequenceData: [sequence('ACTG')] }),
      node('second', 'fasta-input', { sequenceData: [sequence('ACTG')] }),
      node('align', type),
    ];
    const context = await run(nodes, [edge('first', 'align'), edge('second', 'align')]);
    expect(context.results.get('align')).toMatchObject({ identityPercent: 100, matches: 4 });
  });

  it('keeps DNA available for analysis after translation', async () => {
    const nodes = [
      node('input', 'fasta-input', { sequenceData: [sequence('ATGGCC')] }),
      node('translation', 'translation'),
      node('gc', 'gc-content'),
    ];
    const context = await run(nodes, [edge('input', 'translation'), edge('translation', 'gc')]);
    expect(context.results.get('gc')).toMatchObject({ total: 6, gcCount: 4 });
  });

  it('respects a configured zero match score', async () => {
    const context = await run(
      [node('align', 'alignment', { sequence2: 'ACTG', matchScore: 0 })],
      [],
      [sequence('ACTG')],
    );
    expect(context.results.get('align')).toMatchObject({ score: 0 });
  });

  it('invalidates downstream caches after an input changes', async () => {
    const input = node('input', 'fasta-input', { sequenceData: [sequence('ATGC')] });
    const nodes = [
      input,
      node('reverse', 'reverse-complement'),
      node('motif', 'motif-search', { motif: 'AAAA' }),
    ];
    const edges = [edge('input', 'reverse'), edge('reverse', 'motif')];
    const first = await run(nodes, edges);
    input.data.config = { sequenceData: [sequence('TTTT')] };
    const second = await run(nodes, edges, [], first.nodeCache, ['input']);
    expect(second.results.get('motif')).toMatchObject({ totalMatches: 1 });
  });

  it('invalidates cached results when fallback sequence data changes', async () => {
    const nodes = [node('input', 'fasta-input'), node('gc', 'gc-content')];
    const edges = [edge('input', 'gc')];
    const first = await run(nodes, edges, [sequence('AAAA')]);
    const second = await run(nodes, edges, [sequence('GGGG')], first.nodeCache, []);
    expect(second.results.get('gc')).toMatchObject({ overall: 100 });
  });

  it('blocks downstream nodes and reports a failed workflow', async () => {
    const nodes = [
      node('input', 'fasta-input', { sequenceData: [sequence('AAAA')] }),
      node('align', 'alignment'),
      node('report', 'report'),
    ];
    const statuses = vi.fn();
    await expect(
      run(
        nodes,
        [edge('input', 'align'), edge('align', 'report')],
        [],
        undefined,
        undefined,
        statuses,
      ),
    ).rejects.toThrow(/failed/i);
    expect(statuses).toHaveBeenCalledWith('align', 'error', expect.any(Error));
    expect(statuses).toHaveBeenCalledWith('report', 'error', expect.any(Error));
    expect(
      statuses.mock.calls.some(([id, status]) => id === 'report' && status === 'complete'),
    ).toBe(false);
  });

  it.each(WORKFLOW_TEMPLATES)('runs the $name template with sample input', async (template) => {
    const nodes = template.nodes.map((n) =>
      node(n.id, n.type, {
        ...n.data,
        ...(n.type === 'fastq-input'
          ? { reads: [{ id: 'read', sequence: 'ATGC', quality: 'IIII', length: 4 }] }
          : {}),
        ...(n.type === 'genbank-input'
          ? { genbankData: { sequence: 'ATGGCC', accession: 'sample' } }
          : {}),
      }),
    );
    const statuses = vi.fn();
    const context = await run(
      nodes,
      template.edges.map((e) => edge(e.source, e.target)),
      [],
      undefined,
      undefined,
      statuses,
    );
    expect(context.results.size).toBe(nodes.length);
    expect(statuses.mock.calls.filter(([, status]) => status === 'error')).toEqual([]);
  });
});

describe('workflow graph validation', () => {
  it('rejects cycles instead of silently skipping nodes', () => {
    expect(() =>
      topologicalSort([node('a', 'report'), node('b', 'report')], [edge('a', 'b'), edge('b', 'a')]),
    ).toThrow(/cycle/i);
  });

  it('rejects edges pointing to missing nodes', () => {
    expect(() => topologicalSort([node('a', 'report')], [edge('a', 'missing')])).toThrow(
      /missing/i,
    );
  });

  it('rejects duplicate node IDs', () => {
    expect(() => topologicalSort([node('a', 'report'), node('a', 'report')], [])).toThrow(
      /duplicate/i,
    );
  });

  it.each(WORKFLOW_TEMPLATES)('keeps the $name template graph valid', (template) => {
    const nodes = template.nodes.map((n) => node(n.id, n.type, n.data));
    const edges = template.edges.map((e) => edge(e.source, e.target));
    expect(topologicalSort(nodes, edges)).toHaveLength(nodes.length);
    expect(new Set(edges.map((e) => e.id)).size).toBe(edges.length);
  });
});
