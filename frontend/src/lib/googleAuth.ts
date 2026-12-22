export function googleSignInOptions(origin: string) {
  return {
    provider: 'google' as const,
    options: {
      redirectTo: new URL('/auth/callback', origin).href,
      queryParams: { prompt: 'select_account' },
    },
  };
}

export function googleCallbackError(search: string, hash: string): string | null {
  const query = new URLSearchParams(search);
  const fragment = new URLSearchParams(hash.replace(/^#/, ''));
  const error = query.get('error') || fragment.get('error');
  if (error === 'access_denied') {
    return 'Bạn đã hủy hoặc chưa cấp quyền đăng nhập Google. Vui lòng thử lại.';
  }
  if (error || query.has('error_code') || fragment.has('error_code') || query.has('error_description') || fragment.has('error_description')) {
    return 'Không thể hoàn tất đăng nhập Google. Vui lòng thử lại.';
  }
  return null;
}
