import rawQuestionBank from '../data/questionBank.json';
import {
  Question,
  QuestionBankData,
  ResponseDoc,
  ScoreLabel,
  TOPICS,
  TopicKey,
  TopicScores,
} from '../types/classmap';

export const questionBank = rawQuestionBank as QuestionBankData;

const questionById = new Map<string, Question>(
  questionBank.questions.map((q) => [q.id, q]),
);

export function getQuestionById(id: string): Question | undefined {
  return questionById.get(id);
}

export function getTopicForOrder(order: number): TopicKey {
  const topicIndex = Math.floor((order - 1) / 3);
  return TOPICS[Math.min(Math.max(topicIndex, 0), TOPICS.length - 1)];
}

export function getTargetLevelForNextQuestion(
  topic: TopicKey,
  existingResponses: ResponseDoc[],
): 1 | 2 | 3 {
  const topicResponses = existingResponses
    .filter((r) => r.topic === topic)
    .sort((a, b) => a.order - b.order);

  if (topicResponses.length === 0) {
    return 2;
  }

  const last = topicResponses[topicResponses.length - 1];
  if (last.correct) {
    return Math.min(last.level + 1, 3) as 1 | 2 | 3;
  }
  return Math.max(last.level - 1, 1) as 1 | 2 | 3;
}

export function pickNextQuestion(
  order: number,
  existingResponses: ResponseDoc[],
): Question {
  const topic = getTopicForOrder(order);
  const targetLevel = getTargetLevelForNextQuestion(topic, existingResponses);
  const usedIds = new Set(existingResponses.map((r) => r.questionId));

  const candidates = questionBank.questions.filter(
    (q) => q.topic === topic && q.level === targetLevel && !usedIds.has(q.id),
  );

  if (candidates.length > 0) {
    const idx = Math.floor(Math.random() * candidates.length);
    return candidates[idx];
  }

  const anyTopicUnused = questionBank.questions.filter(
    (q) => q.topic === topic && !usedIds.has(q.id),
  );
  return anyTopicUnused[0] ?? questionBank.questions[0];
}

export function computeTopicScores(responses: ResponseDoc[]): TopicScores {
  const scores: TopicScores = {
    fractions: 0,
    equations: 0,
    percentages: 0,
    geometry: 0,
  };
  for (const r of responses) {
    scores[r.topic] += r.points;
  }
  return scores;
}

export function getScoreLabel(score: number): ScoreLabel {
  if (score <= 3) return 'Weak';
  if (score <= 5) return 'Okay';
  return 'Strong';
}

export function getScoreStyles(label: ScoreLabel): {
  bg: string;
  text: string;
} {
  switch (label) {
    case 'Weak':
      return { bg: 'bg-[#F8D7D3]', text: 'text-[#8A1F11]' };
    case 'Okay':
      return { bg: 'bg-[#FCE7B2]', text: 'text-[#6B4200]' };
    case 'Strong':
      return { bg: 'bg-[#CDE8D1]', text: 'text-[#1B5428]' };
  }
}

interface PathStep {
  level: 1 | 2 | 3;
  correct: boolean;
}

const SCORE_PATHS: Record<number, PathStep[]> = {
  8: [
    { level: 2, correct: true },
    { level: 3, correct: true },
    { level: 3, correct: true },
  ],
  5: [
    { level: 2, correct: true },
    { level: 3, correct: true },
    { level: 3, correct: false },
  ],
  4: [
    { level: 2, correct: true },
    { level: 3, correct: false },
    { level: 2, correct: true },
  ],
  3: [
    { level: 2, correct: false },
    { level: 1, correct: true },
    { level: 2, correct: true },
  ],
  2: [
    { level: 2, correct: true },
    { level: 3, correct: false },
    { level: 2, correct: false },
  ],
  1: [
    { level: 2, correct: false },
    { level: 1, correct: true },
    { level: 2, correct: false },
  ],
  0: [
    { level: 2, correct: false },
    { level: 1, correct: false },
    { level: 1, correct: false },
  ],
};

interface SampleStudentSpec {
  studentName: string;
  scores: TopicScores;
}

