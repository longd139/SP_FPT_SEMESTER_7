import { beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ from: vi.fn(), insert: vi.fn(), update: vi.fn(), eq: vi.fn() }));
vi.mock('./supabase.js', () => ({ createAdminClient: () => ({ from: mocks.from }) }));
import { workflowTable } from './workflowStore.js';

describe('server workflow ownership boundary', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.from.mockReturnValue({ insert: mocks.insert, update: mocks.update });
    mocks.update.mockReturnValue({ eq: mocks.eq });
  });
  it('binds inserted rows to the verified owner and rejects impersonation', () => {
    const store = workflowTable('owner-a', 'mcp_proposals');
    store.insert({ title: 'proposal' });
    expect(mocks.insert).toHaveBeenCalledWith({ title: 'proposal', user_id: 'owner-a' });
    expect(() => store.insert({ user_id: 'owner-b' })).toThrow('owner mismatch');
    expect(mocks.insert).toHaveBeenCalledTimes(1);
  });
  it('adds an owner filter to elevated updates', () => {
    workflowTable('owner-a', 'deadline_plan_drafts').update({ status: 'applied' });
    expect(mocks.eq).toHaveBeenCalledWith('user_id', 'owner-a');
  });
  it('rejects owner changes, audit rewrites, and unauthenticated use', () => {
    expect(() => workflowTable('a', 'mcp_proposals').update({ user_id: 'b' })).toThrow('immutable');
    expect(() => workflowTable('a', 'mcp_audit_logs').update({ action: 'fake' })).toThrow('immutable');
    expect(() => workflowTable('', 'mcp_proposals')).toThrow('authenticated');
    expect(mocks.update).not.toHaveBeenCalled();
  });
});
