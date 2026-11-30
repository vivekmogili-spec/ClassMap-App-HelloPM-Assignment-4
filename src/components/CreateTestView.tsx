import React, { useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { createTest } from '../lib/firestoreService';
import { TOPICS, TOPIC_LABELS, TestDoc } from '../types/classmap';

interface CreateTestViewProps {
  teacherId: string;
  onDemoCreate?: (name: string, classSubject: string) => TestDoc;
  onCreated: (test: TestDoc) => void;
  onBack: () => void;
}

export const CreateTestView: React.FC<CreateTestViewProps> = ({
  teacherId,
  onDemoCreate,
  onCreated,
  onBack,
}) => {
  const [name, setName] = useState('Unit 1 check');
  const [classSubject, setClassSubject] = useState('Class 8, Maths');
  const [nameError, setNameError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setNameError(null);
    setSubmitError(null);

    const trimmedName = name.trim();
    if (!trimmedName) {
      setNameError('Enter a test name.');
      return;
    }

    setSubmitting(true);
    try {
      const created = onDemoCreate
        ? onDemoCreate(trimmedName, classSubject)
        : await createTest(teacherId, trimmedName, classSubject);
      onCreated(created);
    } catch {
      setSubmitError('Could not create the test. Check your connection and try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F7F4] text-[#1A1C22]">
      <header className="border-b border-[#E3E3DD] bg-white">
        <div className="max-w-xl mx-auto px-4 sm:px-6 min-h-[56px] flex items-center">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 min-h-[44px] pr-3 text-sm font-medium text-[#5B5F6B] hover:text-[#1A1C22] cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Back to dashboard</span>
          </button>
        </div>
      </header>

      <main className="max-w-xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        <h1 className="text-2xl font-semibold tracking-tight text-[#1A1C22]">
          Create test
        </h1>

        <form onSubmit={handleSubmit} className="bg-white border border-[#E3E3DD] rounded-[10px] p-5 space-y-5">
          {submitError && (
            <div role="alert" className="bg-[#F8D7D3] text-[#8A1F11] text-sm rounded-[10px] px-4 py-3">
              {submitError}
            </div>
          )}

          <div className="space-y-1.5">
            <label htmlFor="test-name" className="block text-sm font-medium text-[#1A1C22]">
              Test name
            </label>
            <input
              id="test-name"
              type="text"
              value={name}
              maxLength={80}
              onChange={(e) => {
                setName(e.target.value);
                if (nameError) setNameError(null);
              }}
              aria-invalid={Boolean(nameError)}
              className={`w-full min-h-[48px] px-3.5 py-2.5 bg-white border rounded-[10px] text-base text-[#1A1C22] focus:outline-none ${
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

          <div className="space-y-1.5">
            <label htmlFor="class-subject" className="block text-sm font-medium text-[#1A1C22]">
              Class and subject
            </label>
            <input
              id="class-subject"
              type="text"
              value={classSubject}
              maxLength={80}
              onChange={(e) => setClassSubject(e.target.value)}
              className="w-full min-h-[48px] px-3.5 py-2.5 bg-white border border-[#E3E3DD] rounded-[10px] text-base text-[#1A1C22] focus:outline-none focus:border-[#2F4BD8]"
            />
          </div>

          <div className="space-y-2">
            <span className="block text-sm font-medium text-[#1A1C22]">
              Topics included
            </span>
            <div className="flex flex-wrap gap-2">
              {TOPICS.map((topic) => (
                <span
                  key={topic}
                  className="inline-flex items-center px-3 py-1.5 rounded-[10px] bg-[#F7F7F4] border border-[#E3E3DD] text-sm font-medium text-[#1A1C22]"
                >
                  {TOPIC_LABELS[topic]}
                </span>
              ))}
            </div>
          </div>

          <div className="bg-[#F7F7F4] border border-[#E3E3DD] rounded-[10px] p-4 text-sm text-[#5B5F6B] leading-relaxed">
            Each student answers 12 questions, 3 per topic. Questions get harder after a right answer and easier after a wrong one. About 10 minutes on a phone.
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full min-h-[48px] px-4 py-3 rounded-[10px] bg-[#2F4BD8] text-white text-base font-medium hover:bg-[#253DB8] transition-colors cursor-pointer disabled:opacity-60"
          >
            {submitting ? 'Creating test...' : 'Create test and get link'}
          </button>
        </form>
      </main>
    </div>
  );
};
