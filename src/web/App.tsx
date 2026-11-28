import { BrowserRouter, Navigate, Route, Routes } from 'react-router';
import { useAuth } from './auth/AuthContext';
import { LoginPage } from './auth/LoginPage';
import { AppShell } from './components/AppShell';
import { BodyPage } from './body/BodyPage';
import { HomePage } from './home/HomePage';
import { ProgramEditorPage } from './programs/ProgramEditorPage';
import { ProgramsPage } from './programs/ProgramsPage';
import { StatsPage } from './stats/StatsPage';
import { RestTimerProvider } from './workout/RestTimerContext';
import { WorkoutPage } from './workout/WorkoutPage';
import { WorkoutProvider } from './workout/WorkoutContext';

export function App() {
  const { state } = useAuth();
  if (state.status === 'loading') return null;
  if (state.status === 'signed-out') return <LoginPage />;

  return (
    <WorkoutProvider>
      <RestTimerProvider>
        <BrowserRouter>
          <Routes>
            <Route element={<AppShell />}>
              <Route index element={<HomePage />} />
              <Route path="seance" element={<WorkoutPage />} />
              <Route path="programmes" element={<ProgramsPage />} />
              <Route path="programmes/nouveau" element={<ProgramEditorPage />} />
              <Route path="programmes/:id" element={<ProgramEditorPage />} />
              <Route path="stats" element={<StatsPage />} />
              <Route path="corps" element={<BodyPage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
          </Routes>
        </BrowserRouter>
      </RestTimerProvider>
    </WorkoutProvider>
  );
}
