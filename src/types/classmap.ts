export type TopicKey = 'fractions' | 'equations' | 'percentages' | 'geometry';

export const TOPICS: TopicKey[] = ['fractions', 'equations', 'percentages', 'geometry'];

export const TOPIC_LABELS: Record<TopicKey, string> = {
  fractions: 'Fractions',
  equations: 'Equations',
  percentages: 'Percentages',
  geometry: 'Geometry',
};

export const LEVEL_LABELS: Record<1 | 2 | 3, string> = {
  1: 'Easy',
  2: 'Medium',
  3: 'Hard',
};

export interface Question {
  id: string;
  topic: TopicKey;
  level: 1 | 2 | 3;
  question: string;
  options: [string, string, string, string] | string[];
  correct_index: number;
  explanation: string;
}

export interface QuestionBankData {
  class: string;
  topics: Record<TopicKey, string>;
  questions: Question[];
  version: string;
}

export type TopicScores = Record<TopicKey, number>;

export interface TestDoc {
  id: string;
  teacherId: string;
  name: string;
  classSubject: string;
  topics: TopicKey[];
  shareCode: string;
  createdAt: Date | null;
}

export interface ShareCodeDoc {
  testId: string;
  teacherId: string;
  name: string;
  classSubject: string;
  topics: TopicKey[];
  shareCode: string;
  createdAt: Date | null;
}

export type AttemptStatus = 'in_progress' | 'finished';

export interface AttemptDoc {
  id: string;
  testId: string;
  teacherId: string;
  studentUid: string;
  studentName: string;
  status: AttemptStatus;
  startedAt: Date | null;
  finishedAt: Date | null;
  topicScores: TopicScores;
  totalPoints: number;
  isSample: boolean;
}

export interface ResponseDoc {
  id?: string;
  teacherId: string;
  studentUid: string;
  questionId: string;
  topic: TopicKey;
  level: 1 | 2 | 3;
  order: number;
  selectedIndex: number;
  correct: boolean;
  points: number;
}

export type ScoreLabel = 'Weak' | 'Okay' | 'Strong';
