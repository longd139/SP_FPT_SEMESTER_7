import React, { useEffect, useId, useRef, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const NAV_ITEMS = [
  { to: '/', label: 'Hôm nay', icon: 'today', end: true },
  { to: '/mon-hoc', label: 'Môn học', icon: 'menu_book', end: false },
  { to: '/ke-hoach-tuan', label: 'Kế hoạch tuần', icon: 'calendar_view_week', end: false },
  { to: '/luyen-de', label: 'Luyện đề', icon: 'quiz', end: false },
  { to: '/nhat-ky', label: 'Nhật ký học', icon: 'edit_note', end: false },
  { to: '/ket-noi-chatgpt', label: 'Kết nối ChatGPT', icon: 'link', end: false, hasStatusDot: true },
];

export function AppShell() {
  const { user, profile, signOut } = useAuth();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const dialogTitleId = useId();
  const popoverId = useId();

  const displayName = profile?.full_name || user?.email?.split('@')[0] || 'Sinh viên FPT';
  const initials = displayName
    .split(' ')
    .filter(Boolean)
    .slice(-2)
    .map((p) => p[0]?.toUpperCase())
    .join('') || 'SV';

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (!target.closest('[data-account-menu-root]')) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('click', onDocClick);
    return () => document.removeEventListener('click', onDocClick);
  }, []);

  const handleSignOut = async () => {
    setMenuOpen(false);
    await signOut();
    navigate('/dang-nhap');
  };

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-light-background text-light-on-surface">
      {/* Mobile Top Header */}
      <header className="md:hidden flex items-center justify-between px-4 py-3 border-b border-light-outline-variant bg-light-surface-container-low sticky top-0 z-20">
        <div className="flex flex-col">
          <span className="font-headline text-title-md text-light-primary">FPT Kỳ 7</span>
          <span className="font-body text-body-sm text-light-on-surface-variant">
            {profile?.major || 'Kỹ thuật phần mềm'}
          </span>
        </div>
        <button
          type="button"
          onClick={() => dialogRef.current?.showModal()}
          className="flex items-center gap-2 px-2.5 py-1.5 rounded-md border border-light-outline-variant bg-light-surface-container-lowest"
        >
          <span className="w-7 h-7 rounded-full bg-light-primary text-light-on-primary font-label text-label-md flex items-center justify-center">
            {initials}
          </span>
          <span className="font-label text-label-md text-light-on-surface max-w-[120px] truncate">
            {displayName}
          </span>
        </button>
      </header>

      {/* Desktop Sidebar */}
      <aside className="hidden md:flex w-60 shrink-0 border-r border-light-outline-variant bg-light-surface-container-low min-h-screen flex-col justify-between p-6 sticky top-0 h-screen">
        <div className="flex flex-col gap-8">
          <header className="flex flex-col gap-1">
            <span className="font-headline text-headline-md text-light-primary">FPT Kỳ 7</span>
            <span className="font-body text-body-sm text-light-on-surface-variant">
              {profile?.major || 'Kỹ thuật phần mềm'}
            </span>
          </header>

          <nav aria-label="Điều hướng chính" className="flex flex-col gap-1.5">
            {NAV_ITEMS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `flex items-center justify-between px-3 py-2.5 rounded font-label text-label-lg transition-colors duration-state-change ${
                    isActive
                      ? 'bg-light-primary-container text-light-on-primary-container'
                      : 'text-light-on-surface-variant hover:bg-light-surface-container hover:text-light-on-surface'
                  }`
                }
              >
                <span className="flex items-center gap-3">
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                    {item.icon}
                  </span>
                  <span>{item.label}</span>
                </span>
                {item.hasStatusDot && (
                  <span
                    className="w-2 h-2 rounded-full bg-light-tertiary shrink-0"
                    title="MCP Local sẵn sàng"
                  />
                )}
              </NavLink>
            ))}
          </nav>
        </div>

        {/* Bottom Account Row */}
        <div className="pt-4 border-t border-light-outline-variant relative" data-account-menu-root>
          {menuOpen && (
            <div
              id={popoverId}
              role="menu"
              aria-label="Menu tài khoản"
              className="absolute bottom-full left-0 mb-2 w-64 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant shadow-lg z-30"
            >
              <div className="p-3.5 border-b border-light-outline-variant flex items-center gap-3">
                <span className="w-9 h-9 rounded-full bg-light-primary text-light-on-primary font-label text-label-md flex items-center justify-center shrink-0">
                  {initials}
                </span>
                <div className="min-w-0 flex flex-col">
                  <span className="font-label text-label-lg text-light-on-surface truncate">
                    {displayName}
                  </span>
                  <span className="font-body text-body-sm text-light-on-surface-variant truncate">
                    {user?.email}
                  </span>
                </div>
              </div>
              <div className="p-1.5 flex flex-col gap-0.5">
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    dialogRef.current?.showModal();
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded text-left font-label text-label-md text-light-on-surface hover:bg-light-surface-container-low transition-colors duration-state-change"
                >
                  <span className="material-symbols-outlined text-[18px] text-light-on-surface-variant" aria-hidden="true">
                    person
                  </span>
                  <span>Xem chi tiết tài khoản</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={handleSignOut}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded text-left font-label text-label-md text-light-error hover:bg-light-error-container/40 transition-colors duration-state-change"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    logout
                  </span>
                  <span>Đăng xuất</span>
                </button>
              </div>
            </div>
          )}

          <button
            type="button"
            aria-expanded={menuOpen}
            aria-controls={popoverId}
            onClick={() => setMenuOpen((v) => !v)}
            className="w-full flex items-center justify-between gap-1.5 px-1.5 py-2 rounded-md hover:bg-light-surface-container text-left transition-colors duration-state-change"
          >
            <span className="flex items-center gap-2 min-w-0">
              <span className="w-8 h-8 rounded-full bg-light-primary text-light-on-primary font-label text-label-md flex items-center justify-center shrink-0">
                {initials}
              </span>
              <span className="min-w-0 flex flex-col">
                <span className="font-label text-label-lg text-light-on-surface truncate">
                  {displayName}
                </span>
                <span className="font-body text-body-sm text-light-on-surface-variant">
                  Tài khoản của tôi
                </span>
              </span>
            </span>
            <span className="material-symbols-outlined text-[18px] text-light-on-surface-variant shrink-0" aria-hidden="true">
              {menuOpen ? 'expand_more' : 'expand_less'}
            </span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 min-w-0 p-4 md:p-page-margin pb-24 md:pb-page-margin">
        <div className="w-full">
          <Outlet />
        </div>
      </main>

      {/* Mobile Bottom Nav */}
      <nav
        aria-label="Điều hướng di động"
        className="md:hidden fixed bottom-0 inset-x-0 z-20 bg-light-surface-container-lowest border-t border-light-outline-variant flex items-center justify-around py-1.5 px-1"
      >
        {NAV_ITEMS.slice(0, 5).map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            className={({ isActive }) =>
              `flex flex-col items-center gap-0.5 px-2 py-1 rounded font-label text-[11px] ${
                isActive ? 'text-light-primary font-semibold' : 'text-light-on-surface-variant'
              }`
            }
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              {item.icon}
            </span>
            <span className="truncate max-w-[64px]">{item.label}</span>
          </NavLink>
        ))}
      </nav>

      {/* Native Accessible Account Detail Dialog */}
      <dialog
        ref={dialogRef}
        aria-labelledby={dialogTitleId}
        className="rounded-xl border border-light-outline-variant bg-light-surface-container-lowest p-0 w-full max-w-md shadow-xl"
      >
        <div className="p-6 flex flex-col gap-5">
          <header className="flex items-center justify-between border-b border-light-outline-variant pb-4">
            <h1 id={dialogTitleId} className="font-headline text-headline-md text-light-on-surface">
              Chi tiết tài khoản
            </h1>
            <button
              type="button"
              onClick={() => dialogRef.current?.close()}
              aria-label="Đóng"
              className="w-8 h-8 rounded border border-light-outline-variant flex items-center justify-center text-light-on-surface hover:bg-light-surface-container-low"
            >
              <span className="material-symbols-outlined text-[18px]">close</span>
            </button>
          </header>

          <div className="flex items-center gap-3.5">
            <span className="w-12 h-12 rounded-full bg-light-primary text-light-on-primary font-headline text-title-md flex items-center justify-center">
              {initials}
            </span>
            <div className="flex flex-col">
              <span className="font-title text-title-md text-light-on-surface">{displayName}</span>
              <span className="font-body text-body-sm text-light-on-surface-variant">{user?.email}</span>
            </div>
          </div>

          <dl className="grid grid-cols-2 gap-3 rounded-lg bg-light-surface-container-low border border-light-outline-variant p-4 text-body-sm">
            <div>
              <dt className="text-light-on-surface-variant">MSSV</dt>
              <dd className="font-mono font-medium text-light-on-surface">
                {profile?.student_code || '—'}
              </dd>
            </div>
            <div>
              <dt className="text-light-on-surface-variant">Học kỳ</dt>
              <dd className="font-medium text-light-on-surface">{profile?.semester || 'Kỳ 7'}</dd>
            </div>
            <div>
              <dt className="text-light-on-surface-variant">Chuyên ngành</dt>
              <dd className="font-medium text-light-on-surface">
                {profile?.major || 'Kỹ thuật phần mềm'}
              </dd>
            </div>
            <div>
              <dt className="text-light-on-surface-variant">Múi giờ</dt>
              <dd className="font-mono text-light-on-surface">Asia/Ho_Chi_Minh</dd>
            </div>
          </dl>

          <div className="flex items-center justify-between gap-3 pt-2 border-t border-light-outline-variant">
            <button
              type="button"
              onClick={() => {
                dialogRef.current?.close();
                navigate('/dat-lai-mat-khau');
              }}
              className="px-3.5 py-2 rounded border border-light-outline-variant text-light-primary font-label text-label-md hover:bg-light-surface-container-low"
            >
              Đổi mật khẩu
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  dialogRef.current?.close();
                  handleSignOut();
                }}
                className="px-3.5 py-2 rounded border border-light-error/30 text-light-error font-label text-label-md hover:bg-light-error-container/30"
              >
                Đăng xuất
              </button>
              <button
                type="button"
                autoFocus
                onClick={() => dialogRef.current?.close()}
                className="px-4 py-2 rounded bg-light-primary text-light-on-primary font-label text-label-md"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      </dialog>
    </div>
  );
}
