import { NavLink, Outlet } from 'react-router';
import { ChartColumn, Dumbbell, House, PersonStanding, Timer } from 'lucide-react';
import { useWorkout } from '../workout/WorkoutContext';
import { DemoBanner } from '../demo/DemoBanner';
import { useTrackScreen } from '../feedback/lastScreen';

// Screen frame: content on top, tab bar at the bottom within thumb reach.
// The "Séance" tab appears only while a workout is in progress.

export function AppShell() {
  const { workout } = useWorkout();
  useTrackScreen();
  const tabs = [
    { to: '/', label: 'Accueil', icon: House },
    ...(workout ? [{ to: '/seance', label: 'Séance', icon: Timer }] : []),
    { to: '/programmes', label: 'Programmes', icon: Dumbbell },
    { to: '/stats', label: 'Stats', icon: ChartColumn },
    { to: '/corps', label: 'Corps', icon: PersonStanding },
  ];

  return (
    <div className="mx-auto flex min-h-dvh max-w-lg flex-col">
      <DemoBanner />
      <main className="flex-1 px-4 pt-[max(1.5rem,env(safe-area-inset-top))] pb-40">
        <Outlet />
      </main>
      <nav className="fixed inset-x-0 bottom-0 border-t border-line bg-bg/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
        <ul className="mx-auto flex max-w-lg">
          {tabs.map(({ to, label, icon: Icon }) => (
            <li key={to} className="flex-1">
              <NavLink
                to={to}
                end={to === '/'}
                className={({ isActive }) => `flex min-h-16 flex-col items-center justify-center gap-1 text-xs ${isActive ? 'text-accent' : 'text-muted'}`}
              >
                <Icon size={22} aria-hidden />
                {label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
