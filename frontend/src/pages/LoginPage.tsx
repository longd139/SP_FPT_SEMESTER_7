import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';

export function LoginPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState(import.meta.env.DEV ? 'student-one@example.test' : '');
  const [password, setPassword] = useState(import.meta.env.DEV ? 'LocalDemoOnly-2027!' : '');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (signInError) {
        setError('Email hoặc mật khẩu chưa đúng. Vui lòng kiểm tra lại.');
        return;
      }
      navigate('/');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 md:p-page-margin bg-light-background">
      <main className="w-full max-w-md rounded-xl border border-light-outline-variant bg-light-surface-container-lowest p-8 flex flex-col gap-6">
        <header className="flex flex-col gap-1.5">
          <span className="font-mono text-mono-sm text-light-secondary font-medium">FPT Kỳ 7</span>
          <h1 className="font-headline text-headline-lg text-light-on-surface">Đăng nhập</h1>
          <p className="font-body text-body-md text-light-on-surface-variant">
            Mỗi buổi biết cần hoàn thành đầu ra nào, lưu kết quả đã làm và đồng bộ kế hoạch học tập.
          </p>
        </header>

        {error && (
          <div
            role="alert"
            className="rounded bg-light-error-container border border-light-error/30 p-3.5 text-light-on-error-container font-body text-body-sm"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <label className="flex flex-col gap-1.5">
            <span className="font-label text-label-lg text-light-on-surface">Email</span>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@fpt.edu.vn"
              className="w-full rounded bg-light-surface-container-lowest border border-light-outline-variant px-3.5 py-2.5 font-body text-body-md text-light-on-surface focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none"
            />
          </label>

          <label className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <span className="font-label text-label-lg text-light-on-surface">Mật khẩu</span>
              <Link
                to="/quen-mat-khau"
                className="font-label text-label-md text-light-primary hover:underline"
              >
                Quên mật khẩu?
              </Link>
            </div>
            <div className="relative flex items-center">
              <input
                type={showPassword ? 'text' : 'password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded bg-light-surface-container-lowest border border-light-outline-variant pl-3.5 pr-10 py-2.5 font-body text-body-md text-light-on-surface focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                className="absolute right-2.5 text-light-on-surface-variant hover:text-light-on-surface"
              >
                <span className="material-symbols-outlined text-[20px]">
                  {showPassword ? 'visibility_off' : 'visibility'}
                </span>
              </button>
            </div>
          </label>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 rounded bg-light-secondary text-light-on-secondary font-label text-label-lg hover:opacity-90 disabled:opacity-60 transition-opacity"
          >
            {loading ? 'Đang đăng nhập...' : 'Đăng nhập'}
          </button>
        </form>

        {import.meta.env.DEV && (
        <div className="pt-4 border-t border-light-outline-variant flex flex-col gap-2">
          <span className="font-label text-label-md text-light-on-surface-variant">
            Tài khoản local mẫu (Supabase Auth):
          </span>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                setEmail('student-one@example.test');
                setPassword('LocalDemoOnly-2027!');
              }}
              className="px-2.5 py-1.5 rounded border border-light-outline-variant bg-light-surface-container-low font-mono text-mono-sm text-light-primary hover:bg-light-primary-container"
            >
              Tài khoản 1 (Sinh viên mẫu 1)
            </button>
            <button
              type="button"
              onClick={() => {
                setEmail('student-two@example.test');
                setPassword('LocalDemoOnly-2027!');
              }}
              className="px-2.5 py-1.5 rounded border border-light-outline-variant bg-light-surface-container-low font-mono text-mono-sm text-light-primary hover:bg-light-primary-container"
            >
              Tài khoản 2 (Sinh viên mẫu 2)
            </button>
          </div>
        </div>
        )}
      </main>
    </div>
  );
}
