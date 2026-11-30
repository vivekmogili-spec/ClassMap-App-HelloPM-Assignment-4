import React from 'react';
import { ArrowRight } from 'lucide-react';
import { AttemptDoc, TestDoc } from '../types/classmap';
import { ClassPerformanceDashboard } from './ClassPerformanceDashboard';

interface TeacherDashboardProps {
  teacherName: string;
  tests: TestDoc[];
  attempts: AttemptDoc[];
  loading: boolean;
  error: string | null;
  demoMode?: boolean;
  onCreateTest: () => void;
  onViewMap: (testId: string) => void;
  onSelectStudent: (testId: string, attemptId: string) => void;
  onSignOut: () => void;
}

function formatDate(date: Date | null): string {
  if (!date) return 'Just now';
  return date.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export const TeacherDashboard: React.FC<TeacherDashboardProps> = ({
  teacherName,
  tests,
  attempts,
  loading,
  error,
  demoMode = false,
  onCreateTest,
  onViewMap,
  onSelectStudent,
  onSignOut,
}) => {
  const getFinishedCounts = (testId: string) => {
    const testAttempts = attempts.filter((a) => a.testId === testId && a.status === 'finished');
    const realFinished = testAttempts.filter((a) => !a.isSample).length;
    const sampleFinished = testAttempts.filter((a) => a.isSample).length;
    return { realFinished, sampleFinished };
  };

  return (
    <div className="min-h-screen bg-[#F7F7F4] text-[#1A1C22]">
      <header className="border-b border-[#E3E3DD] bg-white">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 min-h-[56px] flex items-center justify-between gap-4">
          <span className="text-base font-semibold tracking-tight text-[#1A1C22] whitespace-nowrap">
            ClassMap
          </span>
          <div className="flex items-center gap-3 min-w-0">
            <span className="text-sm text-[#5B5F6B] truncate">{teacherName}</span>
            <button
              type="button"
              onClick={onSignOut}
              className="min-h-[44px] px-2 text-sm text-[#5B5F6B] hover:text-[#1A1C22] whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign out
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-[#1A1C22]">
              Class 8 Maths
            </h1>
          </div>

          {(loading || tests.length > 0) && (
            <button
              type="button"
              onClick={onCreateTest}
              className="w-full sm:w-auto min-h-[48px] px-5 py-3 rounded-[10px] bg-[#2F4BD8] text-white text-base font-medium hover:bg-[#253DB8] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Create test
            </button>
          )}
        </div>

        {demoMode && (
          <div className="bg-[#FCE7B2] text-[#6B4200] text-sm rounded-[10px] px-4 py-3 font-medium">
            Browser-only demo workspace. Changes stay in this browser; sign out and sign in with Google to save tests and share live student links.
          </div>
        )}

        {error && (
          <div role="alert" className="bg-[#F8D7D3] text-[#8A1F11] text-sm rounded-[10px] px-4 py-3">
            {error}
          </div>
        )}

        <section className="space-y-3" aria-labelledby="your-tests-heading">
          <h2 id="your-tests-heading" className="text-sm font-medium text-[#5B5F6B]">
            Your tests
          </h2>

          {loading ? (
            <div className="bg-white border border-[#E3E3DD] rounded-[10px] p-6 text-sm text-[#5B5F6B]">
              Loading your tests...
            </div>
          ) : tests.length === 0 ? (
            <div className="bg-white border border-[#E3E3DD] rounded-[10px] p-6 space-y-4">
              <p className="text-base text-[#1A1C22]">
                Create your first test to see where your class is stuck.
              </p>
              <button
                type="button"
                onClick={onCreateTest}
                className="w-full sm:w-auto min-h-[48px] px-5 py-3 rounded-[10px] bg-[#2F4BD8] text-white text-base font-medium hover:bg-[#253DB8] transition-colors cursor-pointer"
              >
                Create test
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {tests.map((test) => {
                const { realFinished, sampleFinished } = getFinishedCounts(test.id);
                const finishedCount = realFinished > 0 ? realFinished : sampleFinished;
                const isSampleOnly = realFinished === 0 && sampleFinished > 0;
                return (
                  <div
                    key={test.id}
                    className="bg-white border border-[#E3E3DD] rounded-[10px] p-4 sm:p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-1.5">
                      <h3 className="text-base font-semibold text-[#1A1C22] break-words">
                        {test.name}
                      </h3>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-[#5B5F6B]">
                        <span>{formatDate(test.createdAt)}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">
                          {finishedCount} {finishedCount === 1 ? 'student' : 'students'} finished
                          {isSampleOnly ? ' (sample)' : ''}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-1 border-t border-[#E3E3DD]">
                      <a
                        href={`#/map/${test.id}`}
                        onClick={(e) => {
                          e.preventDefault();
                          onViewMap(test.id);
                        }}
                        className="inline-flex items-center gap-1.5 min-h-[44px] text-sm font-medium text-[#2F4BD8] hover:underline"
                      >
                        <span>View class map</span>
                        <ArrowRight className="w-4 h-4" aria-hidden="true" />
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {!loading && (tests.length > 0 || attempts.length > 0) && (
          <ClassPerformanceDashboard
            tests={tests}
            attempts={attempts}
            onSelectStudent={onSelectStudent}
            onOpenClassMap={onViewMap}
          />
        )}
      </main>
    </div>
  );
};
