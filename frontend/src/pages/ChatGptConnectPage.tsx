import React, { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '../lib/api';
import type { McpAuditLog, McpProposal } from '../types/database';

interface McpStatusResponse {
  enabled: boolean;
  mode: string;
  chatgptWebConnected: boolean;
  endpoint: string;
  tools: { name: string; scope: string; description: string }[];
  proposals: McpProposal[];
  auditLogs: McpAuditLog[];
}

export function ChatGptConnectPage() {
  const [status, setStatus] = useState<McpStatusResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadStatus = useCallback(async () => {
    try {
      const data = await apiFetch<McpStatusResponse>('/api/mcp/status');
      setStatus(data);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể kiểm tra trạng thái MCP');
    }
  }, []);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  const handleProposal = async (id: string, action: 'approve' | 'reject') => {
    await apiFetch(`/api/mcp/proposals/${id}/${action}`, { method: 'POST' });
    await loadStatus();
  };

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-1 border-b border-light-outline-variant pb-5">
        <p className="font-mono text-mono-sm text-light-on-surface-variant">
          MCP riêng của ứng dụng FPT Kỳ 7
        </p>
        <h1 className="font-headline text-display-lg-mobile md:text-display-lg text-light-on-surface">
          Kết nối ChatGPT
        </h1>
      </header>

      {error && (
        <div className="p-4 rounded bg-light-error-container text-light-on-error-container text-body-sm">
          {error}
        </div>
      )}

      {status && (
        <>
          {/* Real Connection Status */}
          <section className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-6 flex flex-col gap-4">
            <h2 className="font-headline text-headline-md text-light-on-surface">Trạng thái kết nối</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 rounded bg-light-tertiary-container border border-light-tertiary/20">
                <span className="font-label text-label-md text-light-on-tertiary-container">
                  MCP Server Local
                </span>
                <p className="font-title text-title-md text-light-on-tertiary-container mt-1">
                  {status.enabled ? 'Đang hoạt động (Local)' : 'Đang tắt'}
                </p>
                <p className="font-mono text-mono-sm text-light-on-tertiary-container mt-1">
                  Endpoint: {status.endpoint}
                </p>
              </div>
              <div className="p-4 rounded bg-light-surface-container-low border border-light-outline-variant">
                <span className="font-label text-label-md text-light-on-surface-variant">
                  ChatGPT Web (Remote Connector)
                </span>
                <p className="font-title text-title-md text-light-on-surface mt-1">
                  {status.chatgptWebConnected ? 'Đã kết nối' : 'Chưa kết nối (Hoãn tới đợt deploy)'}
                </p>
                <p className="font-body text-body-sm text-light-on-surface-variant mt-1">
                  Bản local kiểm thử qua client MCP local; kết nối ChatGPT web thực hiện sau khi deploy Render.
                </p>
              </div>
            </div>
          </section>

          {/* Scope & Tools */}
          <section className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-6 flex flex-col gap-4">
            <h2 className="font-headline text-headline-md text-light-on-surface">Phạm vi kết nối</h2>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              ChatGPT chỉ đọc tiến độ và tạo <strong>bản đề xuất</strong>. Kế hoạch chỉ được ghi chính thức khi bạn bấm duyệt.
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {status.tools.map((t) => (
                <div
                  key={t.name}
                  className="p-3.5 rounded border border-light-outline-variant bg-light-surface-container-low/50 flex flex-col gap-1"
                >
                  <div className="flex items-center justify-between">
                    <code className="font-mono text-mono-md text-light-primary">{t.name}</code>
                    <span
                      className={`px-2 py-0.5 rounded font-label text-[11px] ${
                        t.scope === 'read'
                          ? 'bg-light-primary-container text-light-on-primary-container'
                          : 'bg-light-secondary-container text-light-on-secondary-container'
                      }`}
                    >
                      {t.scope === 'read' ? 'Đọc dữ liệu' : 'Đề xuất (Chờ duyệt)'}
                    </span>
                  </div>
                  <p className="font-body text-body-sm text-light-on-surface-variant">{t.description}</p>
                </div>
              ))}
            </div>
          </section>

          {/* Proposals */}
          <section className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-6 flex flex-col gap-4">
            <h2 className="font-headline text-headline-md text-light-on-surface">
              Đề xuất từ ChatGPT MCP ({status.proposals.length})
            </h2>
            {status.proposals.length === 0 ? (
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Chưa có đề xuất nào. Chạy <code className="font-mono">npm run mcp:test</code> ở backend để thử client MCP local.
              </p>
            ) : (
              <ul className="flex flex-col gap-3">
                {status.proposals.map((p) => (
                  <li
                    key={p.id}
                    className="p-4 rounded border border-light-outline-variant bg-light-surface-container-low flex flex-wrap items-center justify-between gap-3"
                  >
                    <div>
                      <span className="font-mono text-mono-sm text-light-secondary">
                        {p.proposal_type} · {p.status}
                      </span>
                      <p className="font-title text-title-md text-light-on-surface">{p.title}</p>
                      {p.summary && (
                        <p className="font-body text-body-sm text-light-on-surface-variant">{p.summary}</p>
                      )}
                    </div>
                    {p.status === 'pending' && (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleProposal(p.id, 'reject')}
                          className="px-3 py-1.5 rounded border border-light-outline-variant bg-white font-label text-label-md"
                        >
                          Từ chối
                        </button>
                        <button
                          type="button"
                          onClick={() => handleProposal(p.id, 'approve')}
                          className="px-3.5 py-1.5 rounded bg-light-primary text-light-on-primary font-label text-label-md"
                        >
                          Duyệt & áp dụng
                        </button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Audit Logs */}
          <section className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-6 flex flex-col gap-3">
            <h2 className="font-headline text-headline-md text-light-on-surface">
              Nhật ký thay đổi MCP ({status.auditLogs.length})
            </h2>
            {status.auditLogs.length === 0 ? (
              <p className="font-body text-body-sm text-light-on-surface-variant">Chưa có log.</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {status.auditLogs.map((log) => (
                  <li
                    key={log.id}
                    className="p-3 rounded border border-light-outline-variant text-body-sm flex flex-wrap justify-between gap-2"
                  >
                    <span>
                      <strong className="font-mono">{log.action}</strong> ({log.entity_type}) bởi{' '}
                      <code className="font-mono">{log.actor}</code>
                    </span>
                    <span className="font-mono text-mono-sm text-light-on-surface-variant">
                      {new Date(log.created_at).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}
