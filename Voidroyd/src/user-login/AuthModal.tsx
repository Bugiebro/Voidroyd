import React, { useState } from 'react';
import { X, Lock } from 'lucide-react';
import { loginUser, registerUser, type AuthUser } from './authClient.ts';

interface AuthModalProps {
  onSuccess: (user: AuthUser) => void;
  onClose: () => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({ onSuccess, onClose }) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const user =
        mode === 'login'
          ? await loginUser(username.trim(), password)
          : await registerUser(username.trim(), password);
      onSuccess(user);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#05060A]/85 p-4">
      <div className="retro-panel w-full max-w-md p-6">
        <div className="flex items-center justify-between border-b-2 border-[#2C354D] pb-3 mb-5">
          <div className="flex items-center gap-2">
            <Lock className="w-4 h-4 text-[#FFB000]" />
            <h2 className="text-lg font-bold text-[#F4F1DE]">
              {mode === 'login' ? 'PLAYER LOGIN' : 'CREATE ACCOUNT'}
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-white cursor-pointer"
            aria-label="Close login modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2 p-1 bg-[#0B0D14] border-2 border-[#2C354D] mb-5">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError(null);
            }}
            className={`py-2 text-xs font-bold cursor-pointer ${
              mode === 'login' ? 'bg-[#FFB000] text-[#0B0D14]' : 'text-slate-400 hover:text-white'
            }`}
          >
            Login
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError(null);
            }}
            className={`py-2 text-xs font-bold cursor-pointer ${
              mode === 'register'
                ? 'bg-[#00E5FF] text-[#0B0D14]'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            Register
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-300 mb-1.5">Username</label>
            <input
              type="text"
              required
              minLength={3}
              maxLength={18}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="3-18 letters, numbers, _"
              className="w-full px-3 py-2.5 text-sm bg-[#0B0D14] border-2 border-[#2C354D] text-[#F4F1DE] focus:outline-none focus:border-[#FFB000]"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-300 mb-1.5">Password</label>
            <input
              type="password"
              required
              minLength={4}
              maxLength={64}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 4 characters"
              className="w-full px-3 py-2.5 text-sm bg-[#0B0D14] border-2 border-[#2C354D] text-[#F4F1DE] focus:outline-none focus:border-[#FFB000]"
            />
          </div>

          {error && (
            <div className="p-2.5 bg-[#2A0E16] border-2 border-[#FF3D5A] text-xs text-[#FF99A8]">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="retro-btn w-full py-3 text-sm font-bold bg-[#FFB000] hover:bg-[#FFC947] text-[#0B0D14] cursor-pointer disabled:opacity-50"
          >
            {submitting
              ? 'Please wait...'
              : mode === 'login'
                ? 'Login'
                : 'Create Account'}
          </button>
        </form>
      </div>
    </div>
  );
};
