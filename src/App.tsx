/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { SchoolProvider, useSchool } from './context/SchoolContext';
import { LoginView } from './components/LoginView';
import { ToastStack } from './components/Toast';

// Each portal is downloaded only when that kind of user signs in
const AdminPortal = React.lazy(() => import('./components/AdminPortal').then((m) => ({ default: m.AdminPortal })));
const TeacherPortal = React.lazy(() => import('./components/TeacherPortal').then((m) => ({ default: m.TeacherPortal })));
const AdviserPortal = React.lazy(() => import('./components/AdviserPortal').then((m) => ({ default: m.AdviserPortal })));
const LearnerPortal = React.lazy(() => import('./components/LearnerPortal').then((m) => ({ default: m.LearnerPortal })));

const AppRouter: React.FC = () => {
  const { session, state } = useSchool();

  if (!session) {
    return <LoginView />;
  }

  switch (session.role) {
    case 'admin':
      return <AdminPortal />;
    case 'teacher':
      return <TeacherPortal teacherId={session.userId} />;
    case 'adviser':
      // Coordinators and grade leaders need the Teacher Portal, which holds their modules.
      return state.teachers.some((t) => t.id === session.userId && (t.isShsCoordinator || t.gradeLeaderLevel))
        ? <TeacherPortal teacherId={session.userId} />
        : <AdviserPortal teacherId={session.userId} />;
    case 'learner':
      return (
        <LearnerPortal
          learnerId={session.userId}
          audience={session.portalAudience ?? 'student'}
        />
      );
    default:
      return <LoginView />;
  }
};

export default function App() {
  return (
    <SchoolProvider>
      <React.Suspense fallback={<div className="p-8 text-center text-sm font-bold text-[#5a6a86]">Loading…</div>}>
        <AppRouter />
      </React.Suspense>
      <ToastStack />
    </SchoolProvider>
  );
}
