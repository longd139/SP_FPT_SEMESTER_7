import type { Request, Response, NextFunction } from 'express';
import type { SupabaseClient, User } from '@supabase/supabase-js';
import { createUserClient } from '../lib/supabase.js';

export interface AuthenticatedRequest extends Request {
  user?: User;
  accessToken?: string;
  supabase?: SupabaseClient;
}

export async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Thiếu Bearer token xác thực.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  const supabase = createUserClient(token);
  const { data, error } = await supabase.auth.getUser();

  if (error || !data.user) {
    res.status(401).json({ error: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.' });
    return;
  }

  req.user = data.user;
  req.accessToken = token;
  req.supabase = supabase;
  next();
}
