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
import { auth } from './lib/firebase';
import {
  subscribeTeacherAttempts,
  subscribeTeacherTests,
} from './lib/firestoreService';
import { AttemptDoc, TestDoc } from './types/classmap';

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

function MainApp() {
  const [route, setRoute] = useState<Route>(() => parseHash());
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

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
    if (!authReady || !isTeacher || !user || route.name === 'student') {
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
  }, [authReady, isTeacher, user, route.name]);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F7F7F4] text-[#1A1C22] flex items-center justify-center p-4">
        <p className="text-sm text-[#5B5F6B]">Loading ClassMap...</p>
      </div>
    );
  }

  if (route.name === 'student') {
    return <StudentTestFlow shareCode={route.shareCode} />;
  }

  if (!isTeacher || !user) {
    return (
      <TeacherAuthView
        onSignedIn={() => {
          if (window.location.hash === '' || window.location.hash === '#/') {
            navigate('/dashboard');
          }
        }}
      />
    );
  }

  const teacherName =
    user.displayName?.trim() || user.email?.split('@')[0] || 'Teacher';

  const handleSignOut = async () => {
    await signOut(auth);
    setTests([]);
    setAttempts([]);
    navigate('/dashboard');
  };

  if (route.name === 'create') {
    return (
      <CreateTestView
        teacherId={user.uid}
        onCreated={(created) => {
          setTests((prev) => [created, ...prev.filter((t) => t.id !== created.id)]);
          navigate(`/share/${created.id}`);
        }}
        onBack={() => navigate('/dashboard')}
      />
    );
  }

  if (route.name === 'share') {
    const found = tests.find((t) => t.id === route.testId) ?? null;
    return (
      <ShareTestView
        testId={route.testId}
        initialTest={found}
        onGoToMap={(id) => navigate(`/map/${id}`)}
        onBack={() => navigate('/dashboard')}
      />
    );
  }

  if (route.name === 'map') {
    const found = tests.find((t) => t.id === route.testId) ?? null;
    const initialAttempts = attempts.filter((a) => a.testId === route.testId);
    return (
      <ClassMapView
        key={route.testId}
        teacherId={user.uid}
        testId={route.testId}
        initialTest={found}
        initialAttempts={initialAttempts}
        onSelectStudent={(attemptId) => navigate(`/map/${route.testId}/${attemptId}`)}
        onBack={() => navigate('/dashboard')}
      />
    );
  }

  if (route.name === 'detail') {
    return (
      <StudentDetailView
        teacherId={user.uid}
        testId={route.testId}
        attemptId={route.attemptId}
        onBack={() => navigate(`/map/${route.testId}`)}
      />
    );
  }

  return (
    <TeacherDashboard
      teacherName={teacherName}
      tests={tests}
      attempts={attempts}
      loading={dataLoading}
      error={dataError}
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
