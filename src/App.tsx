import { useEffect, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { CreateTestView } from './components/CreateTestView';
import { ClassMapView } from './components/ClassMapView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ShareTestView } from './components/ShareTestView';
import { StudentDetailView } from './components/StudentDetailView';
import { StudentTestFlow } from './components/StudentTestFlow';
import { TeacherAuthView } from './components/TeacherAuthView';
import { TeacherDashboard } from './components/TeacherDashboard';
import { buildSampleClassData } from './lib/adaptive';
import {
  DEMO_TEACHER_NAME,
  DEMO_TEACHER_UID,
  DemoWorkspaceState,
  createInitialDemoWorkspace,
} from './lib/demoData';
import { auth } from './lib/firebase';
import {
  subscribeTeacherAttempts,
  subscribeTeacherTests,
} from './lib/firestoreService';
import { AttemptDoc, ResponseDoc, TOPICS, TestDoc } from './types/classmap';

const DEMO_SESSION_KEY = 'classmap_demo_mode';

type Route =
  | { name: 'dashboard' }
  | { name: 'create' }
  | { name: 'share'; testId: string }
  | { name: 'map'; testId: string }
  | { name: 'detail'; testId: string; attemptId: string }
  | { name: 'student'; shareCode: string };

function parseHash(): Route {
  const raw = window.location.hash.replace(/^#/, '');
  const path = (raw.startsWith('/') ? raw : `/${raw}`).split('?')[0];
  const parts = path.split('/').filter(Boolean);

  if (parts[0] === 't' && parts[1]) {
    return { name: 'student', shareCode: parts[1] };
  }
  if (parts[0] === 'create') {
    return { name: 'create' };
  }
  if (parts[0] === 'share' && parts[1]) {
    return { name: 'share', testId: parts[1] };
  }
  if (parts[0] === 'map' && parts[1] && parts[2]) {
    return { name: 'detail', testId: parts[1], attemptId: parts[2] };
  }
  if (parts[0] === 'map' && parts[1]) {
    return { name: 'map', testId: parts[1] };
  }
  return { name: 'dashboard' };
}

function navigate(hashPath: string) {
  window.location.hash = hashPath;
}

function generateDemoShareCode(): string {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

function MainApp() {
  const [route, setRoute] = useState<Route>(() => parseHash());
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [demoMode, setDemoMode] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem(DEMO_SESSION_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [demoWorkspace, setDemoWorkspace] = useState<DemoWorkspaceState>(() =>
    createInitialDemoWorkspace(),
  );

  const [tests, setTests] = useState<TestDoc[]>([]);
  const [attempts, setAttempts] = useState<AttemptDoc[]>([]);
  const [dataLoading, setDataLoading] = useState(true);
  const [dataError, setDataError] = useState<string | null>(null);

  useEffect(() => {
    const onHashChange = () => {
      setRoute(parseHash());
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  const isTeacher = Boolean(user && !user.isAnonymous);

  useEffect(() => {
    if (demoMode || !authReady || !isTeacher || !user || route.name === 'student') {
      setDataLoading(false);
      return;
    }

    setDataLoading(true);
    setDataError(null);

    let testsLoaded = false;
    let attemptsLoaded = false;

    const checkLoaded = () => {
      if (testsLoaded && attemptsLoaded) {
        setDataLoading(false);
      }
    };

    const unsubTests = subscribeTeacherTests(
      user.uid,
      (loadedTests) => {
        setTests(loadedTests);
        testsLoaded = true;
        checkLoaded();
      },
      (err) => {
        setDataError(err.message || 'Could not load your tests.');
        setDataLoading(false);
      },
    );

    const unsubAttempts = subscribeTeacherAttempts(
      user.uid,
      (loadedAttempts) => {
        setAttempts(loadedAttempts);
        attemptsLoaded = true;
        checkLoaded();
      },
      (err) => {
        setDataError(err.message || 'Could not load attempts.');
        setDataLoading(false);
      },
    );

    return () => {
      unsubTests();
      unsubAttempts();
    };
  }, [demoMode, authReady, isTeacher, user, route.name]);

  const enterDemoMode = () => {
    try {
      sessionStorage.setItem(DEMO_SESSION_KEY, 'true');
    } catch {
      // Ignore storage errors
    }
    setDemoWorkspace(createInitialDemoWorkspace());
    setDemoMode(true);
    if (window.location.hash === '' || window.location.hash === '#/') {
      navigate('/dashboard');
    }
  };

  const exitDemoMode = () => {
    try {
      sessionStorage.removeItem(DEMO_SESSION_KEY);
    } catch {
      // Ignore storage errors
    }
    setDemoMode(false);
    navigate('/dashboard');
  };

  const handleDemoCreateTest = (name: string, classSubject: string): TestDoc => {
    const newTest: TestDoc = {
      id: `demo-test-${Date.now()}`,
      teacherId: DEMO_TEACHER_UID,
      name: name.trim().slice(0, 80),
      classSubject: classSubject.trim().slice(0, 80) || 'Class 8, Maths',
      topics: [...TOPICS],
      shareCode: generateDemoShareCode(),
      createdAt: new Date(),
    };
    setDemoWorkspace((prev) => ({
      ...prev,
      tests: [newTest, ...prev.tests],
    }));
    return newTest;
  };

  const handleDemoLoadSample = (testId: string) => {
    setDemoWorkspace((prev) => {
      const alreadyHasSample = prev.attempts.some(
        (a) => a.testId === testId && a.isSample,
      );
      if (alreadyHasSample) return prev;

      const generated = buildSampleClassData();
      const addedAttempts: AttemptDoc[] = [];
      const addedResponses: Record<string, ResponseDoc[]> = {};

      generated.forEach((item, idx) => {
        const attemptId = `demo-sample-${testId}-${idx + 1}`;
        addedAttempts.push({
          id: attemptId,
          testId,
          teacherId: DEMO_TEACHER_UID,
          studentUid: DEMO_TEACHER_UID,
          studentName: item.studentName,
          status: 'finished',
          startedAt: new Date(),
          finishedAt: new Date(),
          topicScores: item.topicScores,
          totalPoints: item.totalPoints,
          isSample: true,
        });
        addedResponses[attemptId] = item.responses.map((r) => ({
          ...r,
          id: String(r.order),
          teacherId: DEMO_TEACHER_UID,
          studentUid: DEMO_TEACHER_UID,
        }));
      });

      return {
        ...prev,
        attempts: [...prev.attempts, ...addedAttempts],
        responsesByAttemptId: {
          ...prev.responsesByAttemptId,
          ...addedResponses,
        },
      };
    });
  };

  const handleDemoRemoveSample = (testId: string) => {
    setDemoWorkspace((prev) => {
      const removedIds = new Set(
        prev.attempts
          .filter((a) => a.testId === testId && a.isSample)
          .map((a) => a.id),
      );
      const nextResponses = { ...prev.responsesByAttemptId };
      for (const id of removedIds) {
        delete nextResponses[id];
      }
      return {
        ...prev,
        attempts: prev.attempts.filter((a) => !removedIds.has(a.id)),
        responsesByAttemptId: nextResponses,
      };
    });
  };

  const handleDemoSaveStudentAttempt = (
    attempt: AttemptDoc,
    responses: ResponseDoc[],
  ) => {
    setDemoWorkspace((prev) => {
      const exists = prev.attempts.some((a) => a.id === attempt.id);
      const nextAttempts = exists
        ? prev.attempts.map((a) => (a.id === attempt.id ? attempt : a))
        : [...prev.attempts, attempt];
      return {
        ...prev,
        attempts: nextAttempts,
        responsesByAttemptId: {
          ...prev.responsesByAttemptId,
          [attempt.id]: responses,
        },
      };
    });
  };

  if (!authReady && !demoMode) {
    return (
      <div className="min-h-screen bg-[#F7F7F4] text-[#1A1C22] flex items-center justify-center p-4">
        <p className="text-sm text-[#5B5F6B]">Loading ClassMap...</p>
      </div>
    );
  }

  if (route.name === 'student') {
    const cleanCode = route.shareCode.trim().toLowerCase();
    const matchingDemoTest = demoMode
      ? demoWorkspace.tests.find((t) => t.shareCode === cleanCode) ?? null
      : null;
    return (
      <StudentTestFlow
        shareCode={route.shareCode}
        demoTest={matchingDemoTest}
        onDemoSaveAttempt={handleDemoSaveStudentAttempt}
      />
    );
  }

  if (!demoMode && (!isTeacher || !user)) {
    return (
      <TeacherAuthView
        onSignedIn={() => {
          if (window.location.hash === '' || window.location.hash === '#/') {
            navigate('/dashboard');
          }
        }}
        onDemoLogin={enterDemoMode}
      />
    );
  }

  const activeUid = demoMode ? DEMO_TEACHER_UID : (user?.uid ?? '');
  const teacherName = demoMode
    ? DEMO_TEACHER_NAME
    : user?.displayName?.trim() || user?.email?.split('@')[0] || 'Teacher';
  const activeTests = demoMode ? demoWorkspace.tests : tests;
  const activeAttempts = demoMode ? demoWorkspace.attempts : attempts;

  const handleSignOut = async () => {
    if (demoMode) {
      exitDemoMode();
      return;
    }
    await signOut(auth);
    setTests([]);
    setAttempts([]);
    navigate('/dashboard');
  };

  if (route.name === 'create') {
    return (
      <CreateTestView
        teacherId={activeUid}
        onDemoCreate={demoMode ? handleDemoCreateTest : undefined}
        onCreated={(created) => {
          if (!demoMode) {
            setTests((prev) => [created, ...prev.filter((t) => t.id !== created.id)]);
          }
          navigate(`/share/${created.id}`);
        }}
        onBack={() => navigate('/dashboard')}
      />
    );
  }

  if (route.name === 'share') {
    const found = activeTests.find((t) => t.id === route.testId) ?? null;
    return (
      <ShareTestView
        testId={route.testId}
        initialTest={found}
        demoMode={demoMode}
        onGoToMap={(id) => navigate(`/map/${id}`)}
        onBack={() => navigate('/dashboard')}
      />
    );
  }

  if (route.name === 'map') {
    const found = activeTests.find((t) => t.id === route.testId) ?? null;
    const initialAttempts = activeAttempts.filter((a) => a.testId === route.testId);
    return (
      <ClassMapView
        key={route.testId}
        teacherId={activeUid}
        testId={route.testId}
        initialTest={found}
        initialAttempts={initialAttempts}
        demoMode={demoMode}
        onDemoLoadSample={handleDemoLoadSample}
        onDemoRemoveSample={handleDemoRemoveSample}
        onSelectStudent={(attemptId) => navigate(`/map/${route.testId}/${attemptId}`)}
        onBack={() => navigate('/dashboard')}
      />
    );
  }

  if (route.name === 'detail') {
    const demoAttempt = demoMode
      ? activeAttempts.find((a) => a.id === route.attemptId) ?? null
      : null;
    const demoData =
      demoMode && demoAttempt
        ? {
            attempt: demoAttempt,
            responses: demoWorkspace.responsesByAttemptId[demoAttempt.id] ?? [],
          }
        : null;

    return (
      <StudentDetailView
        teacherId={activeUid}
        testId={route.testId}
        attemptId={route.attemptId}
        demoData={demoData}
        onBack={() => navigate(`/map/${route.testId}`)}
      />
    );
  }

  return (
    <TeacherDashboard
      teacherName={teacherName}
      tests={activeTests}
      attempts={activeAttempts}
      loading={demoMode ? false : dataLoading}
      error={demoMode ? null : dataError}
      demoMode={demoMode}
      onCreateTest={() => navigate('/create')}
      onViewMap={(testId) => navigate(`/map/${testId}`)}
      onSelectStudent={(testId, attemptId) => navigate(`/map/${testId}/${attemptId}`)}
      onSignOut={handleSignOut}
    />
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MainApp />
    </ErrorBoundary>
  );
}
