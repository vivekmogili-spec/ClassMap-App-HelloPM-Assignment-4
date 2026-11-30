import React, { useEffect, useState } from 'react';
import { signInAnonymously } from 'firebase/auth';
import { pickNextQuestion } from '../lib/adaptive';
import { auth } from '../lib/firebase';
import {
  getShareCodeDoc,
  getStudentAttemptWithResponses,
  saveStudentResponse,
  startStudentAttempt,
} from '../lib/firestoreService';
import {
  AttemptDoc,
  Question,
  ResponseDoc,
  ShareCodeDoc,
  TOPIC_LABELS,
  TestDoc,
  TopicScores,
} from '../types/classmap';
import questionBankData from '../data/questionBank.json';

interface StudentTestFlowProps {
  shareCode: string;
  demoTest?: TestDoc | null;
  onDemoSaveAttempt?: (attempt: AttemptDoc, responses: ResponseDoc[]) => void;
}

const ATTEMPT_STORAGE_PREFIX = 'classmap_attempt_';
const PENDING_Q_PREFIX = 'classmap_pending_q_';

function findBankQuestion(id: string | null): Question | null {
  if (!id) return null;
  const list = (questionBankData as { questions: Question[] }).questions;
  return list.find((q) => q.id === id) ?? null;
}

