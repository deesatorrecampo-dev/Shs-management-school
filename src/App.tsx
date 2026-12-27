/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { SchoolProvider, useSchool } from './context/SchoolContext';
import { LoginView } from './components/LoginView';
import { AdminPortal } from './components/AdminPortal';
import { TeacherPortal } from './components/TeacherPortal';
import { AdviserPortal } from './components/AdviserPortal';
import { LearnerPortal } from './components/LearnerPortal';
import { ToastStack } from './components/Toast';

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
      <AppRouter />
      <ToastStack />
    </SchoolProvider>
  );
}
