import {
  Timestamp,
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  where,
  writeBatch,
  type DocumentData,
  type DocumentReference,
  type Unsubscribe,
} from 'firebase/firestore';
import { buildSampleClassData } from './adaptive';
import { OperationType, db, handleFirestoreError } from './firebase';
import {
  AttemptDoc,
  ResponseDoc,
  ShareCodeDoc,
  TOPICS,
  TestDoc,
  TopicKey,
  TopicScores,
} from '../types/classmap';

function toDate(value: unknown): Date | null {
  if (!value) return null;
  if (value instanceof Timestamp) return value.toDate();
  if (value instanceof Date) return value;
  return null;
}

function mapTestDoc(id: string, data: DocumentData): TestDoc {
  return {
    id,
    teacherId: String(data.teacherId ?? ''),
    name: String(data.name ?? ''),
    classSubject: String(data.classSubject ?? 'Class 8, Maths'),
    topics: Array.isArray(data.topics) ? (data.topics as TopicKey[]) : [...TOPICS],
    shareCode: String(data.shareCode ?? ''),
    createdAt: toDate(data.createdAt),
  };
}

function mapAttemptDoc(id: string, data: DocumentData): AttemptDoc {
  const rawScores = (data.topicScores ?? {}) as Record<string, unknown>;
  return {
    id,
    testId: String(data.testId ?? ''),
    teacherId: String(data.teacherId ?? ''),
    studentUid: String(data.studentUid ?? ''),
    studentName: String(data.studentName ?? ''),
    status: data.status === 'finished' ? 'finished' : 'in_progress',
    startedAt: toDate(data.startedAt),
    finishedAt: toDate(data.finishedAt),
    topicScores: {
      fractions: Number(rawScores.fractions ?? 0),
      equations: Number(rawScores.equations ?? 0),
      percentages: Number(rawScores.percentages ?? 0),
      geometry: Number(rawScores.geometry ?? 0),
    },
    totalPoints: Number(data.totalPoints ?? 0),
    isSample: Boolean(data.isSample),
  };
}

function mapResponseDoc(id: string, data: DocumentData): ResponseDoc {
  return {
    id,
    teacherId: String(data.teacherId ?? ''),
    studentUid: String(data.studentUid ?? ''),
    questionId: String(data.questionId ?? ''),
    topic: data.topic as TopicKey,
    level: Number(data.level) as 1 | 2 | 3,
    order: Number(data.order),
    selectedIndex: Number(data.selectedIndex),
    correct: Boolean(data.correct),
    points: Number(data.points ?? 0),
  };
}

function generateShareCode(): string {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

function slugifyName(name: string): string {
  const slug = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 60);
  return slug || 'student';
}

function isPermissionError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
  return msg.includes('permission-denied') || msg.includes('missing or insufficient permissions');
}

export async function createTest(
  teacherId: string,
  name: string,
  classSubject: string,
): Promise<TestDoc> {
  const trimmedName = name.trim().slice(0, 80);
  const trimmedSubject = classSubject.trim().slice(0, 80) || 'Class 8, Maths';

  for (let attempt = 0; attempt < 5; attempt++) {
    const shareCode = generateShareCode();
    const shareRef = doc(db, 'shareCodes', shareCode);
    try {
      const existingShare = await getDoc(shareRef);
      if (existingShare.exists()) {
        continue;
      }

      const testRef = doc(collection(db, 'tests'));
      const batch = writeBatch(db);
      const createdAt = serverTimestamp();

      batch.set(testRef, {
        teacherId,
        name: trimmedName,
        classSubject: trimmedSubject,
        topics: [...TOPICS],
        shareCode,
        createdAt,
      });

      batch.set(shareRef, {
        testId: testRef.id,
        teacherId,
        name: trimmedName,
        classSubject: trimmedSubject,
        topics: [...TOPICS],
        shareCode,
        createdAt,
      });

      await batch.commit();

      return {
        id: testRef.id,
        teacherId,
        name: trimmedName,
        classSubject: trimmedSubject,
        topics: [...TOPICS],
        shareCode,
        createdAt: new Date(),
      };
    } catch (error) {
      if (isPermissionError(error)) {
        handleFirestoreError(error, OperationType.CREATE, 'tests');
      }
      if (attempt === 4) {
        throw error;
      }
    }
  }

  throw new Error('Could not generate a unique share code. Please try again.');
}