export const StudentTestFlow: React.FC<StudentTestFlowProps> = ({
  shareCode,
  demoTest,
  onDemoSaveAttempt,
}) => {
  const cleanCode = shareCode.trim().toLowerCase();
  const [phase, setPhase] = useState<'loading' | 'invalid' | 'auth_blocked' | 'join' | 'question' | 'finished' | 'error'>('loading');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [testMeta, setTestMeta] = useState<ShareCodeDoc | null>(null);
  const [studentUid, setStudentUid] = useState<string | null>(null);

  // Join form
  const [firstName, setFirstName] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);

  // Active attempt & question state
  const [attempt, setAttempt] = useState<AttemptDoc | null>(null);
  const [responses, setResponses] = useState<ResponseDoc[]>([]);
  const [currentQuestion, setCurrentQuestion] = useState<Question | null>(null);
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [validationHint, setValidationHint] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const selectOrRestoreQuestion = (attemptId: string, nextOrder: number, existingResponses: ResponseDoc[]) => {
    const storageKey = `${PENDING_Q_PREFIX}${attemptId}_${nextOrder}`;
    const savedQId = localStorage.getItem(storageKey);
    const usedIds = new Set(existingResponses.map((r) => r.questionId));
    let q = findBankQuestion(savedQId);
    if (!q || usedIds.has(q.id)) {
      q = pickNextQuestion(nextOrder, existingResponses);
      localStorage.setItem(storageKey, q.id);
    }
    setCurrentQuestion(q);
  };

  useEffect(() => {
    let cancelled = false;

    async function init() {
      setPhase('loading');
      setErrorMessage(null);

      if (demoTest) {
        setStudentUid('demo-student-preview');
        setTestMeta({
          testId: demoTest.id,
          teacherId: demoTest.teacherId,
          name: demoTest.name,
          classSubject: demoTest.classSubject,
          topics: demoTest.topics,
          shareCode: demoTest.shareCode,
          createdAt: demoTest.createdAt,
        });
        setPhase('join');
        return;
      }

      await auth.authStateReady();
      if (cancelled) return;

      let uid = auth.currentUser?.uid ?? null;
      if (!uid) {
        try {
          const cred = await signInAnonymously(auth);
          uid = cred.user.uid;
        } catch (err) {
          if (cancelled) return;
          const code = (err as { code?: string })?.code ?? '';
          if (code === 'auth/operation-not-allowed' || code === 'auth/admin-restricted-operation') {
            setPhase('auth_blocked');
          } else {
            setErrorMessage('Could not connect to the test. Check your internet connection and reload.');
            setPhase('error');
          }
          return;
        }
      }

      if (cancelled) return;
      setStudentUid(uid);

      try {
        const meta = await getShareCodeDoc(cleanCode);
        if (cancelled) return;
        if (!meta) {
          setPhase('invalid');
          return;
        }
        setTestMeta(meta);

        // Check localStorage for an existing attempt to resume
        const savedAttemptId = localStorage.getItem(`${ATTEMPT_STORAGE_PREFIX}${cleanCode}`);
        if (savedAttemptId) {
          const restored = await getStudentAttemptWithResponses(savedAttemptId, uid);
          if (cancelled) return;
          if (restored && restored.attempt.testId === meta.testId) {
            setAttempt(restored.attempt);
            setResponses(restored.responses);
            if (restored.attempt.status === 'finished' || restored.responses.length >= 12) {
              setPhase('finished');
              return;
            }
            const nextOrder = restored.responses.length + 1;
            selectOrRestoreQuestion(restored.attempt.id, nextOrder, restored.responses);
            setPhase('question');
            return;
          }
        }

        setPhase('join');
      } catch {
        if (!cancelled) {
          setErrorMessage('Could not load this test. Check your connection and try again.');
          setPhase('error');
        }
      }
    }

    void init();
    return () => {
      cancelled = true;
    };
  }, [cleanCode, demoTest]);

  const handleStartTest = async (e: React.FormEvent) => {
    e.preventDefault();
    setNameError(null);
    if (!testMeta || !studentUid) return;

    const trimmed = firstName.trim();
    if (!trimmed) {
      setNameError('Enter your first name.');
      return;
    }
    if (trimmed.length > 30) {
      setNameError('Keep your name under 30 characters.');
      return;
    }

    setStarting(true);
    try {
      if (demoTest) {
        const createdAttempt: AttemptDoc = {
          id: `demo-attempt-live-${Date.now()}`,
          testId: testMeta.testId,
          teacherId: testMeta.teacherId,
          studentUid,
          studentName: trimmed,
          status: 'in_progress',
          startedAt: new Date(),
          finishedAt: null,
          topicScores: { fractions: 0, equations: 0, percentages: 0, geometry: 0 },
          totalPoints: 0,
          isSample: false,
        };
        setAttempt(createdAttempt);
        setResponses([]);
        onDemoSaveAttempt?.(createdAttempt, []);
        selectOrRestoreQuestion(createdAttempt.id, 1, []);
        setSelectedIndex(null);
        setValidationHint(null);
        setSaveError(null);
        setPhase('question');
        return;
      }

      const { attempt: createdAttempt } = await startStudentAttempt(testMeta, studentUid, trimmed);
      localStorage.setItem(`${ATTEMPT_STORAGE_PREFIX}${cleanCode}`, createdAttempt.id);
      setAttempt(createdAttempt);
      setResponses([]);
      selectOrRestoreQuestion(createdAttempt.id, 1, []);
      setSelectedIndex(null);
      setValidationHint(null);
      setSaveError(null);
      setPhase('question');
    } catch {
      setNameError('Could not start the test. Check your connection and try again.');
    } finally {
      setStarting(false);
    }
  };

  const handleNext = async () => {
    setValidationHint(null);
    setSaveError(null);

    if (selectedIndex === null) {
      setValidationHint('Choose an answer');
      return;
    }

    if (!attempt || !currentQuestion) return;

    const currentOrder = responses.length + 1;
    const isCorrect = selectedIndex === currentQuestion.correct_index;
    const points = isCorrect ? currentQuestion.level : 0;

    const newResponse: ResponseDoc = {
      teacherId: attempt.teacherId,
      studentUid: attempt.studentUid,
      questionId: currentQuestion.id,
      topic: currentQuestion.topic,
      level: currentQuestion.level,
      order: currentOrder,
      selectedIndex,
      correct: isCorrect,
      points,
    };

    const nextTopicScores: TopicScores = {
      ...attempt.topicScores,
      [currentQuestion.topic]: attempt.topicScores[currentQuestion.topic] + points,
    };

    setSaving(true);
    try {
      let updatedAttempt: AttemptDoc;
      const updatedResponses = [...responses, newResponse];
      if (demoTest) {
        const isFinal = currentOrder >= 12;
        const nextTotal =
          nextTopicScores.fractions +
          nextTopicScores.equations +
          nextTopicScores.percentages +
          nextTopicScores.geometry;
        updatedAttempt = {
          ...attempt,
          status: isFinal ? 'finished' : 'in_progress',
          finishedAt: isFinal ? new Date() : null,
          topicScores: nextTopicScores,
          totalPoints: nextTotal,
        };
        onDemoSaveAttempt?.(updatedAttempt, updatedResponses);
      } else {
        updatedAttempt = await saveStudentResponse(attempt, nextTopicScores, newResponse);
      }
      localStorage.removeItem(`${PENDING_Q_PREFIX}${attempt.id}_${currentOrder}`);

      setAttempt(updatedAttempt);
      setResponses(updatedResponses);
      setSelectedIndex(null);

      if (currentOrder >= 12) {
        setPhase('finished');
      } else {
        selectOrRestoreQuestion(updatedAttempt.id, currentOrder + 1, updatedResponses);
      }
    } catch {
      // Keep the answer selected so the student can retry
      setSaveError("Couldn't save your answer. Check your connection and try again.");
    } finally {
      setSaving(false);
    }
  };

  if (phase === 'loading') {
    return (
      <div className="min-h-screen bg-[#F7F7F4] text-[#1A1C22] flex items-center justify-center p-4">
        <p className="text-sm text-[#5B5F6B]">Loading test...</p>
      </div>
    );
  }

  if (phase === 'invalid') {
    return (
      <div className="min-h-screen bg-[#F7F7F4] text-[#1A1C22] flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-white border border-[#E3E3DD] rounded-[10px] p-6 space-y-2">
          <h1 className="text-xl font-semibold text-[#1A1C22]">Test not found</h1>
          <p className="text-base text-[#5B5F6B] leading-relaxed">
            This link doesn't match a test. Ask your teacher for a new one.
          </p>
        </div>
      </div>
    );
  }

  if (phase === 'auth_blocked') {
    return (
      <div className="min-h-screen bg-[#F7F7F4] text-[#1A1C22] flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-white border border-[#E3E3DD] rounded-[10px] p-6 space-y-3">
          <h1 className="text-xl font-semibold text-[#1A1C22]">Test unavailable right now</h1>
          <p className="text-sm text-[#5B5F6B] leading-relaxed">
            Anonymous student sign-in is not enabled in Firebase Authentication for this project yet. Ask your teacher to enable Anonymous sign-in in Firebase Console.
          </p>
        </div>
      </div>
    );
  }

  if (phase === 'error') {
    return (
      <div className="min-h-screen bg-[#F7F7F4] text-[#1A1C22] flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-white border border-[#E3E3DD] rounded-[10px] p-6 space-y-4">
          <p className="text-base text-[#8A1F11]">{errorMessage ?? 'Could not load this test.'}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="w-full min-h-[48px] px-4 py-3 rounded-[10px] bg-[#2F4BD8] text-white text-base font-medium cursor-pointer"
          >
            Try again
          </button>
        </div>
      </div>
    );
  }

  if (phase === 'finished' && attempt) {
    return (
      <div className="min-h-screen bg-[#F7F7F4] text-[#1A1C22] flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-white border border-[#E3E3DD] rounded-[10px] p-6 space-y-3">
          <h1 className="text-xl font-semibold text-[#1A1C22]">All done</h1>
          <p className="text-base text-[#1A1C22] leading-relaxed">
            Thanks, {attempt.studentName}. Your teacher will see how you did.
          </p>
        </div>
      </div>
    );
  }

  if (phase === 'join' && testMeta) {
    return (
      <div className="min-h-screen bg-[#F7F7F4] text-[#1A1C22] flex flex-col items-center justify-center px-4 py-8">
        <div className="w-full max-w-md bg-white border border-[#E3E3DD] rounded-[10px] p-5 sm:p-6 space-y-5">
          <div className="space-y-1.5">
            <h1 className="text-2xl font-semibold tracking-tight text-[#1A1C22] break-words">
              {testMeta.name}
            </h1>
            <p className="text-sm text-[#5B5F6B]">
              Class 8 Maths, 12 questions, about 10 minutes
            </p>
          </div>

          <form onSubmit={handleStartTest} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="student-first-name" className="block text-sm font-medium text-[#1A1C22]">
                Your first name
              </label>
              <input
                id="student-first-name"
                type="text"
                value={firstName}
                maxLength={30}
                autoComplete="given-name"
                onChange={(e) => {
                  setFirstName(e.target.value);
                  if (nameError) setNameError(null);
                }}
                aria-invalid={Boolean(nameError)}
                placeholder="e.g. Rohan"
                className={`w-full min-h-[48px] px-3.5 py-2.5 bg-white border rounded-[10px] text-base text-[#1A1C22] placeholder:text-[#5B5F6B]/60 focus:outline-none ${
                  nameError
                    ? 'border-[#8A1F11] focus:border-[#8A1F11]'
                    : 'border-[#E3E3DD] focus:border-[#2F4BD8]'
                }`}
              />
              {nameError && (
                <p role="alert" className="text-sm text-[#8A1F11]">
                  {nameError}
                </p>
              )}
            </div>

            <p className="text-sm text-[#5B5F6B]">
              No signup. Your teacher will see how you did.
            </p>

            <button
              type="submit"
              disabled={starting}
              className="w-full min-h-[48px] px-4 py-3 rounded-[10px] bg-[#2F4BD8] text-white text-base font-medium hover:bg-[#253DB8] transition-colors cursor-pointer disabled:opacity-60"
            >
              {starting ? 'Starting...' : 'Start test'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  if (phase === 'question' && currentQuestion && attempt) {
    const currentOrder = responses.length + 1;
    const progressPercent = Math.round((currentOrder / 12) * 100);

    return (
      <div className="min-h-screen bg-[#F7F7F4] text-[#1A1C22] flex flex-col">
        <header className="bg-white border-b border-[#E3E3DD]">
          <div className="max-w-md mx-auto px-4 py-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold text-[#1A1C22] tabular-nums">
                Question {currentOrder} of 12
              </span>
              <span className="text-sm text-[#5B5F6B] truncate">
                {attempt.studentName}
              </span>
            </div>
            <div
              className="w-full h-2 bg-[#E3E3DD] rounded-full overflow-hidden"
              role="progressbar"
              aria-valuenow={currentOrder}
              aria-valuemin={1}
              aria-valuemax={12}
            >
              <div
                className="h-full bg-[#2F4BD8] transition-all duration-150"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>
        </header>

        <main className="flex-1 max-w-md w-full mx-auto px-4 py-6 flex flex-col justify-between gap-6">
          <div className="space-y-5">
            <div>
              <span className="inline-flex items-center px-3 py-1 rounded-[10px] bg-white border border-[#E3E3DD] text-xs font-medium text-[#5B5F6B]">
                {TOPIC_LABELS[currentQuestion.topic]}
              </span>
            </div>

            <h1 className="text-xl font-semibold text-[#1A1C22] leading-snug">
              {currentQuestion.question}
            </h1>

            <div className="space-y-3" role="radiogroup" aria-label="Answer options">
              {currentQuestion.options.map((optionText, idx) => {
                const isSelected = selectedIndex === idx;
                return (
                  <button
                    key={idx}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    disabled={saving}
                    onClick={() => {
                      setSelectedIndex(idx);
                      if (validationHint) setValidationHint(null);
                      if (saveError) setSaveError(null);
                    }}
                    className={`w-full min-h-[52px] px-4 py-3 rounded-[10px] text-left text-base transition-colors flex items-center gap-3 cursor-pointer ${
                      isSelected
                        ? 'bg-[#EEF1FC] border-2 border-[#2F4BD8] text-[#1A1C22] font-medium'
                        : 'bg-white border border-[#E3E3DD] text-[#1A1C22] hover:bg-[#F7F7F4]'
                    }`}
                  >
                    <span
                      className={`w-5 h-5 rounded-full border shrink-0 flex items-center justify-center ${
                        isSelected
                          ? 'border-[#2F4BD8] bg-[#2F4BD8]'
                          : 'border-[#5B5F6B]/50 bg-white'
                      }`}
                      aria-hidden="true"
                    >
                      {isSelected && <span className="w-2 h-2 rounded-full bg-white" />}
                    </span>
                    <span className="leading-snug">{optionText}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-3 pb-2">
            {validationHint && (
              <p role="alert" className="text-sm font-medium text-[#8A1F11]">
                {validationHint}
              </p>
            )}

            {saveError && (
              <div role="alert" className="bg-[#F8D7D3] text-[#8A1F11] text-sm rounded-[10px] px-4 py-3">
                {saveError}
              </div>
            )}

            <button
              type="button"
              onClick={handleNext}
              aria-disabled={selectedIndex === null || saving}
              className={`w-full min-h-[48px] px-4 py-3 rounded-[10px] text-base font-medium transition-colors cursor-pointer ${
                selectedIndex === null
                  ? 'bg-[#2F4BD8]/45 text-white'
                  : 'bg-[#2F4BD8] text-white hover:bg-[#253DB8]'
              } ${saving ? 'opacity-70' : ''}`}
            >
              {saving ? 'Saving...' : 'Next'}
            </button>
          </div>
        </main>
      </div>
    );
  }

  return null;
};
