import React, { useState } from 'react';
import type { User } from '@supabase/supabase-js';

function avatarUrl(user: User | null): string | null {
  const google = user?.identities?.find((identity) => identity.provider === 'google')?.identity_data;
  for (const value of [user?.user_metadata?.avatar_url, user?.user_metadata?.picture, google?.avatar_url, google?.picture]) {
    if (typeof value !== 'string' || !value.trim()) continue;
    try {
      const url = new URL(value.trim());
      if (url.protocol === 'https:') return url.href;
    } catch {
      // Missing or invalid profile pictures use the initials below.
    }
  }
  return null;
}

export function AccountAvatar({ user, initials, className }: { user: User | null; initials: string; className: string }) {
  const src = avatarUrl(user);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  return (
    <span aria-hidden="true" className={`rounded-full overflow-hidden shrink-0 bg-light-primary text-light-on-primary flex items-center justify-center ${className}`}>
      {src && src !== failedUrl ? (
        <img key={src} src={src} alt="" referrerPolicy="no-referrer" className="w-full h-full object-cover" onError={() => setFailedUrl(src)} />
      ) : initials}
    </span>
  );
}
