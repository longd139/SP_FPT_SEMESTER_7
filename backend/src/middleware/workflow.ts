import type { Request, Response, NextFunction } from 'express';
import { getSupabaseConfig } from '../lib/supabase.js';

export function requireWorkflowStorage(_req: Request, res: Response, next: NextFunction) {
  if (!getSupabaseConfig().serviceRoleKey) {
    res.status(503).json({ error: 'Backend chưa cấu hình SUPABASE_SERVICE_ROLE_KEY.' });
    return;
  }
  next();
}
