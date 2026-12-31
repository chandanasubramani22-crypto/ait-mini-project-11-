import React, { useState } from 'react';
import { Check, Copy, Download, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall, useOnlineStatus } from '../hooks/usePWAInstall.ts';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [copied, setCopied] = useState(false);

  if (isInstalled) return null;

  const appUrl = typeof window !== 'undefined' ? window.location.origin : '';

  const handleCopyUrl = async () => {
    if (!appUrl) return;
    try {
      await navigator.clipboard.writeText(appUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      const input = document.createElement('input');
      input.value = appUrl;
      document.body.appendChild(input);
      input.select();
      document.execCommand('copy');
      document.body.removeChild(input);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }
  };

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#1A73E8] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#1557B0]"
      >
        <Download className="h-3.5 w-3.5" />
        <span className="sm:hidden">Install</span>
        <span className="hidden sm:inline">Install App</span>
      </button>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setShowGuide(true)}
        className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-sky-200 bg-sky-50 px-2.5 text-xs font-semibold text-[#1A73E8] transition-colors hover:bg-sky-100"
      >
        <Smartphone className="h-3.5 w-3.5" />
        <span className="sm:hidden">App</span>
        <span className="hidden sm:inline">{isIOS ? 'Install App' : 'Mobile App'}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-0 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="mobile-app-guide-title"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="pb-safe w-full max-w-md rounded-t-2xl border border-slate-200 bg-white p-5 shadow-2xl sm:rounded-2xl sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0B1E3B] text-white">
                  <Smartphone className="h-5 w-5" />
                </div>
                <div>
                  <h3 id="mobile-app-guide-title" className="text-base font-bold text-slate-900">
                    Install Mobile App
                  </h3>
                  <p className="text-xs text-slate-500">
                    Runs fullscreen on your phone — no Play Store needed
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close install guide"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3">
              <div
                className={`rounded-xl border p-3.5 ${
                  !isIOS ? 'border-sky-200 bg-sky-50/70' : 'border-slate-200 bg-slate-50'
                }`}
              >
                <div className="text-xs font-bold text-[#0B1E3B]">Android (Chrome)</div>
                <ol className="mt-1.5 list-decimal space-y-1 pl-4 text-xs text-slate-700">
                  <li>Open this app link in Google Chrome on your phone.</li>
                  <li>Tap the <strong>⋮</strong> menu in the top-right corner.</li>
                  <li>Tap <strong>Install app</strong> or <strong>Add to Home screen</strong>.</li>
                  <li>Launch <strong>AIT Nav</strong> from your home screen with no browser bar.</li>
                </ol>
              </div>

              <div
                className={`rounded-xl border p-3.5 ${
                  isIOS ? 'border-sky-200 bg-sky-50/70' : 'border-slate-200 bg-slate-50'
                }`}
              >
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#0B1E3B]">
                  <Share className="h-3.5 w-3.5" />
                  iPhone / iPad (Safari)
                </div>
                <ol className="mt-1.5 list-decimal space-y-1 pl-4 text-xs text-slate-700">
                  <li>Open this app link in Safari.</li>
                  <li>Tap the <strong>Share</strong> icon at the bottom of the screen.</li>
                  <li>Scroll down and tap <strong>Add to Home Screen</strong>.</li>
                </ol>
              </div>

              {appUrl && (
                <div className="rounded-xl border border-slate-200 bg-white p-3">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    App Link for Phone
                  </div>
                  <div className="mt-1.5 flex items-center gap-2">
                    <div className="min-w-0 flex-1 truncate rounded-lg bg-slate-100 px-2.5 py-2 font-mono text-xs text-slate-700">
                      {appUrl}
                    </div>
                    <button
                      type="button"
                      onClick={handleCopyUrl}
                      className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-[#0B1E3B] px-3 text-xs font-semibold text-white hover:bg-slate-800"
                    >
                      {copied ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-300" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          Copy
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-4 min-h-[44px] w-full rounded-xl bg-slate-900 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div className="fixed bottom-20 left-4 right-4 z-50 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-medium text-amber-900 shadow-md md:bottom-4 md:right-auto">
      Offline Mode — Cached campus map and A* routes remain available.
    </div>
  );
};
