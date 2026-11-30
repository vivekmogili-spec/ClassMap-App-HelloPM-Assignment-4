import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Check, Copy } from 'lucide-react';
import { getScoreLabel, getScoreStyles } from '../lib/adaptive';
import {
  getTestById,
  loadSampleClassForTest,
  removeSampleClassForTest,
  subscribeTestAttempts,
} from '../lib/firestoreService';
import {
  AttemptDoc,
  TOPICS,
  TOPIC_LABELS,
  TestDoc,
  TopicKey,
} from '../types/classmap';
import { ClassPerformanceDashboard } from './ClassPerformanceDashboard';

interface ClassMapViewProps {
  teacherId: string;
  testId: string;
  initialTest?: TestDoc | null;
  initialAttempts?: AttemptDoc[];
  demoMode?: boolean;
  onDemoLoadSample?: (testId: string) => void;
  onDemoRemoveSample?: (testId: string) => void;
  onSelectStudent: (attemptId: string) => void;
  onBack: () => void;
}

type SortKey = 'student' | TopicKey | 'total';

export const ClassMapView: React.FC<ClassMapViewProps> = ({
  teacherId,
  testId,
  initialTest,
  initialAttempts,
  demoMode = false,
  onDemoLoadSample,
  onDemoRemoveSample,
  onSelectStudent,
  onBack,
}) => {
  const [test, setTest] = useState<TestDoc | null>(initialTest ?? null);
  const [loadingTest, setLoadingTest] = useState(!initialTest);
  const [attempts, setAttempts] = useState<AttemptDoc[]>(() => initialAttempts ?? []);
  const [loadingAttempts, setLoadingAttempts] = useState(!initialAttempts && !demoMode);
  const [error, setError] = useState<string | null>(null);

  const [sortBy, setSortBy] = useState<SortKey>('student');
  const [viewMode, setViewMode] = useState<'heatmap' | 'table'>('heatmap');
  const [showSample, setShowSample] = useState<boolean>(false);
  const [sampleToggledByUser, setSampleToggledByUser] = useState<boolean>(false);
  const [sampleBusy, setSampleBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (initialTest && initialTest.id === testId) {
      setTest(initialTest);
      setLoadingTest(false);
      return;
    }
    let cancelled = false;
    setLoadingTest(true);
    getTestById(testId)
      .then((loaded) => {
        if (cancelled) return;
        if (!loaded) {
          setError('Test not found.');
        } else {
          setTest(loaded);
        }
      })
      .catch(() => {
        if (!cancelled) setError('Could not load test details.');
      })
      .finally(() => {
        if (!cancelled) setLoadingTest(false);
      });
    return () => {
      cancelled = true;
    };
  }, [testId, initialTest]);

  useEffect(() => {
    if (demoMode) {
      setAttempts(initialAttempts ?? []);
      setLoadingAttempts(false);
      return;
    }
    setLoadingAttempts(true);
    const unsub = subscribeTestAttempts(
      teacherId,
      testId,
      (items) => {
        setAttempts(items);
        setLoadingAttempts(false);
      },
      (err) => {
        setError(err.message || 'Could not load student results.');
        setLoadingAttempts(false);
      },
    );
    return () => unsub();
  }, [teacherId, testId, demoMode, initialAttempts]);

  const realFinishedAttempts = useMemo(
    () => attempts.filter((a) => !a.isSample && a.status === 'finished'),
    [attempts],
  );
  const sampleAttempts = useMemo(() => attempts.filter((a) => a.isSample), [attempts]);
  const hasRealFinished = realFinishedAttempts.length > 0;
  const hasSample = sampleAttempts.length > 0;

  // Default showSample: off once real finished attempts exist, on when only sample data exists
  useEffect(() => {
    if (!sampleToggledByUser) {
      setShowSample(hasSample && !hasRealFinished);
    }
  }, [hasSample, hasRealFinished, sampleToggledByUser]);

  const visibleFinished = useMemo(() => {
    const pool = attempts.filter((a) => a.status === 'finished' && (showSample || !a.isSample));
    return [...pool].sort((a, b) => {
      if (sortBy === 'student') {
        return a.studentName.localeCompare(b.studentName);
      }
      if (sortBy === 'total') {
        if (a.totalPoints !== b.totalPoints) return a.totalPoints - b.totalPoints;
        return a.studentName.localeCompare(b.studentName);
      }
      const diff = a.topicScores[sortBy] - b.topicScores[sortBy];
      if (diff !== 0) return diff;
      return a.studentName.localeCompare(b.studentName);
    });
  }, [attempts, showSample, sortBy]);

  const inProgressStudents = useMemo(
    () =>
      attempts
        .filter((a) => a.status === 'in_progress' && !a.isSample)
        .sort((a, b) => a.studentName.localeCompare(b.studentName)),
    [attempts],
  );

  const summary = useMemo(() => {
    const total = visibleFinished.length;
    const weakCounts: Record<TopicKey, number> = {
      fractions: 0,
      equations: 0,
      percentages: 0,
      geometry: 0,
    };
    const weakAllFourNames: string[] = [];

    for (const student of visibleFinished) {
      let weakTopicCount = 0;
      for (const t of TOPICS) {
        if (student.topicScores[t] <= 3) {
          weakCounts[t] += 1;
          weakTopicCount += 1;
        }
      }
      if (weakTopicCount === 4) {
        weakAllFourNames.push(student.studentName);
      }
    }

    let weakestTopic: TopicKey | null = null;
    let maxWeak = -1;
    for (const t of TOPICS) {
      if (weakCounts[t] > maxWeak) {
        maxWeak = weakCounts[t];
        weakestTopic = t;
      }
    }

    return {
      total,
      weakCounts,
      weakestTopic,
      maxWeak,
      weakAllFourNames,
    };
  }, [visibleFinished]);

  const sortLabel = useMemo(() => {
    if (sortBy === 'student') return 'Sorted by: Student (A-Z)';
    if (sortBy === 'total') return 'Sorted by: Total (lowest first)';
    return `Sorted by: ${TOPIC_LABELS[sortBy]} (weakest first)`;
  }, [sortBy]);

  const handleCopyLink = async () => {
    if (!test) return;
    const shareUrl = `${window.location.origin}/#/t/${test.shareCode}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
    } catch {
      const el = document.createElement('textarea');
      el.value = shareUrl;
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      document.body.removeChild(el);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const handleLoadSample = async () => {
    setError(null);
    if (demoMode && onDemoLoadSample) {
      onDemoLoadSample(testId);
      setSampleToggledByUser(true);
      setShowSample(true);
      return;
    }
    setSampleBusy(true);
    try {
      await loadSampleClassForTest(testId, teacherId);
      setSampleToggledByUser(true);
      setShowSample(true);
    } catch {
      setError('Could not load sample class. Check your connection and try again.');
    } finally {
      setSampleBusy(false);
    }
  };

  const handleRemoveSample = async () => {
    setError(null);
    if (demoMode && onDemoRemoveSample) {
      onDemoRemoveSample(testId);
      setSampleToggledByUser(false);
      setShowSample(false);
      return;
    }
    setSampleBusy(true);
    try {
      await removeSampleClassForTest(testId, teacherId);
      setSampleToggledByUser(false);
      setShowSample(false);
    } catch {
      setError('Could not remove sample class. Try again.');
    } finally {
      setSampleBusy(false);
    }
  };

  if (loadingTest) {
    return (
      <div className="min-h-screen bg-[#F7F7F4] text-[#1A1C22] flex items-center justify-center p-4">
        <p className="text-sm text-[#5B5F6B]">Loading class map...</p>
      </div>
    );
  }

  if (!test) {
    return (
      <div className="min-h-screen bg-[#F7F7F4] text-[#1A1C22] flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-white border border-[#E3E3DD] rounded-[10px] p-6 space-y-4">
          <p className="text-base text-[#8A1F11]">{error ?? 'Test not found.'}</p>
          <button
            type="button"
            onClick={onBack}
            className="w-full min-h-[48px] px-4 py-3 rounded-[10px] bg-[#2F4BD8] text-white text-base font-medium cursor-pointer"
          >
            Back to dashboard
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F7F7F4] text-[#1A1C22]">
      <header className="border-b border-[#E3E3DD] bg-white">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 min-h-[56px] flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 min-h-[44px] pr-3 text-sm font-medium text-[#5B5F6B] hover:text-[#1A1C22] cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Back to dashboard</span>
          </button>

          <a
            href={`#/share/${test.id}`}
            className="inline-flex items-center min-h-[44px] px-3 text-sm font-medium text-[#2F4BD8] hover:underline whitespace-nowrap shrink-0"
          >
            Share link
          </a>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-2xl font-semibold tracking-tight text-[#1A1C22] break-words">
              {test.name}
            </h1>
            <p className="text-sm text-[#5B5F6B]">{test.classSubject}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!hasSample ? (
              <button
                type="button"
                onClick={handleLoadSample}
                disabled={sampleBusy}
                className="min-h-[44px] px-4 py-2 rounded-[10px] bg-white border border-[#E3E3DD] text-sm font-medium text-[#1A1C22] hover:bg-[#F7F7F4] transition-colors cursor-pointer disabled:opacity-60"
              >
                {sampleBusy ? 'Loading sample...' : 'Load sample class'}
              </button>
            ) : (
              <>
                <label className="inline-flex items-center gap-2 min-h-[44px] px-3 py-2 rounded-[10px] bg-white border border-[#E3E3DD] text-sm text-[#1A1C22] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showSample}
                    onChange={(e) => {
                      setSampleToggledByUser(true);
                      setShowSample(e.target.checked);
                    }}
                    className="w-4 h-4 accent-[#2F4BD8]"
                  />
                  <span>Show sample students</span>
                </label>

                <button
                  type="button"
                  onClick={handleRemoveSample}
                  disabled={sampleBusy}
                  className="min-h-[44px] px-4 py-2 rounded-[10px] bg-white border border-[#E3E3DD] text-sm font-medium text-[#8A1F11] hover:bg-[#F8D7D3]/40 transition-colors cursor-pointer disabled:opacity-60"
                >
                  {sampleBusy ? 'Removing...' : 'Remove sample class'}
                </button>
              </>
            )}

            <button
              type="button"
              onClick={handleCopyLink}
              className="inline-flex items-center gap-2 min-h-[48px] px-4 py-2.5 rounded-[10px] bg-[#2F4BD8] text-white text-sm font-medium hover:bg-[#253DB8] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="w-4 h-4" aria-hidden="true" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4" aria-hidden="true" />
                  <span>Copy link</span>
                </>
              )}
            </button>
          </div>
        </div>

        {showSample && hasSample && (
          <div className="bg-[#FCE7B2] text-[#6B4200] rounded-[10px] px-4 py-3 text-sm font-medium">
            Sample data, not real students
          </div>
        )}

        {error && (
          <div role="alert" className="bg-[#F8D7D3] text-[#8A1F11] text-sm rounded-[10px] px-4 py-3">
            {error}
          </div>
        )}

        {loadingAttempts ? (
          <div className="bg-white border border-[#E3E3DD] rounded-[10px] p-6 text-sm text-[#5B5F6B]">
            Loading student results...
          </div>
        ) : visibleFinished.length === 0 ? (
          <div className="bg-white border border-[#E3E3DD] rounded-[10px] p-6 space-y-4">
            <p className="text-base text-[#1A1C22]">
              No one has finished yet. Share the link and check back.
            </p>
            <p className="text-sm text-[#5B5F6B]">
              Use Copy link above to send the test to your class, or Load sample class to preview the map.
            </p>
          </div>
        ) : (
          <>
            <section className="grid grid-cols-1 sm:grid-cols-2 gap-3" aria-label="Class summary">
              <div className="bg-white border border-[#E3E3DD] rounded-[10px] p-4 sm:p-5 space-y-1">
                <p className="text-sm font-medium text-[#5B5F6B]">Weakest topic</p>
                {summary.weakestTopic && summary.maxWeak > 0 ? (
                  <>
                    <p className="text-xl font-semibold text-[#1A1C22]">
                      {TOPIC_LABELS[summary.weakestTopic]}
                    </p>
                    <p className="text-sm text-[#8A1F11] tabular-nums">
                      {summary.maxWeak} of {summary.total} weak
                    </p>
                  </>
                ) : (
                  <>
                    <p className="text-xl font-semibold text-[#1A1C22]">None</p>
                    <p className="text-sm text-[#1B5428] tabular-nums">
                      0 of {summary.total} weak
                    </p>
                  </>
                )}
              </div>

              <div className="bg-white border border-[#E3E3DD] rounded-[10px] p-4 sm:p-5 space-y-1">
                <p className="text-sm font-medium text-[#5B5F6B]">Weak in all four</p>
                <p className="text-xl font-semibold text-[#1A1C22] tabular-nums">
                  {summary.weakAllFourNames.length}
                </p>
                <p className="text-sm text-[#5B5F6B] break-words">
                  {summary.weakAllFourNames.length > 0
                    ? summary.weakAllFourNames.join(', ')
                    : 'No students weak in all four topics'}
                </p>
              </div>
            </section>

            <section className="space-y-4" aria-label="Class map visualizations and score table">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="inline-flex items-center gap-1 p-1 bg-white border border-[#E3E3DD] rounded-[10px]">
                  <button
                    type="button"
                    onClick={() => setViewMode('heatmap')}
                    className={`min-h-[38px] px-3 py-1.5 rounded-[8px] text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      viewMode === 'heatmap'
                        ? 'bg-[#2F4BD8] text-white'
                        : 'text-[#5B5F6B] hover:text-[#1A1C22]'
                    }`}
                  >
                    Heatmap &amp; averages
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('table')}
                    className={`min-h-[38px] px-3 py-1.5 rounded-[8px] text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      viewMode === 'table'
                        ? 'bg-[#2F4BD8] text-white'
                        : 'text-[#5B5F6B] hover:text-[#1A1C22]'
                    }`}
                  >
                    Score table
                  </button>
                </div>

                {viewMode === 'table' && (
                  <p className="text-sm text-[#5B5F6B]">{sortLabel}</p>
                )}
              </div>

              {viewMode === 'heatmap' ? (
                <ClassPerformanceDashboard
                  tests={[test]}
                  attempts={attempts}
                  fixedTestId={test.id}
                  externalShowSample={showSample}
                  hideControlsBar
                  onSelectStudent={(_tId, attemptId) => onSelectStudent(attemptId)}
                />
              ) : (
                <>
                  <div className="flex flex-wrap items-center gap-3 text-sm">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="inline-block w-3 h-3 rounded-[3px] bg-[#F8D7D3] border border-[#8A1F11]/20" aria-hidden="true" />
                      <span className="text-[#1A1C22]">Weak 0-3</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="inline-block w-3 h-3 rounded-[3px] bg-[#FCE7B2] border border-[#6B4200]/20" aria-hidden="true" />
                      <span className="text-[#1A1C22]">Okay 4-5</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="inline-block w-3 h-3 rounded-[3px] bg-[#CDE8D1] border border-[#1B5428]/20" aria-hidden="true" />
                      <span className="text-[#1A1C22]">Strong 8</span>
                    </span>
                    <span className="text-[#5B5F6B]">Max 8 pts per topic</span>
                  </div>

                  <p className="text-xs text-[#5B5F6B] sm:hidden">
                    Swipe table sideways to see all 4 topics and total.
                  </p>

                  <div className="bg-white border border-[#E3E3DD] rounded-[10px] overflow-x-auto">
                    <table className="w-full border-collapse text-left min-w-[580px]">
                  <thead>
                    <tr className="border-b border-[#E3E3DD] bg-[#F7F7F4]/60">
                      <th scope="col" className="sticky left-0 z-10 bg-[#F7F7F4] p-0 border-r border-[#E3E3DD]">
                        <button
                          type="button"
                          onClick={() => setSortBy('student')}
                          className={`w-full min-h-[44px] px-3.5 py-2.5 text-left text-sm font-semibold cursor-pointer ${
                            sortBy === 'student' ? 'text-[#2F4BD8]' : 'text-[#1A1C22]'
                          }`}
                        >
                          Student
                        </button>
                      </th>
                      {TOPICS.map((topic) => (
                        <th key={topic} scope="col" className="p-0">
                          <button
                            type="button"
                            onClick={() => setSortBy(topic)}
                            className={`w-full min-h-[44px] px-3 py-2.5 text-left text-sm font-semibold cursor-pointer ${
                              sortBy === topic ? 'text-[#2F4BD8]' : 'text-[#1A1C22]'
                            }`}
                          >
                            {TOPIC_LABELS[topic]}
                          </button>
                        </th>
                      ))}
                      <th scope="col" className="p-0">
                        <button
                          type="button"
                          onClick={() => setSortBy('total')}
                          className={`w-full min-h-[44px] px-3 py-2.5 text-left text-sm font-semibold cursor-pointer ${
                            sortBy === 'total' ? 'text-[#2F4BD8]' : 'text-[#1A1C22]'
                          }`}
                        >
                          Total (/32)
                        </button>
                      </th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-[#E3E3DD]">
                    {visibleFinished.map((student) => (
                      <tr
                        key={student.id}
                        className="hover:bg-[#F7F7F4]/70 transition-colors"
                      >
                        <td className="sticky left-0 z-10 bg-white border-r border-[#E3E3DD] p-0">
                          <button
                            type="button"
                            onClick={() => onSelectStudent(student.id)}
                            className="w-full min-h-[48px] px-3.5 py-2.5 text-left text-sm font-medium text-[#1A1C22] hover:text-[#2F4BD8] flex items-center justify-between gap-2 cursor-pointer"
                          >
                            <span className="truncate">{student.studentName}</span>
                            {student.isSample && (
                              <span className="text-xs text-[#5B5F6B] font-normal shrink-0">
                                Sample
                              </span>
                            )}
                          </button>
                        </td>

                        {TOPICS.map((topic) => {
                          const pts = student.topicScores[topic];
                          const label = getScoreLabel(pts);
                          const styles = getScoreStyles(label);
                          return (
                            <td key={topic} className="p-1.5">
                              <button
                                type="button"
                                onClick={() => onSelectStudent(student.id)}
                                className={`w-full min-h-[44px] px-2.5 py-1.5 rounded-[8px] text-left flex flex-col justify-center cursor-pointer ${styles.bg} ${styles.text}`}
                              >
                                <span className="text-sm font-semibold tabular-nums leading-tight">
                                  {pts} pts
                                </span>
                                <span className="text-xs leading-tight">{label}</span>
                              </button>
                            </td>
                          );
                        })}

                        <td className="px-3 py-2.5 text-sm font-semibold text-[#1A1C22] tabular-nums">
                          {student.totalPoints}
                        </td>
                      </tr>
                    ))}
                  </tbody>

                  <tfoot>
                    <tr className="border-t-2 border-[#E3E3DD] bg-[#F7F7F4]">
                      <th
                        scope="row"
                        className="sticky left-0 z-10 bg-[#F7F7F4] border-r border-[#E3E3DD] px-3.5 py-3 text-left text-sm font-semibold text-[#1A1C22]"
                      >
                        Weak
                      </th>
                      {TOPICS.map((topic) => (
                        <td
                          key={topic}
                          className="px-3 py-3 text-sm font-semibold text-[#1A1C22] tabular-nums"
                        >
                          {summary.weakCounts[topic]} of {summary.total}
                        </td>
                      ))}
                      <td className="px-3 py-3 text-sm text-[#5B5F6B]">
                        &mdash;
                      </td>
                    </tr>
                  </tfoot>
                    </table>
                  </div>
                </>
              )}
            </section>
          </>
        )}

        <section className="space-y-2 pt-2" aria-label="Students in progress">
          <h2 className="text-sm font-medium text-[#5B5F6B] tabular-nums">
            In progress ({inProgressStudents.length})
          </h2>
          {inProgressStudents.length === 0 ? (
            <p className="text-sm text-[#5B5F6B]">No students currently taking the test.</p>
          ) : (
            <div className="space-y-1">
              <p className="text-sm text-[#1A1C22]">
                {inProgressStudents.map((s) => s.studentName).join(', ')}
              </p>
              <p className="text-xs text-[#5B5F6B]">
                Scores appear in the table above once a student finishes all 12 questions.
              </p>
            </div>
          )}
        </section>
      </main>
    </div>
  );
};
