import React from 'react';
import { X, LogIn, KeyRound, UserPlus, ArrowRight, ShieldCheck } from 'lucide-react';

interface Props {
    onClose: () => void;
    onOpenRecovery?: () => void;
    onOpenSignup?: () => void;
}

export const LoginGuide: React.FC<Props> = ({ onClose, onOpenRecovery, onOpenSignup }) => {
    return (
        <div
            onClick={onClose}
            className="nst-auth-backdrop fixed inset-0 z-50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-150"
        >
            <div
                onClick={(e) => e.stopPropagation()}
                className="nst-auth-sheet auth-surface-white auth-border-hairline rounded-t-3xl sm:rounded-2xl w-full sm:max-w-md border overflow-hidden relative max-h-[88dvh] flex flex-col shadow-2xl"
            >
                <div className="w-10 h-1 bg-zinc-200 rounded-full mx-auto mt-2.5 sm:hidden shrink-0" />

                <div className="px-5 sm:px-6 pt-4 pb-3.5 border-b auth-border-hairline flex justify-between items-center shrink-0">
                    <div>
                        <p className="text-[10.5px] font-bold uppercase tracking-widest auth-ink-muted tabular-nums">
                            Portal Assistance
                        </p>
                        <h3 className="text-lg font-black auth-ink-primary tracking-tight mt-0.5">
                            Login Help / लॉगिन सहायता
                        </h3>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="auth-btn-compact min-w-[36px] min-h-[36px] flex items-center justify-center auth-ink-secondary rounded-lg border transition cursor-pointer"
                        aria-label="Close guide"
                    >
                        <X size={17} />
                    </button>
                </div>

                <div className="px-5 sm:px-6 divide-y divide-zinc-100 overflow-y-auto">
                    <div className="py-4 flex gap-3.5 items-start">
                        <div className="w-9 h-9 rounded-lg auth-surface-soft border auth-border-hairline auth-ink-primary flex items-center justify-center shrink-0 mt-0.5">
                            <LogIn size={17} />
                        </div>
                        <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                                <span className="text-[11px] font-extrabold auth-ink-muted tabular-nums">01</span>
                                <h4 className="font-extrabold text-sm auth-ink-primary">Login कैसे करें?</h4>
                            </div>
                            <p className="text-xs auth-ink-secondary mt-1 leading-relaxed">
                                अपना <strong className="auth-ink-primary">Email / Gmail</strong> (या Mobile / Student ID) और <strong className="auth-ink-primary">Password</strong> डालें, फिर Login बटन दबाएं। आप <strong className="auth-ink-primary">Quick Login</strong> से Face ID, Passkey या QR Card से भी लॉगिन कर सकते हैं।
                            </p>
                        </div>
                    </div>

                    <div className="py-4 flex gap-3.5 items-start">
                        <div className="w-9 h-9 rounded-lg auth-surface-soft border auth-border-hairline auth-ink-primary flex items-center justify-center shrink-0 mt-0.5">
                            <KeyRound size={17} />
                        </div>
                        <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                    <span className="text-[11px] font-extrabold auth-ink-muted tabular-nums">02</span>
                                    <h4 className="font-extrabold text-sm auth-ink-primary">पासवर्ड भूल गए?</h4>
                                </div>
                                {onOpenRecovery && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            onClose();
                                            onOpenRecovery();
                                        }}
                                        className="inline-flex items-center gap-1 text-xs font-extrabold auth-ink-primary hover:underline cursor-pointer whitespace-nowrap shrink-0"
                                    >
                                        <span>Reset Now</span>
                                        <ArrowRight size={13} />
                                    </button>
                                )}
                            </div>
                            <p className="text-xs auth-ink-secondary mt-1 leading-relaxed">
                                <strong className="auth-ink-primary">"Forgot Password?"</strong> पर क्लिक करें। अपना रजिस्टर्ड Email डालें, 6-digit OTP से वेरिफाई करें और नया Password सेट करें।
                            </p>
                        </div>
                    </div>

                    <div className="py-4 flex gap-3.5 items-start">
                        <div className="w-9 h-9 rounded-lg auth-surface-soft border auth-border-hairline auth-ink-primary flex items-center justify-center shrink-0 mt-0.5">
                            <UserPlus size={17} />
                        </div>
                        <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                    <span className="text-[11px] font-extrabold auth-ink-muted tabular-nums">03</span>
                                    <h4 className="font-extrabold text-sm auth-ink-primary">नया अकाउंट कैसे बनाएं?</h4>
                                </div>
                                {onOpenSignup && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            onClose();
                                            onOpenSignup();
                                        }}
                                        className="inline-flex items-center gap-1 text-xs font-extrabold auth-ink-primary hover:underline cursor-pointer whitespace-nowrap shrink-0"
                                    >
                                        <span>Create ID</span>
                                        <ArrowRight size={13} />
                                    </button>
                                )}
                            </div>
                            <p className="text-xs auth-ink-secondary mt-1 leading-relaxed">
                                <strong className="auth-ink-primary">"Create Account"</strong> पर जाएं, पहले अपना Gmail/Email डालकर OTP से वेरिफाई करें, फिर अपना नाम और Password सेट करें।
                            </p>
                        </div>
                    </div>
                </div>

                <div className="px-5 sm:px-6 py-4 auth-surface-soft border-t auth-border-hairline flex items-center justify-between gap-3 shrink-0 pb-[max(1rem,env(safe-area-inset-bottom))]">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold auth-ink-muted">
                        <ShieldCheck size={14} className="auth-ink-primary shrink-0" />
                        <span>Secure School Access</span>
                    </span>
                    <button
                        type="button"
                        onClick={onClose}
                        className="auth-btn-black min-h-[42px] px-5 py-2 rounded-xl font-bold text-xs sm:text-sm transition cursor-pointer active:scale-[0.98] whitespace-nowrap shrink-0"
                    >
                        <span className="auth-btn-shimmer-text">OK, समझ गया</span>
                    </button>
                </div>
            </div>
        </div>
    );
};