export function subscribeTeacherTests(
  teacherId: string,
  onData: (tests: TestDoc[]) => void,
  onError: (err: Error) => void,
): Unsubscribe {
  const q = query(collection(db, 'tests'), where('teacherId', '==', teacherId));
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs
        .map((d) => mapTestDoc(d.id, d.data()))
        .sort((a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0));
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'tests');
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    },
  );
}

export function subscribeTeacherAttempts(
  teacherId: string,
  onData: (attempts: AttemptDoc[]) => void,
  onError: (err: Error) => void,
): Unsubscribe {
  const q = query(collection(db, 'attempts'), where('teacherId', '==', teacherId));
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((d) => mapAttemptDoc(d.id, d.data()));
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'attempts');
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    },
  );
}

export function subscribeTestAttempts(
  teacherId: string,
  testId: string,
  onData: (attempts: AttemptDoc[]) => void,
  onError: (err: Error) => void,
): Unsubscribe {
  const q = query(
    collection(db, 'attempts'),
    where('teacherId', '==', teacherId),
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs
        .map((d) => mapAttemptDoc(d.id, d.data()))
        .filter((a) => a.testId === testId);
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'attempts');
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    },
  );
}

export async function getTestById(testId: string): Promise<TestDoc | null> {
  const path = `tests/${testId}`;
  try {
    const snap = await getDoc(doc(db, 'tests', testId));
    if (!snap.exists()) return null;
    return mapTestDoc(snap.id, snap.data());
  } catch (error) {
    if (isPermissionError(error)) {
      handleFirestoreError(error, OperationType.GET, path);
    }
    throw error;
  }
}

export async function getShareCodeDoc(shareCode: string): Promise<ShareCodeDoc | null> {
  const cleanCode = shareCode.trim().toLowerCase();
  if (!/^[a-z0-9]{6}$/.test(cleanCode)) {
    return null;
  }
  const path = `shareCodes/${cleanCode}`;
  try {
    const snap = await getDoc(doc(db, 'shareCodes', cleanCode));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      testId: String(data.testId ?? ''),
      teacherId: String(data.teacherId ?? ''),
      name: String(data.name ?? ''),
      classSubject: String(data.classSubject ?? 'Class 8, Maths'),
      topics: Array.isArray(data.topics) ? (data.topics as TopicKey[]) : [...TOPICS],
      shareCode: String(data.shareCode ?? cleanCode),
      createdAt: toDate(data.createdAt),
    };
  } catch (error) {
    if (isPermissionError(error)) {
      handleFirestoreError(error, OperationType.GET, path);
    }
    throw error;
  }
}

