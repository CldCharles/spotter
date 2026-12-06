import type { ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router';
import { AccountPage } from './account/AccountPage';
import { PrivacyPage } from './account/PrivacyPage';
import { SignupPage } from './account/SignupPage';
import { useAuth } from './auth/AuthContext';
import { ExercisesProvider } from './exercises/ExercisesContext';
import { LoginPage } from './auth/LoginPage';
import { AppShell } from './components/AppShell';
import { BodyPage } from './body/BodyPage';
import { HomePage } from './home/HomePage';
import { ImportPage } from './import/ImportPage';
import { FeedbackPage } from './feedback/FeedbackPage';
import { ReviewPage } from './review/ReviewPage';
import { ProgramEditorPage } from './programs/ProgramEditorPage';
import { ProgramsPage } from './programs/ProgramsPage';
import { StatsPage } from './stats/StatsPage';
import { RestTimerProvider } from './workout/RestTimerContext';
import { WorkoutPage } from './workout/WorkoutPage';
import { WorkoutProvider } from './workout/WorkoutContext';

export function App() {
  const { state } = useAuth();
  if (state.status === 'loading') return null;

  return (
    <BrowserRouter>
      {state.status === 'signed-out' ? (
        <Routes>
          <Route path="inscription" element={<SignupPage />} />
          <Route path="confidentialite" element={<PublicPage><PrivacyPage /></PublicPage>} />
          <Route path="*" element={<LoginPage />} />
        </Routes>
      ) : (
        // Keyed by user: another account on the same phone starts from a clean state.
        <ExercisesProvider key={state.user.id} gym={state.user.gym}>
        <WorkoutProvider>
          <RestTimerProvider>
            <Routes>
              <Route element={<AppShell />}>
                <Route index element={<HomePage />} />
                <Route path="seance" element={<WorkoutPage />} />
                <Route path="programmes" element={<ProgramsPage />} />
                <Route path="programmes/nouveau" element={<ProgramEditorPage />} />
                <Route path="programmes/:id" element={<ProgramEditorPage />} />
                <Route path="stats" element={<StatsPage />} />
                <Route path="corps" element={<BodyPage />} />
                <Route path="compte" element={<AccountPage />} />
                <Route path="import" element={<ImportPage />} />
                <Route path="signaler" element={<FeedbackPage />} />
                <Route path="revue" element={<ReviewPage />} />
                <Route path="confidentialite" element={<PrivacyPage />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Route>
            </Routes>
          </RestTimerProvider>
        </WorkoutProvider>
        </ExercisesProvider>
      )}
    </BrowserRouter>
  );
}

/** Frame of the pages shown before signing in (no tab bar). */
function PublicPage({ children }: { children: ReactNode }) {
  return <main className="mx-auto max-w-lg px-4 pt-[max(1.5rem,env(safe-area-inset-top))] pb-12">{children}</main>;
}
