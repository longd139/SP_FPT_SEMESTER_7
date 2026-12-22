import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AppShell } from './components/AppShell';
import { LoginPage } from './pages/LoginPage';
import { AuthCallbackPage } from './pages/AuthCallbackPage';
import { ForgotPasswordPage } from './pages/ForgotPasswordPage';
import { ResetPasswordPage } from './pages/ResetPasswordPage';
import { TodayPage } from './pages/TodayPage';
import { CoursesPage } from './pages/CoursesPage';
import { WeeklyPlanPage } from './pages/WeeklyPlanPage';
import { NoteEditorPage } from './pages/NoteEditorPage';
import { NotesJournalPage } from './pages/NotesJournalPage';
import { PracticePage } from './pages/PracticePage';
import { ChatGptConnectPage } from './pages/ChatGptConnectPage';

function RequireAuth({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-light-background font-body text-body-md text-light-on-surface-variant">
        Đang tải phiên đăng nhập...
      </div>
    );
  }
  if (!user) {
    return <Navigate to="/dang-nhap" replace />;
  }
  return <>{children}</>;
}

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/dang-nhap" element={<LoginPage />} />
          <Route path="/auth/callback" element={<AuthCallbackPage />} />
          <Route path="/quen-mat-khau" element={<ForgotPasswordPage />} />
          <Route path="/dat-lai-mat-khau" element={<ResetPasswordPage />} />

          <Route
            path="/"
            element={
              <RequireAuth>
                <AppShell />
              </RequireAuth>
            }
          >
            <Route index element={<TodayPage />} />
            <Route path="mon-hoc" element={<CoursesPage />} />
            <Route path="ke-hoach-tuan" element={<WeeklyPlanPage />} />
            <Route path="luyen-de" element={<PracticePage />} />
            <Route path="nhat-ky" element={<NotesJournalPage />} />
            <Route path="ghi-chu/:id" element={<NoteEditorPage />} />
            <Route path="ket-noi-chatgpt" element={<ChatGptConnectPage />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
