import { buildSampleClassData, computeTopicScores, generateResponsesForScores } from './adaptive';
import { AttemptDoc, ResponseDoc, TestDoc, TopicScores } from '../types/classmap';

export const DEMO_TEACHER_UID = 'demo-teacher';
export const DEMO_TEACHER_NAME = 'Ms. Sharma (Demo)';

export interface DemoWorkspaceState {
  tests: TestDoc[];
  attempts: AttemptDoc[];
  responsesByAttemptId: Record<string, ResponseDoc[]>;
}

const UNIT_2_SPECS: { studentName: string; scores: TopicScores }[] = [
  { studentName: 'Aarav', scores: { fractions: 8, equations: 8, percentages: 8, geometry: 8 } },
  { studentName: 'Ananya', scores: { fractions: 8, equations: 8, percentages: 8, geometry: 8 } },
  { studentName: 'Rohan', scores: { fractions: 3, equations: 8, percentages: 5, geometry: 8 } },
  { studentName: 'Sneha', scores: { fractions: 4, equations: 5, percentages: 4, geometry: 5 } },
  { studentName: 'Vikram', scores: { fractions: 2, equations: 5, percentages: 5, geometry: 8 } },
  { studentName: 'Diya', scores: { fractions: 8, equations: 8, percentages: 8, geometry: 8 } },
  { studentName: 'Karthik', scores: { fractions: 3, equations: 8, percentages: 4, geometry: 5 } },
  { studentName: 'Meera', scores: { fractions: 5, equations: 8, percentages: 8, geometry: 8 } },
  { studentName: 'Arjun', scores: { fractions: 5, equations: 5, percentages: 5, geometry: 4 } },
  { studentName: 'Ishita', scores: { fractions: 8, equations: 8, percentages: 8, geometry: 8 } },
  { studentName: 'Farhan', scores: { fractions: 2, equations: 4, percentages: 3, geometry: 4 } },
  { studentName: 'Priya', scores: { fractions: 5, equations: 8, percentages: 5, geometry: 8 } },
  { studentName: 'Nikhil', scores: { fractions: 1, equations: 3, percentages: 2, geometry: 4 } },
  { studentName: 'Tara', scores: { fractions: 5, equations: 8, percentages: 8, geometry: 5 } },
];

export function createInitialDemoWorkspace(): DemoWorkspaceState {
  const now = Date.now();
  const dayMs = 24 * 60 * 60 * 1000;

  const test1Created = new Date(now - 14 * dayMs);
  const test2Created = new Date(now - 3 * dayMs);

  const test1: TestDoc = {
    id: 'demo-test-1',
    teacherId: DEMO_TEACHER_UID,
    name: 'Unit 1 check',
    classSubject: 'Class 8, Maths',
    topics: ['fractions', 'equations', 'percentages', 'geometry'],
    shareCode: 'demo01',
    createdAt: test1Created,
  };

  const test2: TestDoc = {
    id: 'demo-test-2',
    teacherId: DEMO_TEACHER_UID,
    name: 'Mid-term check',
    classSubject: 'Class 8, Maths',
    topics: ['fractions', 'equations', 'percentages', 'geometry'],
    shareCode: 'demo02',
    createdAt: test2Created,
  };

  const attempts: AttemptDoc[] = [];
  const responsesByAttemptId: Record<string, ResponseDoc[]> = {};

  // Test 1: 18 finished students
  const unit1Sample = buildSampleClassData();
  unit1Sample.forEach((item, idx) => {
    const attemptId = `demo-attempt-u1-${idx + 1}`;
    const finishedAt = new Date(test1Created.getTime() + (idx + 2) * 35 * 60 * 1000);
    const startedAt = new Date(finishedAt.getTime() - 9 * 60 * 1000);

    attempts.push({
      id: attemptId,
      testId: test1.id,
      teacherId: DEMO_TEACHER_UID,
      studentUid: `demo-student-${idx + 1}`,
      studentName: item.studentName,
      status: 'finished',
      startedAt,
      finishedAt,
      topicScores: item.topicScores,
      totalPoints: item.totalPoints,
      isSample: false,
    });

    responsesByAttemptId[attemptId] = item.responses.map((r) => ({
      ...r,
      id: String(r.order),
      teacherId: DEMO_TEACHER_UID,
      studentUid: `demo-student-${idx + 1}`,
    }));
  });

  // Test 2: 14 finished students
  UNIT_2_SPECS.forEach((spec, idx) => {
    const attemptId = `demo-attempt-u2-${idx + 1}`;
    const rawResponses = generateResponsesForScores(spec.scores, idx + 3);
    const totalPoints =
      spec.scores.fractions +
      spec.scores.equations +
      spec.scores.percentages +
      spec.scores.geometry;
    const finishedAt = new Date(test2Created.getTime() + (idx + 1) * 40 * 60 * 1000);
    const startedAt = new Date(finishedAt.getTime() - 8 * 60 * 1000);

    attempts.push({
      id: attemptId,
      testId: test2.id,
      teacherId: DEMO_TEACHER_UID,
      studentUid: `demo-student-${idx + 1}`,
      studentName: spec.studentName,
      status: 'finished',
      startedAt,
      finishedAt,
      topicScores: spec.scores,
      totalPoints,
      isSample: false,
    });

    responsesByAttemptId[attemptId] = rawResponses.map((r) => ({
      ...r,
      id: String(r.order),
      teacherId: DEMO_TEACHER_UID,
      studentUid: `demo-student-${idx + 1}`,
    }));
  });

  // Test 2: 2 active in-progress students (answered 6 of 12 questions)
  const inProgressSpecs: { studentName: string; fullScores: TopicScores; answeredCount: number }[] = [
    {
      studentName: 'Kabir',
      fullScores: { fractions: 3, equations: 5, percentages: 4, geometry: 5 },
      answeredCount: 6,
    },
    {
      studentName: 'Neha',
      fullScores: { fractions: 5, equations: 8, percentages: 4, geometry: 5 },
      answeredCount: 7,
    },
  ];

  inProgressSpecs.forEach((spec, idx) => {
    const attemptId = `demo-attempt-u2-prog-${idx + 1}`;
    const partialRaw = generateResponsesForScores(spec.fullScores, idx + 7).slice(
      0,
      spec.answeredCount,
    );
    const partialResponses: ResponseDoc[] = partialRaw.map((r) => ({
      ...r,
      id: String(r.order),
      teacherId: DEMO_TEACHER_UID,
      studentUid: `demo-student-prog-${idx + 1}`,
    }));
    const topicScores = computeTopicScores(partialResponses);
    const totalPoints =
      topicScores.fractions +
      topicScores.equations +
      topicScores.percentages +
      topicScores.geometry;

    attempts.push({
      id: attemptId,
      testId: test2.id,
      teacherId: DEMO_TEACHER_UID,
      studentUid: `demo-student-prog-${idx + 1}`,
      studentName: spec.studentName,
      status: 'in_progress',
      startedAt: new Date(now - (idx + 1) * 4 * 60 * 1000),
      finishedAt: null,
      topicScores,
      totalPoints,
      isSample: false,
    });
    responsesByAttemptId[attemptId] = partialResponses;
  });

  return {
    tests: [test2, test1],
    attempts,
    responsesByAttemptId,
  };
}
