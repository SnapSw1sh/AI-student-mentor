import { Suspense, useMemo, useState } from 'react';
import { Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Header } from './Header';
import { useAuth } from '../features/auth/hooks/useAuth';
import { ChatProvider } from '../features/chat/context/ChatProvider';
import { PlannerProvider } from '../features/planner/context/PlannerProvider';
import { needsProfileCompletion } from '../features/profile/lib/profileCompletion';
import { useNotify } from '../shared/notifications/useNotify';
import { Button } from '../shared/ui/Button';
import { PageLoader } from '../shared/ui/PageLoader';
import styles from './AppLayout.module.css';

export function AppLayout() {
  const { bootstrapped, isAuthenticated, user } = useAuth();
  const { pathname } = useLocation();
  const [headerCollapsed, setHeaderCollapsed] = useState(false);
  // Мемоизация, чтобы переключение хедера не перерисовывало страницу, читающую контекст.
  const outletContext = useMemo(() => ({ setHeaderCollapsed }), []);
  const needsCompletion = needsProfileCompletion(user);

  if (bootstrapped && isAuthenticated && !user) return <ProfileLoadError />;
  if (needsCompletion && pathname !== '/profile') return <Navigate to="/profile" replace />;
  if (needsCompletion) {
    return (
      <main className={styles.main}>
        <Suspense fallback={<PageLoader />}>
          <Outlet context={outletContext} />
        </Suspense>
      </main>
    );
  }

  return (
    <div className={styles.shell}>
      <Header collapsed={headerCollapsed} />
      <main className={styles.main}>
        {/* Страницы ждут окончания начального refresh. Иначе их запросы на 401 запустят
            второй refresh параллельно, а бэк ротирует refresh-токен — второй со старой
            кукой выкинет пользователя из сессии. */}
        {bootstrapped && (
          <ChatProvider>
            <PlannerProvider key={user?.user_id ?? 'guest'} userId={user?.user_id}>
              {/* Разделы загружаются лениво (routes.jsx) — пока грузится, шапка остаётся на месте. */}
              <Suspense fallback={<PageLoader />}>
                <Outlet context={outletContext} />
              </Suspense>
            </PlannerProvider>
          </ChatProvider>
        )}
      </main>
    </div>
  );
}

function ProfileLoadError() {
  const { refreshProfile, logout } = useAuth();
  const notify = useNotify();
  const navigate = useNavigate();
  const [pending, setPending] = useState(false);

  const retry = async () => {
    setPending(true);
    try {
      await refreshProfile();
    } catch (error) {
      notify.error('Не удалось загрузить профиль', error);
    } finally {
      setPending(false);
    }
  };

  const signOut = async () => {
    setPending(true);
    try {
      await logout();
    } catch (error) {
      notify.error('Не удалось завершить сеанс на сервере', error);
    } finally {
      navigate('/login', { replace: true });
    }
  };

  return (
    <main className={styles.profileStatus}>
      <h1>Не удалось загрузить профиль</h1>
      <p>Повторите загрузку, чтобы продолжить работу.</p>
      <Button type="button" disabled={pending} onClick={retry}>{pending ? 'Подождите…' : 'Повторить'}</Button>
      <button type="button" disabled={pending} onClick={signOut}>Выйти</button>
    </main>
  );
}
