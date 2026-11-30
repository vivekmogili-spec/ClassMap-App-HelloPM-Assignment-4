import React, { useEffect, useState } from 'react';
import { ArrowLeft, Check, Copy } from 'lucide-react';
import { getTestById } from '../lib/firestoreService';
import { TestDoc } from '../types/classmap';

interface ShareTestViewProps {
  testId: string;
  initialTest?: TestDoc | null;
  demoMode?: boolean;
  onGoToMap: (testId: string) => void;
  onBack: () => void;
}

export const ShareTestView: React.FC<ShareTestViewProps> = ({
  testId,
  initialTest,
  demoMode = false,
  onGoToMap,
  onBack,
}) => {
  const [test, setTest] = useState<TestDoc | null>(initialTest ?? null);
  const [loading, setLoading] = useState(!initialTest);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (initialTest && initialTest.id === testId) {
      setTest(initialTest);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);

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
        if (!cancelled) {
          setError('Could not load test details. Try again.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [testId, initialTest]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F7F7F4] text-[#1A1C22] flex items-center justify-center p-4">
        <p className="text-sm text-[#5B5F6B]">Loading test link...</p>
      </div>
    );
  }

  if (error || !test) {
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

  const baseUrl = `${window.location.origin}${window.location.pathname === '/' ? '' : window.location.pathname}`;
  const shareUrl = `${baseUrl}/#/t/${test.shareCode}`;
  const isDevPreviewUrl = window.location.hostname.startsWith('ais-dev-');
  const whatsappMessage = `Hi class! Please take this 10-minute maths check on your phone: ${shareUrl}. Enter your first name and answer all 12 questions.`;
  const whatsappHref = `https://wa.me/?text=${encodeURIComponent(whatsappMessage)}`;

  const handleCopy = async () => {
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
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight text-[#1A1C22]">
            {test.name} is live
          </h1>
          <p className="text-sm text-[#5B5F6B]">{test.classSubject}</p>
        </div>

        <div className="bg-white border border-[#E3E3DD] rounded-[10px] p-5 space-y-5">
          <div className="space-y-1.5">
            <label htmlFor="share-link-input" className="block text-sm font-medium text-[#1A1C22]">
              Student test link
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                id="share-link-input"
                type="text"
                readOnly
                value={shareUrl}
                onFocus={(e) => e.target.select()}
                className="flex-1 min-h-[48px] px-3.5 py-2.5 bg-[#F7F7F4] border border-[#E3E3DD] rounded-[10px] text-sm text-[#1A1C22] focus:outline-none"
              />
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center justify-center gap-2 min-h-[48px] px-4 py-3 rounded-[10px] bg-white border border-[#E3E3DD] text-sm font-medium text-[#1A1C22] hover:bg-[#F7F7F4] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {copied ? (
                  <>
                    <Check className="w-4 h-4 text-[#1B5428]" aria-hidden="true" />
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
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <a
                href={`#/t/${test.shareCode}`}
                className="inline-flex items-center min-h-[44px] text-sm font-medium text-[#2F4BD8] hover:underline"
              >
                Open student link here
              </a>
              {demoMode ? (
                <p className="text-xs text-[#6B4200]">
                  Demo mode: test links preview in this browser only. Sign in with Google to share across student phones.
                </p>
              ) : isDevPreviewUrl ? (
                <p className="text-xs text-[#5B5F6B]">
                  Note: Preview URLs only open for you. Use the Shared App URL when sending to students on phones.
                </p>
              ) : null}
            </div>
          </div>

          <div className="space-y-2">
            <span className="block text-sm font-medium text-[#1A1C22]">
              Message preview
            </span>
            <div className="bg-[#F7F7F4] border border-[#E3E3DD] rounded-[10px] p-4 text-sm text-[#1A1C22] leading-relaxed break-words">
              {whatsappMessage}
            </div>
          </div>

          <div className="space-y-3 pt-1">
            <a
              href={whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full min-h-[48px] px-4 py-3 rounded-[10px] bg-[#2F4BD8] text-white text-base font-medium hover:bg-[#253DB8] transition-colors flex items-center justify-center"
            >
              Share on WhatsApp
            </a>

            <button
              type="button"
              onClick={() => onGoToMap(test.id)}
              className="w-full min-h-[48px] px-4 py-3 rounded-[10px] bg-white border border-[#E3E3DD] text-base font-medium text-[#1A1C22] hover:bg-[#F7F7F4] transition-colors cursor-pointer"
            >
              Go to class map
            </button>
          </div>
        </div>
      </main>
    </div>
  );
};
