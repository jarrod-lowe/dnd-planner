import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// Mock $lib/api/client
vi.mock('$lib/api/client', () => ({
  apiGet: vi.fn(),
  apiPost: vi.fn(),
  apiDelete: vi.fn()
}));

// Mock $lib/i18n with a proper mock store
vi.mock('$lib/i18n', () => {
  let currentValue = 'en';
  const subscribers = new Set<(value: string) => void>();

  const mockLocale = {
    subscribe: (callback: (value: string) => void) => {
      subscribers.add(callback);
      callback(currentValue);
      return { unsubscribe: () => subscribers.delete(callback) };
    },
    set: (value: string) => {
      currentValue = value;
      subscribers.forEach((callback) => callback(value));
    },
    update: (fn: (value: string) => string) => {
      mockLocale.set(fn(currentValue));
    }
  };

  const mockT = {
    subscribe: (callback: (t: (key: string) => string) => void) => {
      callback((key: string) => key);
      return { unsubscribe: () => {} };
    }
  };

  return {
    locale: mockLocale,
    locales: ['en', 'en-x-tlh'],
    t: mockT
  };
});

// Mock svelte-sonner
vi.mock('svelte-sonner', () => ({
  toast: {
    error: vi.fn(),
    success: vi.fn()
  }
}));

import { apiGet, apiPost, apiDelete } from '$lib/api/client';
import type { Rule } from '$lib/rules-view';
import { RETIRED_RULE_GROUP_IDS } from '$lib/play/retiredRuleGroups';

const mockApiGet = vi.mocked(apiGet);
const mockApiPost = vi.mocked(apiPost);
const mockApiDelete = vi.mocked(apiDelete);

