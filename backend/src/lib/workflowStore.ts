import { createAdminClient } from './supabase.js';

type WorkflowTable = 'mcp_audit_logs' | 'mcp_proposals' | 'deadline_plan_drafts';

// Only call after authentication. The elevated client never escapes this module;
// inserts fix the owner and every update includes the verified user's UID.
export function workflowTable(userId: string, table: WorkflowTable) {
  if (!userId) throw new Error('An authenticated user is required.');
  const client = createAdminClient();
  return {
    insert(values: Record<string, unknown>) {
      if (values.user_id !== undefined && values.user_id !== userId) {
        throw new Error('Workflow owner mismatch.');
      }
      return client.from(table).insert({ ...values, user_id: userId });
    },
    update(values: Record<string, unknown>) {
      if ('user_id' in values || table === 'mcp_audit_logs') {
        throw new Error('Workflow ownership and audit logs are immutable.');
      }
      return client.from(table).update(values).eq('user_id', userId);
    },
  };
}
