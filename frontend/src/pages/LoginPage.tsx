import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { googleSignInOptions } from '../lib/googleAuth';

export function LoginPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState(import.meta.env.DEV ? 'student-one@example.test' : '');
  const [password, setPassword] = useState(import.meta.env.DEV ? 'LocalDemoOnly-2027!' : '');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  const handleGoogleSignIn = async () => {
    setError(null);
    setGoogleLoading(true);
    try {
      const { error: googleError } = await supabase.auth.signInWithOAuth(googleSignInOptions(window.location.origin));
      if (googleError) throw googleError;
    } catch {
      setError('Không thể bắt đầu đăng nhập Google. Vui lòng thử lại sau.');
      setGoogleLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading || googleLoading) return;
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
    } catch {
      setError('Không thể kết nối để đăng nhập. Vui lòng thử lại.');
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

        <div className="flex flex-col gap-4">
          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={loading || googleLoading}
            className="w-full flex items-center justify-center gap-3 rounded border border-light-outline-variant bg-light-surface-container-lowest px-4 py-3 font-label text-label-lg text-light-on-surface hover:bg-light-surface-container-low disabled:opacity-60 transition-colors"
          >
            <svg aria-hidden="true" width="20" height="20" viewBox="0 0 48 48">
              <path fill="#4285F4" d="M43.6 24.5c0-1.5-.1-2.9-.4-4.3H24v8.1h11a9.4 9.4 0 0 1-4.1 6.2v5.2h6.7c3.9-3.6 6-8.9 6-15.2Z" />
              <path fill="#34A853" d="M24 44c5.5 0 10.1-1.8 13.5-4.9l-6.7-5.2c-1.8 1.2-4.1 1.9-6.8 1.9-5.3 0-9.8-3.6-11.4-8.4H5.7v5.4A20.4 20.4 0 0 0 24 44Z" />
              <path fill="#FBBC05" d="M12.6 27.4a12.2 12.2 0 0 1 0-7.8v-5.4H5.7a20 20 0 0 0 0 18.6l6.9-5.4Z" />
              <path fill="#EA4335" d="M24 11.2c3 0 5.7 1 7.8 3l5.9-5.9A19.6 19.6 0 0 0 24 3 20.4 20.4 0 0 0 5.7 14.2l6.9 5.4A12 12 0 0 1 24 11.2Z" />
            </svg>
            {googleLoading ? 'Đang chuyển đến Google...' : 'Tiếp tục với Google'}
          </button>
          <div className="flex items-center gap-3 text-light-on-surface-variant font-body text-body-sm">
            <span className="flex-1 border-t border-light-outline-variant" />
            <span>hoặc dùng email</span>
            <span className="flex-1 border-t border-light-outline-variant" />
          </div>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <label className="flex flex-col gap-1.5">
            <span className="font-label text-label-lg text-light-on-surface">Email</span>
            <input
              type="email"
              autoComplete="email"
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
                autoComplete="current-password"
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
            disabled={loading || googleLoading}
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
