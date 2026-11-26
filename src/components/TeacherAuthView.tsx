import React, { useState } from 'react';
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
} from 'firebase/auth';
import { auth, googleProvider } from '../lib/firebase';

const DEMO_EMAIL = 'demo.teacher@classmap.app';
const DEMO_PASS = 'ClassMapDemo2026!';
const DEMO_NAME = 'Ms. Sharma';

interface TeacherAuthViewProps {
  onSignedIn: () => void;
}

export const TeacherAuthView: React.FC<TeacherAuthViewProps> = ({ onSignedIn }) => {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [emailUnavailable, setEmailUnavailable] = useState(false);

  const handleAuthError = (err: unknown) => {
    const code = (err as { code?: string })?.code ?? '';
    if (
      code === 'auth/operation-not-allowed' ||
      code === 'auth/admin-restricted-operation'
    ) {
      setEmailUnavailable(true);
      setError(
        'Email and password sign-in is not enabled in Firebase Authentication for this project yet. Use Google sign-in instead.',
      );
      return;
    }
    if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
      setError('Incorrect email or password.');
      return;
    }
    if (code === 'auth/email-already-in-use') {
      setError('An account with this email already exists. Sign in instead.');
      return;
    }
    if (code === 'auth/weak-password') {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (code === 'auth/popup-closed-by-user') {
      setError('Sign-in popup was closed before finishing.');
      return;
    }
    setError('Could not sign in. Please check your connection and try again.');
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setError('Enter your email and password.');
      return;
    }

    setLoading(true);
    try {
      if (mode === 'signup') {
        const cred = await createUserWithEmailAndPassword(auth, trimmedEmail, password);
        const displayName = name.trim() || trimmedEmail.split('@')[0];
        await updateProfile(cred.user, { displayName });
      } else {
        await signInWithEmailAndPassword(auth, trimmedEmail, password);
      }
      onSignedIn();
    } catch (err) {
      handleAuthError(err);
    } finally {
      setLoading(false);
    }
  };

  const handleDemoLogin = async () => {
    setError(null);
    setMode('signin');
    setEmail(DEMO_EMAIL);
    setPassword(DEMO_PASS);
    setLoading(true);
    try {
      try {
        await signInWithEmailAndPassword(auth, DEMO_EMAIL, DEMO_PASS);
        onSignedIn();
      } catch (signInErr) {
        const code = (signInErr as { code?: string })?.code ?? '';
        if (
          code === 'auth/user-not-found' ||
          code === 'auth/invalid-credential'
        ) {
          const cred = await createUserWithEmailAndPassword(auth, DEMO_EMAIL, DEMO_PASS);
          await updateProfile(cred.user, { displayName: DEMO_NAME });
          onSignedIn();
        } else {
          throw signInErr;
        }
      }
    } catch (err) {
      handleAuthError(err);
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    setLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
      onSignedIn();
    } catch (err) {
      handleAuthError(err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F7F4] text-[#1A1C22] flex flex-col items-center justify-center px-4 py-8">
      <div className="w-full max-w-md space-y-6">
        <div className="space-y-2">
          <p className="text-sm font-medium text-[#5B5F6B]">ClassMap</p>
          <h1 className="text-2xl font-semibold tracking-tight text-[#1A1C22]">
            Class 8 Maths diagnostic
          </h1>
          <p className="text-sm text-[#5B5F6B] leading-relaxed">
            Create a 12-question check, share the link with your class, and see which topics each student needs help with.
          </p>
        </div>

        <div className="bg-white border border-[#E3E3DD] rounded-[10px] p-5 space-y-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-base font-semibold text-[#1A1C22]">
              {mode === 'signin' ? 'Teacher sign in' : 'Create teacher account'}
            </h2>
            <button
              type="button"
              onClick={handleDemoLogin}
              disabled={loading}
              className="min-h-[44px] px-3 py-2 text-sm font-medium text-[#2F4BD8] hover:underline whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              Use demo login
            </button>
          </div>

          {error && (
            <div
              role="alert"
              className="bg-[#F8D7D3] text-[#8A1F11] text-sm rounded-[10px] px-4 py-3 leading-relaxed"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleEmailSubmit} className="space-y-4">
            {mode === 'signup' && (
              <div className="space-y-1.5">
                <label htmlFor="teacher-name" className="block text-sm font-medium text-[#1A1C22]">
                  Your name
                </label>
                <input
                  id="teacher-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ms. Sharma"
                  autoComplete="name"
                  className="w-full min-h-[48px] px-3.5 py-2.5 bg-white border border-[#E3E3DD] rounded-[10px] text-base text-[#1A1C22] placeholder:text-[#5B5F6B]/60 focus:outline-none focus:border-[#2F4BD8]"
                />
              </div>
            )}

            <div className="space-y-1.5">
              <label htmlFor="teacher-email" className="block text-sm font-medium text-[#1A1C22]">
                Email
              </label>
              <input
                id="teacher-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="teacher@school.edu"
                autoComplete="email"
                className="w-full min-h-[48px] px-3.5 py-2.5 bg-white border border-[#E3E3DD] rounded-[10px] text-base text-[#1A1C22] placeholder:text-[#5B5F6B]/60 focus:outline-none focus:border-[#2F4BD8]"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="teacher-password" className="block text-sm font-medium text-[#1A1C22]">
                Password
              </label>
              <input
                id="teacher-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
                autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                className="w-full min-h-[48px] px-3.5 py-2.5 bg-white border border-[#E3E3DD] rounded-[10px] text-base text-[#1A1C22] placeholder:text-[#5B5F6B]/60 focus:outline-none focus:border-[#2F4BD8]"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className={`w-full min-h-[48px] px-4 py-3 rounded-[10px] text-base font-medium transition-colors cursor-pointer disabled:opacity-60 ${
                emailUnavailable
                  ? 'bg-white border border-[#E3E3DD] text-[#1A1C22] hover:bg-[#F7F7F4]'
                  : 'bg-[#2F4BD8] text-white hover:bg-[#253DB8]'
              }`}
            >
              {loading ? 'Signing in...' : mode === 'signin' ? 'Sign in' : 'Create account'}
            </button>
          </form>

          <div className="relative flex items-center py-1">
            <div className="flex-grow border-t border-[#E3E3DD]" />
            <span className="px-3 text-xs text-[#5B5F6B]">or</span>
            <div className="flex-grow border-t border-[#E3E3DD]" />
          </div>

          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={loading}
            className={`w-full min-h-[48px] px-4 py-3 rounded-[10px] text-base font-medium transition-colors cursor-pointer disabled:opacity-60 ${
              emailUnavailable
                ? 'bg-[#2F4BD8] text-white hover:bg-[#253DB8]'
                : 'bg-white border border-[#E3E3DD] text-[#1A1C22] hover:bg-[#F7F7F4]'
            }`}
          >
            Sign in with Google
          </button>

          <div className="pt-1 text-center">
            <button
              type="button"
              onClick={() => {
                setError(null);
                setMode(mode === 'signin' ? 'signup' : 'signin');
              }}
              className="min-h-[44px] px-3 text-sm text-[#5B5F6B] hover:text-[#1A1C22] cursor-pointer"
            >
              {mode === 'signin'
                ? 'Need an account? Create one'
                : 'Already have an account? Sign in'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