describe('loadRuleGroups dependency self-healing', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.runAllTimers();
    vi.useRealTimers();
    vi.resetModules();
  });

  it('auto-assigns missing feat-alert when loading species-human', async () => {
    const humanRules: Rule[] = [{ id: 'human-rule-1', activities: [] }];
    const alertRules: Rule[] = [{ id: 'alert-rule-1', activities: [] }];

    const { playStore } = await import('$lib/play/playStore.svelte');
    playStore.reset();

    // 1. GET assigned group IDs
    mockApiGet.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ ruleGroups: ['species-human'] })
    } as Response);
    // 2. GET effects
    mockApiGet.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ effects: null })
    } as Response);

    // 3. POST batch fetch rules for initial groups (includes requires metadata)
    mockApiPost.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        ruleGroups: [
          {
            ruleGroupId: 'species-human',
            rules: JSON.stringify(humanRules),
            name: 'Human',
            requires: ['feat-alert']
          }
        ]
      })
    } as Response);
    // 4. POST ensureCached for feat-alert metadata (from prefetchDepTree)
    mockApiPost.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        ruleGroups: [
          {
            ruleGroupId: 'feat-alert',
            rules: JSON.stringify([]),
            name: 'Alert',
            requires: []
          }
        ]
      })
    } as Response);
    // 5. POST assign feat-alert
    mockApiPost.mockResolvedValueOnce({
      ok: true,
      json: async () => ({})
    } as Response);
    // 6. POST batch fetch rules for feat-alert
    mockApiPost.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        ruleGroups: [
          {
            ruleGroupId: 'feat-alert',
            rules: JSON.stringify(alertRules),
            requires: []
          }
        ]
      })
    } as Response);

    await playStore.loadRuleGroups('char-1');

    // feat-alert should have been assigned via API
    expect(mockApiPost).toHaveBeenCalledWith('/api/characters/char-1/rule-groups', {
      ruleGroupId: 'feat-alert'
    });

    // Both groups should be in state
    expect(playStore.state.ruleGroupIds).toContain('species-human');
    expect(playStore.state.ruleGroupIds).toContain('feat-alert');
  });

  it('does not assign anything when all deps are already present', async () => {
    const humanRules: Rule[] = [{ id: 'human-rule-1', activities: [] }];
    const alertRules: Rule[] = [{ id: 'alert-rule-1', activities: [] }];

    const { playStore } = await import('$lib/play/playStore.svelte');
    playStore.reset();

    // GET assigned group IDs - both already present
    mockApiGet.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ ruleGroups: ['species-human', 'feat-alert'] })
    } as Response);
    // GET effects
    mockApiGet.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ effects: null })
    } as Response);

    // POST batch fetch - only one call needed (all groups in one batch)
    mockApiPost.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        ruleGroups: [
          {
            ruleGroupId: 'species-human',
            rules: JSON.stringify(humanRules),
            requires: ['feat-alert']
          },
          {
            ruleGroupId: 'feat-alert',
            rules: JSON.stringify(alertRules),
            requires: []
          }
        ]
      })
    } as Response);

    await playStore.loadRuleGroups('char-1');

    // Should only have 1 apiPost call (the batch fetch) - no assignment calls
    const assignmentCalls = mockApiPost.mock.calls.filter(
      (call) =>
        typeof call[0] === 'string' &&
        call[0].includes('/rule-groups') &&
        (call[1] as { ruleGroupId?: string } | undefined)?.ruleGroupId
    );
    expect(assignmentCalls).toHaveLength(0);

    // Both groups should be in state
    expect(playStore.state.ruleGroupIds).toContain('species-human');
    expect(playStore.state.ruleGroupIds).toContain('feat-alert');
  });

  it('resolves transitive dependencies (A requires B, B requires C)', async () => {
    const rulesA: Rule[] = [{ id: 'rule-a', activities: [] }];
    const rulesB: Rule[] = [{ id: 'rule-b', activities: [] }];
    const rulesC: Rule[] = [{ id: 'rule-c', activities: [] }];

    const { playStore } = await import('$lib/play/playStore.svelte');
    playStore.reset();

    // GET group IDs
    mockApiGet.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ ruleGroups: ['group-a'] })
    } as Response);
    // GET effects
    mockApiGet.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ effects: null })
    } as Response);

    // POST batch fetch initial
    mockApiPost.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        ruleGroups: [
          {
            ruleGroupId: 'group-a',
            rules: JSON.stringify(rulesA),
            requires: ['group-b']
          }
        ]
      })
    } as Response);

    // POST ensureCached for group-b metadata (discovers group-c)
    mockApiPost.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        ruleGroups: [
          {
            ruleGroupId: 'group-b',
            rules: JSON.stringify([]),
            requires: ['group-c']
          }
        ]
      })
    } as Response);

    // POST ensureCached for group-c metadata
    mockApiPost.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        ruleGroups: [
          {
            ruleGroupId: 'group-c',
            rules: JSON.stringify([]),
            requires: []
          }
        ]
      })
    } as Response);

    // POST assign group-c (deepest first)
    mockApiPost.mockResolvedValueOnce({
      ok: true,
      json: async () => ({})
    } as Response);
    // POST batch fetch group-c rules
    mockApiPost.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        ruleGroups: [{ ruleGroupId: 'group-c', rules: JSON.stringify(rulesC), requires: [] }]
      })
    } as Response);

    // POST assign group-b
    mockApiPost.mockResolvedValueOnce({
      ok: true,
      json: async () => ({})
    } as Response);
    // POST batch fetch group-b rules
    mockApiPost.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        ruleGroups: [
          { ruleGroupId: 'group-b', rules: JSON.stringify(rulesB), requires: ['group-c'] }
        ]
      })
    } as Response);

    await playStore.loadRuleGroups('char-1');

    // Both transitive deps should be assigned
    expect(mockApiPost).toHaveBeenCalledWith('/api/characters/char-1/rule-groups', {
      ruleGroupId: 'group-c'
    });
    expect(mockApiPost).toHaveBeenCalledWith('/api/characters/char-1/rule-groups', {
      ruleGroupId: 'group-b'
    });

    expect(playStore.state.ruleGroupIds).toContain('group-a');
    expect(playStore.state.ruleGroupIds).toContain('group-b');
    expect(playStore.state.ruleGroupIds).toContain('group-c');
  });

  it('deduplicates diamond dependencies across root groups', async () => {
    const rulesA: Rule[] = [{ id: 'rule-a', activities: [] }];
    const rulesB: Rule[] = [{ id: 'rule-b', activities: [] }];
    const rulesC: Rule[] = [{ id: 'rule-c', activities: [] }];

    const { playStore } = await import('$lib/play/playStore.svelte');
    playStore.reset();

    // GET group IDs - both A and B assigned, C missing
    mockApiGet.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ ruleGroups: ['group-a', 'group-b'] })
    } as Response);
    // GET effects
    mockApiGet.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ effects: null })
    } as Response);

    // POST batch fetch initial
    mockApiPost.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        ruleGroups: [
          { ruleGroupId: 'group-a', rules: JSON.stringify(rulesA), requires: ['group-c'] },
          { ruleGroupId: 'group-b', rules: JSON.stringify(rulesB), requires: ['group-c'] }
        ]
      })
    } as Response);

    // POST ensureCached for group-c metadata
    mockApiPost.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        ruleGroups: [{ ruleGroupId: 'group-c', rules: JSON.stringify([]), requires: [] }]
      })
    } as Response);

    // POST assign group-c (only once, even though both A and B require it)
    mockApiPost.mockResolvedValueOnce({
      ok: true,
      json: async () => ({})
    } as Response);
    // POST batch fetch group-c rules
    mockApiPost.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        ruleGroups: [{ ruleGroupId: 'group-c', rules: JSON.stringify(rulesC), requires: [] }]
      })
    } as Response);

    await playStore.loadRuleGroups('char-1');

    // group-c should be assigned exactly once
    const assignCalls = mockApiPost.mock.calls.filter(
      (call) => (call[1] as { ruleGroupId?: string } | undefined)?.ruleGroupId === 'group-c'
    );
    expect(assignCalls).toHaveLength(1);

    expect(playStore.state.ruleGroupIds).toContain('group-c');
  });

  it('continues loading when dep assignment fails', async () => {
    const humanRules: Rule[] = [{ id: 'human-rule-1', activities: [] }];

    const { playStore } = await import('$lib/play/playStore.svelte');
    playStore.reset();

    // GET group IDs
    mockApiGet.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ ruleGroups: ['species-human'] })
    } as Response);
    // GET effects
    mockApiGet.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ effects: null })
    } as Response);

    // POST batch fetch initial
    mockApiPost.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        ruleGroups: [
          {
            ruleGroupId: 'species-human',
            rules: JSON.stringify(humanRules),
            requires: ['feat-alert']
          }
        ]
      })
    } as Response);

    // POST ensureCached for feat-alert metadata
    mockApiPost.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        ruleGroups: [{ ruleGroupId: 'feat-alert', rules: JSON.stringify([]), requires: [] }]
      })
    } as Response);

    // POST assign feat-alert fails
    mockApiPost.mockResolvedValueOnce({
      ok: false,
      status: 500
    } as Response);

    await playStore.loadRuleGroups('char-1');

    // Should still have loaded species-human
    expect(playStore.state.ruleGroupIds).toContain('species-human');
    // feat-alert should NOT be in state (assignment failed)
    expect(playStore.state.ruleGroupIds).not.toContain('feat-alert');
    // Should not have errored
    expect(playStore.state.ruleGroupError).toBeNull();
  });
});