export async function startStudentAttempt(
  testMeta: ShareCodeDoc,
  studentUid: string,
  rawName: string,
): Promise<{ attempt: AttemptDoc }> {
  const trimmed = rawName.trim().slice(0, 30);
  if (!trimmed) {
    throw new Error('Enter your first name');
  }
  const slug = slugifyName(trimmed);
  const nameCountRef = doc(db, 'tests', testMeta.testId, 'nameCounts', slug);
  const attemptRef = doc(collection(db, 'attempts'));

  try {
    const finalName = await runTransaction(db, async (tx) => {
      const nameSnap = await tx.get(nameCountRef);
      let assignedName = trimmed;
      if (nameSnap.exists()) {
        const nextCount = Number(nameSnap.data().count ?? 1) + 1;
        assignedName = `${trimmed} ${nextCount}`.slice(0, 36);
        tx.update(nameCountRef, {
          count: nextCount,
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.set(nameCountRef, {
          count: 1,
          updatedAt: serverTimestamp(),
        });
      }

      tx.set(attemptRef, {
        testId: testMeta.testId,
        teacherId: testMeta.teacherId,
        studentUid,
        studentName: assignedName,
        status: 'in_progress',
        startedAt: serverTimestamp(),
        finishedAt: null,
        topicScores: {
          fractions: 0,
          equations: 0,
          percentages: 0,
          geometry: 0,
        },
        totalPoints: 0,
        isSample: false,
      });

      return assignedName;
    });

    return {
      attempt: {
        id: attemptRef.id,
        testId: testMeta.testId,
        teacherId: testMeta.teacherId,
        studentUid,
        studentName: finalName,
        status: 'in_progress',
        startedAt: new Date(),
        finishedAt: null,
        topicScores: { fractions: 0, equations: 0, percentages: 0, geometry: 0 },
        totalPoints: 0,
        isSample: false,
      },
    };
  } catch (error) {
    if (isPermissionError(error)) {
      handleFirestoreError(error, OperationType.WRITE, `attempts/${attemptRef.id}`);
    }
    throw error;
  }
}

export async function getStudentAttemptWithResponses(
  attemptId: string,
  studentUid: string,
): Promise<{ attempt: AttemptDoc; responses: ResponseDoc[] } | null> {
  try {
    const attemptSnap = await getDoc(doc(db, 'attempts', attemptId));
    if (!attemptSnap.exists()) return null;
    const attempt = mapAttemptDoc(attemptSnap.id, attemptSnap.data());
    if (attempt.studentUid !== studentUid) {
      return null;
    }

    const respQuery = query(
      collection(db, 'attempts', attemptId, 'responses'),
      where('studentUid', '==', studentUid),
    );
    const respSnap = await getDocs(respQuery);
    const responses = respSnap.docs
      .map((d) => mapResponseDoc(d.id, d.data()))
      .sort((a, b) => a.order - b.order);

    return { attempt, responses };
  } catch (error) {
    if (isPermissionError(error)) {
      return null;
    }
    throw error;
  }
}

export async function saveStudentResponse(
  attempt: AttemptDoc,
  nextTopicScores: TopicScores,
  response: ResponseDoc,
): Promise<AttemptDoc> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    throw new Error('OFFLINE_SAVE_FAILED');
  }

  const nextTotal =
    nextTopicScores.fractions +
    nextTopicScores.equations +
    nextTopicScores.percentages +
    nextTopicScores.geometry;
  const isFinal = response.order === 12;

  const attemptRef = doc(db, 'attempts', attempt.id);
  const responseRef = doc(db, 'attempts', attempt.id, 'responses', String(response.order));

  const batch = writeBatch(db);
  batch.set(responseRef, {
    teacherId: attempt.teacherId,
    studentUid: attempt.studentUid,
    questionId: response.questionId,
    topic: response.topic,
    level: response.level,
    order: response.order,
    selectedIndex: response.selectedIndex,
    correct: response.correct,
    points: response.points,
  });

  if (isFinal) {
    batch.update(attemptRef, {
      status: 'finished',
      finishedAt: serverTimestamp(),
      topicScores: nextTopicScores,
      totalPoints: nextTotal,
    });
  } else {
    batch.update(attemptRef, {
      topicScores: nextTopicScores,
      totalPoints: nextTotal,
    });
  }

  try {
    const commitPromise = batch.commit();
    const timeoutPromise = new Promise<never>((_, reject) => {
      setTimeout(() => reject(new Error('NETWORK_TIMEOUT')), 10000);
    });
    await Promise.race([commitPromise, timeoutPromise]);

    return {
      ...attempt,
      status: isFinal ? 'finished' : 'in_progress',
      finishedAt: isFinal ? new Date() : null,
      topicScores: nextTopicScores,
      totalPoints: nextTotal,
    };
  } catch (error) {
    if (isPermissionError(error)) {
      handleFirestoreError(error, OperationType.WRITE, `attempts/${attempt.id}/responses/${response.order}`);
    }
    throw error;
  }
}

