'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { useMutation } from '@tanstack/react-query';
import axios, { AxiosError } from 'axios';
import { getServerUrl } from '@/utils/network';

type FormData = {
  name: string;
  email: string;
  password: string;
};

type VerifyUserData = {
  name: string;
  email: string;
  password: string;
  otp: string;
};

type ApiErrorResponse = {
  status?: string;
  message?: string;
  details?: Record<string, string>;
};

const RegisterPage = () => {
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [canResend, setCanResend] = useState<boolean>(false);
  const [timer, setTimer] = useState<number>(60);
  const [otp, setOtp] = useState<string[]>(['', '', '', '']);
  const [userData, setUserData] = useState<FormData | null>(null);
  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);
  const [showOtp, setShowOtp] = useState(false);
  const router = useRouter();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<FormData>();

  useEffect(() => {
    if (!showOtp || timer <= 0) {
      if (timer <= 0) setCanResend(true);
      return;
    }

    const intervalId = setInterval(() => {
      setTimer((prev) => prev - 1);
    }, 1000);

    return () => clearInterval(intervalId);
  }, [showOtp, timer]);

  const signupMutation = useMutation({
    mutationFn: async (data: FormData) => {
      const response = await axios.post(
        `${getServerUrl()}/auth/register`,
        data,
      );
      return response.data;
    },
    onSuccess: (_: any, formData: any) => {
      setServerError(null);
      setUserData(formData);
      setShowOtp(true);
      setCanResend(false);
      setTimer(60);
      setOtp(['', '', '', '']);
    },
    onError: (error: AxiosError<ApiErrorResponse>) => {
      const message =
        error.response?.data?.message ||
        'Failed to send registration OTP. Please try again.';
      setServerError(message);
    },
  });

  const verifyOtpMutation = useMutation({
    mutationFn: async (data: VerifyUserData) => {
      const response = await axios.post(
        `${getServerUrl()}/auth/verify`,
        data,
      );
      return response.data;
    },
    onSuccess: () => {
      setServerError(null);
      router.push('/login');
    },
    onError: (error: AxiosError<ApiErrorResponse>) => {
      const message =
        error.response?.data?.message ||
        'OTP verification failed. Please try again.';
      setServerError(message);
    },
  });

  const handleOtpChange = (index: number, value: string) => {
    if (!/^[0-9]?$/.test(value)) return;
    setServerError(null);
    const oldOtp = [...otp];
    oldOtp[index] = value;
    setOtp(oldOtp);
    if (value && index < inputRefs.current.length - 1) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpKeyDown = (
    index: number,
    event: React.KeyboardEvent<HTMLInputElement>,
  ) => {
    if (event.key === 'Backspace' && !otp[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
  };

  const verifyOtpCode = async () => {
    if (!userData) return;
    const otpValue = otp.join('');
    if (otpValue.length !== 4) {
      setServerError('Please enter a complete 4-digit OTP.');
      return;
    }
    setServerError(null);
    verifyOtpMutation.mutate({
      name: userData.name,
      email: userData.email,
      password: userData.password,
      otp: otpValue,
    });
  };

  const onSubmit = async (data: FormData) => {
    setServerError(null);
    signupMutation.mutate(data);
  };

  const resendOtp = () => {
    if (!userData || !canResend || signupMutation.isPending) return;
    setServerError(null);
    signupMutation.mutate(userData);
  };

  return (
    <div className="w-full min-h-[85vh] bg-[#f5f5f5] py-12 flex flex-col items-center justify-center font-poppins">
      <div className="text-center mb-6">
        <h1 className="text-3xl font-bold text-gray-900">Sign up</h1>
        <p className="text-xs text-gray-500 mt-1">
          <Link href="/" className="hover:text-blue-600">
            Home
          </Link>{' '}
          . Sign up
        </p>
      </div>

      <div className="w-full max-w-[440px] bg-white rounded-lg shadow-sm border border-gray-100 p-8">
        <div className="text-center mb-6">
          <h2 className="text-2xl font-bold text-gray-900">
            Sign up to HashCart
          </h2>
          <p className="text-xs text-gray-500 mt-1.5">
            Already have an account?{' '}
            <Link
              href="/login"
              className="text-blue-600 font-medium hover:underline"
            >
              Login
            </Link>
          </p>
        </div>

        <button
          type="button"
          className="w-full py-2.5 px-4 border border-gray-200 rounded-md flex items-center justify-center gap-2.5 hover:bg-gray-50 transition-colors text-xs font-medium text-gray-700 cursor-pointer"
        >
          <svg className="w-4 h-4" viewBox="0 0 24 24">
            <path
              fill="#4285F4"
              d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
            />
            <path
              fill="#34A853"
              d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
            />
            <path
              fill="#FBBC05"
              d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
            />
            <path
              fill="#EA4335"
              d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
            />
          </svg>
          <span>Sign up with Google</span>
        </button>

        <div className="relative my-6 text-center">
          <div className="absolute inset-0 flex items-center">
            <div className="w-full border-t border-gray-200"></div>
          </div>
          <span className="relative bg-white px-3 text-[11px] text-gray-400">
            or Sign in with Email
          </span>
        </div>

        {serverError && (
          <div className="mb-4 p-2.5 rounded-md bg-red-50 border border-red-200 text-red-600 text-xs">
            {serverError}
          </div>
        )}

        {!showOtp ? (
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1.5">
                Name
              </label>
              <input
                type="text"
                {...register('name', { required: 'Name is required' })}
                placeholder="Enter your name"
                className="w-full px-3.5 py-2.5 rounded-md border border-gray-200 bg-[#eef3fb] focus:bg-white focus:border-blue-600 focus:outline-none text-xs text-gray-800 transition-colors"
              />
              {errors.name && (
                <span className="text-[11px] text-red-500 mt-1 block">
                  {errors.name.message}
                </span>
              )}
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1.5">
                Email
              </label>
              <input
                type="email"
                {...register('email', { required: 'Email is required' })}
                placeholder="Enter your email"
                className="w-full px-3.5 py-2.5 rounded-md border border-gray-200 bg-[#eef3fb] focus:bg-white focus:border-blue-600 focus:outline-none text-xs text-gray-800 transition-colors"
              />
              {errors.email && (
                <span className="text-[11px] text-red-500 mt-1 block">
                  {errors.email.message}
                </span>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1.5">
                Password
              </label>
              <div className="relative">
                <input
                  type={passwordVisible ? 'text' : 'password'}
                  {...register('password', {
                    required: 'Password is required',
                  })}
                  placeholder="Enter your password"
                  className="w-full px-3.5 py-2.5 pr-10 rounded-md border border-gray-200 bg-[#eef3fb] focus:bg-white focus:border-blue-600 focus:outline-none text-xs text-gray-800 transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setPasswordVisible(!passwordVisible)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 cursor-pointer"
                >
                  {passwordVisible ? (
                    <svg
                      className="w-4 h-4"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth="2"
                        d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
                      />
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth="2"
                        d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"
                      />
                    </svg>
                  ) : (
                    <svg
                      className="w-4 h-4"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth="2"
                        d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l18 18"
                      />
                    </svg>
                  )}
                </button>
              </div>
              {errors.password && (
                <span className="text-[11px] text-red-500 mt-1 block">
                  {errors.password.message}
                </span>
              )}
            </div>

            <div className="flex items-center justify-between text-xs pt-1">
              <label className="flex items-center gap-2 cursor-pointer select-none text-gray-600">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="w-3.5 h-3.5 rounded border-gray-300 accent-black cursor-pointer"
                />
                <span>Remember me</span>
              </label>
            </div>

            <button
              type="submit"
              disabled={signupMutation.isPending}
              className="w-full py-2.5 bg-black hover:bg-neutral-800 disabled:bg-gray-400 text-white font-medium text-xs rounded-md transition-colors cursor-pointer disabled:cursor-not-allowed mt-2 flex items-center justify-center gap-2"
            >
              {signupMutation.isPending && (
                <svg
                  className="w-4 h-4 animate-spin text-white"
                  fill="none"
                  viewBox="0 0 24 24"
                >
                  <circle
                    className="opacity-25"
                    cx="12"
                    cy="12"
                    r="10"
                    stroke="currentColor"
                    strokeWidth="4"
                  />
                  <path
                    className="opacity-75"
                    fill="currentColor"
                    d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"
                  />
                </svg>
              )}
              <span>{signupMutation.isPending ? 'Signing up...' : 'Sign up'}</span>
            </button>
          </form>
        ) : (
          <div>
            <h2 className="text-2xl font-bold text-center text-gray-900 mb-1">
              Verify OTP
            </h2>
            <p className="text-xs text-gray-500 text-center mb-6">
              Enter the 4-digit code sent to your email
            </p>

            <div className="flex justify-center gap-3 mb-6">
              {otp?.map((digit, index) => (
                <input
                  key={index}
                  type="text"
                  value={digit}
                  maxLength={1}
                  onKeyDown={(e) => handleOtpKeyDown(index, e)}
                  onChange={(e) => {
                    handleOtpChange(index, e.target.value);
                  }}
                  ref={(el) => {
                    if (el) {
                      inputRefs.current[index] = el;
                    }
                  }}
                  className="w-12 h-12 text-center text-lg font-bold rounded-md border border-gray-200 bg-[#eef3fb] focus:bg-white focus:border-blue-600 focus:outline-none transition-colors"
                />
              ))}
            </div>

            <button
              type="button"
              onClick={verifyOtpCode}
              disabled={verifyOtpMutation.isPending}
              className="w-full py-2.5 bg-black hover:bg-neutral-800 disabled:bg-gray-400 text-white font-medium text-xs rounded-md transition-colors cursor-pointer disabled:cursor-not-allowed flex items-center justify-center gap-2"
            >
              {verifyOtpMutation.isPending && (
                <svg
                  className="w-4 h-4 animate-spin text-white"
                  fill="none"
                  viewBox="0 0 24 24"
                >
                  <circle
                    className="opacity-25"
                    cx="12"
                    cy="12"
                    r="10"
                    stroke="currentColor"
                    strokeWidth="4"
                  />
                  <path
                    className="opacity-75"
                    fill="currentColor"
                    d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"
                  />
                </svg>
              )}
              <span>
                {verifyOtpMutation.isPending ? 'Verifying...' : 'Verify OTP'}
              </span>
            </button>

            {canResend ? (
              <div className="text-center mt-4">
                <span className="text-xs text-gray-500">
                  Didn&apos;t receive code?{' '}
                </span>
                <button
                  type="button"
                  onClick={resendOtp}
                  disabled={signupMutation.isPending}
                  className="text-xs text-blue-600 hover:underline font-medium cursor-pointer disabled:text-gray-400"
                >
                  {signupMutation.isPending ? 'Resending...' : 'Resend OTP'}
                </button>
              </div>
            ) : (
              <p className="text-center my-3 text-xs text-gray-500">
                {`Resend otp in ${timer} seconds`}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default RegisterPage;