// Folding a feature-level group into its parent (the vehicles' and find
// steed's old `*-detail` groups) deletes the group from the catalog, but a
// character's assignment to it would linger — invisible in Manage Rules, so
// never removable by hand. Load unassigns every retired id it finds.
describe('loadRuleGroups prunes retired rule groups', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.runAllTimers();
    vi.useRealTimers();
    vi.resetModules();
  });

  /** Load a character holding `assigned`, with the vehicle groups in the catalog. */
  async function loadWith(assigned: string[]) {
    const { playStore } = await import('$lib/play/playStore.svelte');
    playStore.reset();
    mockApiGet.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ ruleGroups: assigned })
    } as Response);
    mockApiGet.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ effects: null })
    } as Response);
    // Batch fetch: the catalog returns only groups that still exist.
    mockApiPost.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        ruleGroups: [
          { ruleGroupId: 'tormentor', requires: ['infernal-vehicle'] },
          { ruleGroupId: 'infernal-vehicle', requires: [] }
        ]
      })
    } as Response);
    mockApiDelete.mockResolvedValue({ ok: true } as Response);
    await playStore.loadRuleGroups('char-1');
    return playStore;
  }

  it('retires every old vehicle and find steed detail group', () => {
    for (const id of [
      'tormentor-prone-detail',
      'tormentor-damage-detail',
      'tormentor-harpoon-detail',
      'tormentor-helm-detail',
      'tormentor-fuel-detail',
      'tormentor-clinger-detail',
      'demon-grinder-prone-detail',
      'demon-grinder-damage-detail',
      'demon-grinder-helm-detail',
      'demon-grinder-harpoon-detail',
      'demon-grinder-wrecking-ball-detail',
      'demon-grinder-chomper-detail',
      'demon-grinder-fuel-detail',
      'otherworldly-slam-detail',
      'healing-touch-detail',
      'fey-step-detail',
      'fell-glare-detail'
    ]) {
      expect(RETIRED_RULE_GROUP_IDS.has(id), id).toBe(true);
    }
  });

  it('unassigns retired groups and keeps the rest', async () => {
    const playStore = await loadWith([
      'tormentor',
      'infernal-vehicle',
      'tormentor-helm-detail',
      'tormentor-fuel-detail'
    ]);

    expect(mockApiDelete).toHaveBeenCalledWith(
      '/api/characters/char-1/rule-groups/tormentor-helm-detail'
    );
    expect(mockApiDelete).toHaveBeenCalledWith(
      '/api/characters/char-1/rule-groups/tormentor-fuel-detail'
    );
    expect(mockApiDelete).toHaveBeenCalledTimes(2);
    expect(playStore.state.ruleGroupIds).toEqual(['tormentor', 'infernal-vehicle']);
    expect(playStore.state.ruleGroupError).toBeNull();
  });

  it('never fetches catalog metadata for a retired id', async () => {
    await loadWith(['tormentor', 'infernal-vehicle', 'tormentor-helm-detail']);
    const batch = mockApiPost.mock.calls.find((call) =>
      String(call[0]).startsWith('/api/rule-groups/batch')
    );
    expect((batch![1] as { ids: string[] }).ids).toEqual(['tormentor', 'infernal-vehicle']);
  });

  it('a failed unassign still loads the character without the retired id', async () => {
    const { playStore } = await import('$lib/play/playStore.svelte');
    playStore.reset();
    mockApiGet.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ ruleGroups: ['tormentor', 'infernal-vehicle', 'fey-step-detail'] })
    } as Response);
    mockApiGet.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ effects: null })
    } as Response);
    mockApiPost.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        ruleGroups: [
          { ruleGroupId: 'tormentor', requires: ['infernal-vehicle'] },
          { ruleGroupId: 'infernal-vehicle', requires: [] }
        ]
      })
    } as Response);
    mockApiDelete.mockRejectedValueOnce(new Error('network'));

    await playStore.loadRuleGroups('char-1');

    expect(playStore.state.ruleGroupIds).toEqual(['tormentor', 'infernal-vehicle']);
    expect(playStore.state.ruleGroupError).toBeNull();
  });

  it('touches nothing when no retired id is assigned', async () => {
    await loadWith(['tormentor', 'infernal-vehicle']);
    expect(mockApiDelete).not.toHaveBeenCalled();
  });
});