export async function getAttemptForTeacher(
  attemptId: string,
  teacherId: string,
): Promise<{ attempt: AttemptDoc; responses: ResponseDoc[] } | null> {
  try {
    const attemptSnap = await getDoc(doc(db, 'attempts', attemptId));
    if (!attemptSnap.exists()) return null;
    const attempt = mapAttemptDoc(attemptSnap.id, attemptSnap.data());
    if (attempt.teacherId !== teacherId) return null;

    const respQuery = query(
      collection(db, 'attempts', attemptId, 'responses'),
      where('teacherId', '==', teacherId),
    );
    const respSnap = await getDocs(respQuery);
    const responses = respSnap.docs
      .map((d) => mapResponseDoc(d.id, d.data()))
      .sort((a, b) => a.order - b.order);

    return { attempt, responses };
  } catch (error) {
    if (isPermissionError(error)) {
      handleFirestoreError(error, OperationType.GET, `attempts/${attemptId}`);
    }
    throw error;
  }
}

export async function loadSampleClassForTest(
  testId: string,
  teacherId: string,
): Promise<void> {
  try {
    const existingQuery = query(
      collection(db, 'attempts'),
      where('teacherId', '==', teacherId),
    );
    const existingSnap = await getDocs(existingQuery);
    const hasExistingSample = existingSnap.docs.some((d) => {
      const data = d.data();
      return data.testId === testId && data.isSample === true;
    });
    if (hasExistingSample) {
      return;
    }

    const generated = buildSampleClassData();

    const attemptBatch = writeBatch(db);
    const createdAttempts: { attemptId: string; item: (typeof generated)[number] }[] = [];

    for (const item of generated) {
      const attemptRef = doc(collection(db, 'attempts'));
      createdAttempts.push({ attemptId: attemptRef.id, item });
      attemptBatch.set(attemptRef, {
        testId,
        teacherId,
        studentUid: teacherId,
        studentName: item.studentName,
        status: 'finished',
        startedAt: serverTimestamp(),
        finishedAt: serverTimestamp(),
        topicScores: item.topicScores,
        totalPoints: item.totalPoints,
        isSample: true,
      });
    }

    await attemptBatch.commit();

    const responseBatch = writeBatch(db);
    for (const { attemptId, item } of createdAttempts) {
      for (const r of item.responses) {
        const respRef = doc(db, 'attempts', attemptId, 'responses', String(r.order));
        responseBatch.set(respRef, {
          teacherId,
          studentUid: teacherId,
          questionId: r.questionId,
          topic: r.topic,
          level: r.level,
          order: r.order,
          selectedIndex: r.selectedIndex,
          correct: r.correct,
          points: r.points,
        });
      }
    }

    await responseBatch.commit();
  } catch (error) {
    if (isPermissionError(error)) {
      handleFirestoreError(error, OperationType.WRITE, 'attempts');
    }
    throw error;
  }
}

export async function removeSampleClassForTest(
  testId: string,
  teacherId: string,
): Promise<void> {
  try {
    const sampleQuery = query(
      collection(db, 'attempts'),
      where('teacherId', '==', teacherId),
    );
    const allSnap = await getDocs(sampleQuery);
    const sampleDocs = allSnap.docs.filter((d) => {
      const data = d.data();
      return data.testId === testId && data.isSample === true;
    });
    if (sampleDocs.length === 0) return;

    const responseRefs: DocumentReference[] = [];
    const attemptRefs: DocumentReference[] = [];

    for (const attemptDoc of sampleDocs) {
      attemptRefs.push(attemptDoc.ref);
      const respQuery = query(
        collection(db, 'attempts', attemptDoc.id, 'responses'),
        where('teacherId', '==', teacherId),
      );
      const respSnap = await getDocs(respQuery);
      for (const rDoc of respSnap.docs) {
        responseRefs.push(rDoc.ref);
      }
    }

    for (let i = 0; i < responseRefs.length; i += 400) {
      const chunk = responseRefs.slice(i, i + 400);
      const batch = writeBatch(db);
      for (const ref of chunk) {
        batch.delete(ref);
      }
      await batch.commit();
    }

    for (let i = 0; i < attemptRefs.length; i += 400) {
      const chunk = attemptRefs.slice(i, i + 400);
      const batch = writeBatch(db);
      for (const ref of chunk) {
        batch.delete(ref);
      }
      await batch.commit();
    }
  } catch (error) {
    if (isPermissionError(error)) {
      handleFirestoreError(error, OperationType.DELETE, 'attempts');
    }
    throw error;
  }
}
