import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Node } from '@xyflow/react';

vi.stubGlobal('localStorage', { getItem: () => null, setItem: vi.fn(), removeItem: vi.fn() });
const { useWorkflowStore } = await import('../src/store/workflow-store');

const node = (id: string, type: string): Node => ({
  id,
  type: 'bioNode',
  position: { x: 0, y: 0 },
  data: { type, config: {} },
});

beforeEach(() => useWorkflowStore.setState({ nodes: [], edges: [] }));
afterAll(() => vi.unstubAllGlobals());

describe('canvas connections', () => {
  it('connects an input to an analysis using their business types', () => {
    useWorkflowStore.setState({ nodes: [node('input', 'fasta-input'), node('gc', 'gc-content')] });
    useWorkflowStore
      .getState()
      .onConnect({ source: 'input', target: 'gc', sourceHandle: null, targetHandle: null });
    expect(useWorkflowStore.getState().edges).toHaveLength(1);
  });

  it('allows distinct nodes of the same analysis type', () => {
    useWorkflowStore.setState({
      nodes: [node('a', 'reverse-complement'), node('b', 'reverse-complement')],
    });
    useWorkflowStore
      .getState()
      .onConnect({ source: 'a', target: 'b', sourceHandle: null, targetHandle: null });
    expect(useWorkflowStore.getState().edges).toHaveLength(1);
  });

  it.each([
    ['report', 'gc-content'],
    ['gc-content', 'fasta-input'],
  ])('rejects %s to %s connections', (source, target) => {
    useWorkflowStore.setState({ nodes: [node('a', source), node('b', target)] });
    useWorkflowStore
      .getState()
      .onConnect({ source: 'a', target: 'b', sourceHandle: null, targetHandle: null });
    expect(useWorkflowStore.getState().edges).toHaveLength(0);
  });

  it('rejects self-connections', () => {
    useWorkflowStore.setState({ nodes: [node('a', 'gc-content')] });
    useWorkflowStore
      .getState()
      .onConnect({ source: 'a', target: 'a', sourceHandle: null, targetHandle: null });
    expect(useWorkflowStore.getState().edges).toHaveLength(0);
  });
});
