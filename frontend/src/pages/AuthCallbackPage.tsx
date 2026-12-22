import React, { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { googleCallbackError } from '../lib/googleAuth';

export function AuthCallbackPage() {
  const { user, loading } = useAuth();
  const [providerError] = useState(() => googleCallbackError(window.location.search, window.location.hash));
  if (!providerError && !loading && user) return <Navigate to="/" replace />;
  const error = providerError || (!loading && !user ? 'Không tìm thấy phiên đăng nhập. Vui lòng đăng nhập lại.' : null);

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-light-background">
      <main className="w-full max-w-md rounded-xl border border-light-outline-variant bg-light-surface-container-lowest p-8 flex flex-col gap-4">
        <h1 className="font-headline text-headline-lg text-light-on-surface">Đăng nhập Google</h1>
        {error ? (
          <>
            <p role="alert" className="font-body text-body-md text-light-error">{error}</p>
            <Link replace to="/dang-nhap" className="font-label text-label-lg text-light-primary hover:underline">Quay lại đăng nhập</Link>
          </>
        ) : (
          <p role="status" className="font-body text-body-md text-light-on-surface-variant">Đang hoàn tất đăng nhập...</p>
        )}
      </main>
    </div>
  );
}