export const SAMPLE_CLASS_SPECS: SampleStudentSpec[] = [
  { studentName: 'Aarav', scores: { fractions: 8, equations: 8, percentages: 5, geometry: 8 } },
  { studentName: 'Ananya', scores: { fractions: 8, equations: 5, percentages: 8, geometry: 8 } },
  { studentName: 'Rohan', scores: { fractions: 2, equations: 8, percentages: 4, geometry: 5 } },
  { studentName: 'Sneha', scores: { fractions: 3, equations: 5, percentages: 2, geometry: 4 } },
  { studentName: 'Vikram', scores: { fractions: 1, equations: 4, percentages: 5, geometry: 8 } },
  { studentName: 'Diya', scores: { fractions: 5, equations: 8, percentages: 8, geometry: 5 } },
  { studentName: 'Karthik', scores: { fractions: 2, equations: 5, percentages: 3, geometry: 4 } },
  { studentName: 'Meera', scores: { fractions: 4, equations: 5, percentages: 8, geometry: 8 } },
  { studentName: 'Arjun', scores: { fractions: 4, equations: 4, percentages: 5, geometry: 2 } },
  { studentName: 'Ishita', scores: { fractions: 8, equations: 8, percentages: 8, geometry: 5 } },
  { studentName: 'Farhan', scores: { fractions: 2, equations: 3, percentages: 1, geometry: 2 } },
  { studentName: 'Priya', scores: { fractions: 5, equations: 5, percentages: 4, geometry: 8 } },
  { studentName: 'Nikhil', scores: { fractions: 0, equations: 2, percentages: 1, geometry: 3 } },
  { studentName: 'Tara', scores: { fractions: 4, equations: 8, percentages: 5, geometry: 4 } },
  { studentName: 'Rahul', scores: { fractions: 4, equations: 5, percentages: 2, geometry: 5 } },
  { studentName: 'Zoya', scores: { fractions: 5, equations: 4, percentages: 8, geometry: 5 } },
  { studentName: 'Siddharth', scores: { fractions: 1, equations: 3, percentages: 2, geometry: 2 } },
  { studentName: 'Lakshmi', scores: { fractions: 4, equations: 8, percentages: 5, geometry: 8 } },
];

export interface GeneratedSampleAttempt {
  studentName: string;
  topicScores: TopicScores;
  totalPoints: number;
  responses: Omit<ResponseDoc, 'teacherId' | 'studentUid'>[];
}

export function generateResponsesForScores(
  scores: TopicScores,
  seedOffset = 0,
): Omit<ResponseDoc, 'teacherId' | 'studentUid'>[] {
  const responses: Omit<ResponseDoc, 'teacherId' | 'studentUid'>[] = [];
  const usedQuestionIds = new Set<string>();
  let order = 1;

  for (const topic of TOPICS) {
    const targetScore = scores[topic];
    const path = SCORE_PATHS[targetScore];
    if (!path) {
      throw new Error(`Unsupported score ${targetScore} for ${topic}`);
    }
    for (let stepIdx = 0; stepIdx < path.length; stepIdx++) {
      const step = path[stepIdx];
      const pool = questionBank.questions.filter(
        (q) => q.topic === topic && q.level === step.level && !usedQuestionIds.has(q.id),
      );
      const picked = pool[(seedOffset + stepIdx) % pool.length] ?? pool[0];
      usedQuestionIds.add(picked.id);
      const selectedIndex = step.correct
        ? picked.correct_index
        : (picked.correct_index + 1) % 4;

      responses.push({
        questionId: picked.id,
        topic,
        level: step.level,
        order,
        selectedIndex,
        correct: step.correct,
        points: step.correct ? step.level : 0,
      });
      order += 1;
    }
  }

  return responses;
}

export function buildSampleClassData(): GeneratedSampleAttempt[] {
  return SAMPLE_CLASS_SPECS.map((spec, studentIdx) => {
    const responses = generateResponsesForScores(spec.scores, studentIdx);

    const totalPoints =
      spec.scores.fractions +
      spec.scores.equations +
      spec.scores.percentages +
      spec.scores.geometry;

    return {
      studentName: spec.studentName,
      topicScores: spec.scores,
      totalPoints,
      responses,
    };
  });
}
