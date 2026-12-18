import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const { error: resetErr } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/dat-lai-mat-khau`,
      });
      if (resetErr) {
        setError(resetErr.message);
        return;
      }
      setSent(true);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 md:p-page-margin bg-light-background">
      <main className="w-full max-w-md rounded-xl border border-light-outline-variant bg-light-surface-container-lowest p-8 flex flex-col gap-6">
        <header className="flex flex-col gap-1.5">
          <span className="font-mono text-mono-sm text-light-secondary font-medium">FPT Kỳ 7</span>
          <h1 className="font-headline text-headline-lg text-light-on-surface">Quên mật khẩu</h1>
          <p className="font-body text-body-md text-light-on-surface-variant">
            Nhập email bạn dùng để đăng nhập, Supabase local sẽ gửi liên kết đặt lại mật khẩu (xem trong Mailpit{' '}
            <code className="font-mono text-mono-sm">http://127.0.0.1:54324</code>).
          </p>
        </header>

        {sent && (
          <div className="rounded bg-light-tertiary-container border border-light-outline-variant p-3.5 flex items-start gap-2.5 text-light-on-tertiary-container">
            <span className="material-symbols-outlined text-[20px] mt-0.5">check_circle</span>
            <span className="font-body text-body-sm">
              Đã gửi liên kết đặt lại mật khẩu đến <strong>{email}</strong>. Hãy mở Mailpit local để bấm liên kết.
            </span>
          </div>
        )}

        {error && (
          <div className="rounded bg-light-error-container p-3.5 text-light-on-error-container font-body text-body-sm">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="flex flex-col gap-5">
          <label className="flex flex-col gap-1.5">
            <span className="font-label text-label-lg text-light-on-surface">Email</span>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Nhập email của bạn"
              className="w-full rounded bg-light-surface-container-lowest border border-light-outline-variant px-3.5 py-2.5 font-body text-body-md text-light-on-surface focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none"
            />
          </label>

          <button
            type="submit"
            disabled={sent || loading}
            className="w-full py-3 rounded bg-light-secondary text-light-on-secondary font-label text-label-lg hover:opacity-90 disabled:opacity-60"
          >
            {sent ? 'Đã gửi liên kết' : loading ? 'Đang gửi...' : 'Gửi liên kết đặt lại'}
          </button>
        </form>

        <footer className="pt-4 border-t border-light-outline-variant text-center">
          <Link
            to="/dang-nhap"
            className="inline-flex items-center gap-1.5 font-label text-label-lg text-light-primary hover:underline"
          >
            <span className="material-symbols-outlined text-[18px]">arrow_back</span>
            <span>Quay lại đăng nhập</span>
          </Link>
        </footer>
      </main>
    </div>
  );
}
