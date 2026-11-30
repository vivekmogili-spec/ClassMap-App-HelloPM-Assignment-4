import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ChevronDown, ChevronUp } from 'lucide-react';
import { getQuestionById, getScoreLabel, getScoreStyles } from '../lib/adaptive';
import { getAttemptForTeacher } from '../lib/firestoreService';
import {
  AttemptDoc,
  LEVEL_LABELS,
  ResponseDoc,
  TOPICS,
  TOPIC_LABELS,
  TopicKey,
} from '../types/classmap';

interface StudentDetailViewProps {
  teacherId: string;
  testId: string;
  attemptId: string;
  demoData?: { attempt: AttemptDoc; responses: ResponseDoc[] } | null;
  onBack: () => void;
}

export const StudentDetailView: React.FC<StudentDetailViewProps> = ({
  teacherId,
  attemptId,
  demoData,
  onBack,
}) => {
  const [attempt, setAttempt] = useState<AttemptDoc | null>(demoData?.attempt ?? null);
  const [responses, setResponses] = useState<ResponseDoc[]>(demoData?.responses ?? []);
  const [loading, setLoading] = useState(!demoData);
  const [error, setError] = useState<string | null>(null);
  const [expandedOrders, setExpandedOrders] = useState<Record<number, boolean>>({});

  useEffect(() => {
    if (demoData) {
      setAttempt(demoData.attempt);
      setResponses(demoData.responses);
      setLoading(false);
      setError(null);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);

    getAttemptForTeacher(attemptId, teacherId)
      .then((res) => {
        if (cancelled) return;
        if (!res) {
          setError('Student record not found.');
        } else {
          setAttempt(res.attempt);
          setResponses(res.responses);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setError('Could not load student details. Check your connection and try again.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [attemptId, teacherId, demoData]);

  const weakTopics = useMemo(() => {
    if (!attempt) return [];
    return TOPICS.filter((t) => attempt.topicScores[t] <= 3).map((t) => TOPIC_LABELS[t]);
  }, [attempt]);

  const levelSummary = useMemo(() => {
    let easy = 0;
    let medium = 0;
    let hard = 0;
    for (const r of responses) {
      if (!r.correct) continue;
      if (r.level === 1) easy += 1;
      else if (r.level === 2) medium += 1;
      else if (r.level === 3) hard += 1;
    }
    return { easy, medium, hard };
  }, [responses]);

  const responsesByTopic = useMemo(() => {
    const grouped: Record<TopicKey, ResponseDoc[]> = {
      fractions: [],
      equations: [],
      percentages: [],
      geometry: [],
    };
    for (const r of responses) {
      grouped[r.topic]?.push(r);
    }
    for (const t of TOPICS) {
      grouped[t].sort((a, b) => a.order - b.order);
    }
    return grouped;
  }, [responses]);

  const toggleExpand = (order: number) => {
    setExpandedOrders((prev) => ({ ...prev, [order]: !prev[order] }));
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F7F7F4] text-[#1A1C22] flex items-center justify-center p-4">
        <p className="text-sm text-[#5B5F6B]">Loading student details...</p>
      </div>
    );
  }

  if (error || !attempt) {
    return (
      <div className="min-h-screen bg-[#F7F7F4] text-[#1A1C22] flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-white border border-[#E3E3DD] rounded-[10px] p-6 space-y-4">
          <p className="text-base text-[#8A1F11]">{error ?? 'Student record not found.'}</p>
          <button
            type="button"
            onClick={onBack}
            className="w-full min-h-[48px] px-4 py-3 rounded-[10px] bg-[#2F4BD8] text-white text-base font-medium cursor-pointer"
          >
            Back to class map
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F7F7F4] text-[#1A1C22]">
      <header className="border-b border-[#E3E3DD] bg-white">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 min-h-[56px] flex items-center">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 min-h-[44px] pr-3 text-sm font-medium text-[#5B5F6B] hover:text-[#1A1C22] cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Back to class map</span>
          </button>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-[#1A1C22]">
              {attempt.studentName}
            </h1>
            {attempt.isSample && (
              <span className="text-sm text-[#5B5F6B]">Sample</span>
            )}
          </div>
          <p className="text-base text-[#5B5F6B]">
            {weakTopics.length > 0
              ? `Weak in: ${weakTopics.join(', ')}`
              : 'No weak topics'}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {TOPICS.map((topic) => {
            const pts = attempt.topicScores[topic];
            const label = getScoreLabel(pts);
            const styles = getScoreStyles(label);
            const topicResponses = responsesByTopic[topic];

            return (
              <section
                key={topic}
                className="bg-white border border-[#E3E3DD] rounded-[10px] p-4 sm:p-5 space-y-3"
              >
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#E3E3DD]">
                  <h2 className="text-base font-semibold text-[#1A1C22]">
                    {TOPIC_LABELS[topic]}
                  </h2>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-sm font-semibold text-[#1A1C22] tabular-nums">
                      {pts} / 8 pts
                    </span>
                    <span
                      className={`px-2.5 py-1 rounded-[6px] text-xs font-semibold ${styles.bg} ${styles.text}`}
                    >
                      {label}
                    </span>
                  </div>
                </div>

                {topicResponses.length === 0 ? (
                  <p className="text-sm text-[#5B5F6B]">No questions answered in this topic.</p>
                ) : (
                  <div className="divide-y divide-[#E3E3DD]">
                    {topicResponses.map((r, idx) => {
                      const q = getQuestionById(r.questionId);
                      const isExpanded = Boolean(expandedOrders[r.order]);
                      const levelName = LEVEL_LABELS[r.level];
                      const outcomeLabel = r.correct ? 'Correct' : 'Wrong';
                      const studentChoice = q?.options[r.selectedIndex] ?? `Option ${r.selectedIndex + 1}`;
                      const correctChoice = q ? q.options[q.correct_index] : '';

                      return (
                        <div key={r.order} className="py-1">
                          <button
                            type="button"
                            onClick={() => toggleExpand(r.order)}
                            aria-expanded={isExpanded}
                            className="w-full min-h-[44px] py-2 flex items-center justify-between gap-2 text-left cursor-pointer"
                          >
                            <span className="text-sm font-medium text-[#1A1C22]">
                              Q{idx + 1}, {levelName} -{' '}
                              <span className={r.correct ? 'text-[#1B5428]' : 'text-[#8A1F11]'}>
                                {outcomeLabel}
                              </span>
                            </span>
                            {isExpanded ? (
                              <ChevronUp className="w-4 h-4 text-[#5B5F6B] shrink-0" aria-hidden="true" />
                            ) : (
                              <ChevronDown className="w-4 h-4 text-[#5B5F6B] shrink-0" aria-hidden="true" />
                            )}
                          </button>

                          {isExpanded && q && (
                            <div className="pb-3 pt-1 space-y-1.5 text-sm">
                              <p className="text-[#1A1C22] font-medium">{q.question}</p>
                              <p className={r.correct ? 'text-[#1B5428]' : 'text-[#8A1F11]'}>
                                Student answer: {studentChoice}
                              </p>
                              {!r.correct && (
                                <p className="text-[#1B5428]">
                                  Correct answer: {correctChoice}
                                </p>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })}
        </div>

        <div className="bg-white border border-[#E3E3DD] rounded-[10px] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <p className="text-sm font-medium text-[#1A1C22] tabular-nums">
            Correct: {levelSummary.easy} easy, {levelSummary.medium} medium, {levelSummary.hard} hard
          </p>

          <button
            type="button"
            onClick={onBack}
            className="w-full sm:w-auto min-h-[48px] px-5 py-3 rounded-[10px] bg-[#2F4BD8] text-white text-base font-medium hover:bg-[#253DB8] transition-colors cursor-pointer"
          >
            Back to class map
          </button>
        </div>
      </main>
    </div>
  );
};
