import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';

export function ResetPasswordPage() {
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    if (password.length < 6) {
      setError('Mật khẩu mới cần ít nhất 6 ký tự.');
      return;
    }
    if (password !== confirm) {
      setError('Mật khẩu xác nhận chưa khớp.');
      return;
    }
    setLoading(true);
    try {
      const { error: updErr } = await supabase.auth.updateUser({ password });
      if (updErr) {
        setError(updErr.message);
        return;
      }
      setMessage('Đã cập nhật mật khẩu thành công.');
      setTimeout(() => navigate('/'), 1000);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 md:p-page-margin bg-light-background">
      <main className="w-full max-w-md rounded-xl border border-light-outline-variant bg-light-surface-container-lowest p-8 flex flex-col gap-6">
        <header className="flex flex-col gap-1.5">
          <span className="font-mono text-mono-sm text-light-secondary font-medium">FPT Kỳ 7</span>
          <h1 className="font-headline text-headline-lg text-light-on-surface">Đặt lại mật khẩu</h1>
          <p className="font-body text-body-md text-light-on-surface-variant">
            Nhập mật khẩu mới cho tài khoản local của bạn.
          </p>
        </header>

        {message && (
          <div className="rounded bg-light-tertiary-container p-3.5 text-light-on-tertiary-container font-body text-body-sm">
            {message}
          </div>
        )}
        {error && (
          <div className="rounded bg-light-error-container p-3.5 text-light-on-error-container font-body text-body-sm">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <label className="flex flex-col gap-1.5">
            <span className="font-label text-label-lg text-light-on-surface">Mật khẩu mới</span>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded bg-light-surface-container-lowest border border-light-outline-variant px-3.5 py-2.5 font-body text-body-md"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="font-label text-label-lg text-light-on-surface">Xác nhận mật khẩu</span>
            <input
              type="password"
              required
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              className="w-full rounded bg-light-surface-container-lowest border border-light-outline-variant px-3.5 py-2.5 font-body text-body-md"
            />
          </label>
          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:opacity-90"
          >
            {loading ? 'Đang lưu...' : 'Lưu mật khẩu mới'}
          </button>
        </form>

        <footer className="pt-4 border-t border-light-outline-variant text-center">
          <Link to="/" className="font-label text-label-md text-light-primary hover:underline">
            Quay lại trang chính
          </Link>
        </footer>
      </main>
    </div>
  );
}
