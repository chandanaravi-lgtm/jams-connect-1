import React, { useEffect, useId, useState } from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import type { FileRef } from '../shared/types';

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  className = '',
  disabled,
  children,
  type = 'button',
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md';
  loading?: boolean;
}) {
  const base =
    'inline-flex items-center justify-center gap-2 rounded-lg font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-950 disabled:opacity-55 disabled:cursor-not-allowed';
  const sizes = size === 'sm' ? 'min-h-[2.25rem] px-3 py-1.5 text-xs' : 'min-h-[2.625rem] px-4 py-2 text-sm';
  const variants = {
    primary: 'bg-blue-700 text-white hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500',
    secondary:
      'border border-slate-300 bg-white text-slate-900 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800',
    ghost: 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800',
    danger: 'bg-red-600 text-white hover:bg-red-700 dark:bg-red-600 dark:hover:bg-red-500',
  }[variant];

  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`${base} ${sizes} ${variants} ${className}`}
      {...rest}
    >
      {loading ? 'Working…' : children}
    </button>
  );
}

export function Card({
  children,
  className = '',
  padding = true,
}: {
  children: React.ReactNode;
  className?: string;
  padding?: boolean;
}) {
  return (
    <div
      className={`rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 ${padding ? 'p-5' : ''} ${className}`}
    >
      {children}
    </div>
  );
}

export function Field({
  label,
  required,
  error,
  help,
  className = '',
  children,
}: {
  label: string;
  required?: boolean;
  error?: string;
  help?: string;
  className?: string;
  children: (props: { id: string; 'aria-invalid': boolean }) => React.ReactNode;
}) {
  const id = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-slate-800 dark:text-slate-200">
        {label}
        {required && <span className="ml-1 text-red-600 dark:text-red-400">*</span>}
      </label>
      {children({ id, 'aria-invalid': Boolean(error) })}
      {error && <p className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">{error}</p>}
      {!error && help && <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{help}</p>}
    </div>
  );
}

export function Input({ className = '', ...props }: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input className={`input-field ${className}`} {...props} />;
}

export function Select({ className = '', children, ...props }: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={`input-field ${className}`} {...props}>
      {children}
    </select>
  );
}

export function Textarea({ className = '', ...props }: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={`input-field min-h-[5.5rem] py-2 ${className}`} {...props} />;
}

export function Alert({
  tone = 'info',
  title,
  children,
  className = '',
}: {
  tone?: 'info' | 'good' | 'warn' | 'bad';
  title?: string;
  children?: React.ReactNode;
  className?: string;
}) {
  const styles = {
    info: 'border-blue-200 bg-blue-50/80 text-slate-900 dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-slate-100',
    good: 'border-emerald-200 bg-emerald-50/80 text-slate-900 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-slate-100',
    warn: 'border-amber-200 bg-amber-50/80 text-slate-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-slate-100',
    bad: 'border-red-200 bg-red-50/80 text-slate-900 dark:border-red-900/60 dark:bg-red-950/40 dark:text-slate-100',
  }[tone];

  const Icon = tone === 'good' ? CheckCircle2 : tone === 'info' ? Info : AlertCircle;
  const iconColor =
    tone === 'good'
      ? 'text-emerald-600 dark:text-emerald-400'
      : tone === 'warn'
        ? 'text-amber-600 dark:text-amber-400'
        : tone === 'bad'
          ? 'text-red-600 dark:text-red-400'
          : 'text-blue-600 dark:text-blue-400';

  return (
    <div role="status" className={`flex items-start gap-3 rounded-lg border p-3.5 text-sm ${styles} ${className}`}>
      <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${iconColor}`} aria-hidden="true" />
      <div className="min-w-0 flex-1">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div className={title ? 'mt-1 text-slate-700 dark:text-slate-300' : ''}>{children}</div>}
      </div>
    </div>
  );
}

export function ErrorPanel({
  message,
  onRetry,
}: {
  message?: string;
  onRetry?: () => void;
}) {
  return (
    <Alert tone="bad" title="Unable to load data">
      <p>{message || 'Something went wrong while contacting the server.'}</p>
      {onRetry && (
        <Button size="sm" variant="secondary" className="mt-2" onClick={onRetry}>
          Retry
        </Button>
      )}
    </Alert>
  );
}

export function MetaLine({ parts }: { parts: Array<string | null | undefined | false> }) {
  const clean = parts.filter(Boolean) as string[];
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
      {clean.map((p, idx) => (
        <React.Fragment key={`${p}-${idx}`}>
          {idx > 0 && <span aria-hidden="true">·</span>}
          <span>{p}</span>
        </React.Fragment>
      ))}
    </div>
  );
}

export function Modal({
  open,
  onClose,
  title,
  children,
  footer,
  maxWidth = 'max-w-lg',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  maxWidth?: string;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className={`w-full ${maxWidth} max-h-[90vh] flex flex-col rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900`}>
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={`Close ${title}`}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer && (
          <div className="flex items-center justify-end gap-2 border-t border-slate-200 px-5 py-3 dark:border-slate-800">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

export function FileViewerModal({
  file,
  title,
  onClose,
}: {
  file: FileRef | null;
  title?: string;
  onClose: () => void;
}) {
  const [textContent, setTextContent] = useState<string | null>(null);
  const [loadingText, setLoadingText] = useState(false);

  const isText = Boolean(file && (file.mimeType.startsWith('text/') || file.name.endsWith('.txt') || file.name.endsWith('.csv')));
  const isImage = Boolean(file && file.mimeType.startsWith('image/'));
  const isPdf = Boolean(file && file.mimeType === 'application/pdf');
  const fileUrl = file ? `/api/v1/files/${file.id}` : '';

  useEffect(() => {
    if (!file || !isText) {
      setTextContent(null);
      return;
    }
    let cancelled = false;
    setLoadingText(true);
    fetch(fileUrl, { credentials: 'include' })
      .then((r) => r.text())
      .then((t) => {
        if (!cancelled) setTextContent(t);
      })
      .catch(() => {
        if (!cancelled) setTextContent('Unable to preview text file.');
      })
      .finally(() => {
        if (!cancelled) setLoadingText(false);
      });
    return () => {
      cancelled = true;
    };
  }, [file, fileUrl, isText]);

  if (!file) return null;

  return (
    <Modal
      open={Boolean(file)}
      onClose={onClose}
      title={title || file.name}
      maxWidth="max-w-3xl"
      footer={
        <>
          <a
            href={fileUrl}
            download={file.name}
            className="inline-flex min-h-[2.4rem] items-center rounded-lg border border-slate-300 px-3.5 text-sm font-medium text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-100 dark:hover:bg-slate-800"
          >
            Download file
          </a>
          <Button variant="primary" onClick={onClose}>
            Done
          </Button>
        </>
      }
    >
      <div className="mb-3">
        <MetaLine parts={[file.name, file.mimeType, `${Math.max(1, Math.round(file.size / 1024))} KB`]} />
      </div>
      {isImage && (
        <img
          src={fileUrl}
          alt={file.name}
          className="max-h-[60vh] w-full rounded-lg border border-slate-200 object-contain dark:border-slate-800"
        />
      )}
      {isPdf && (
        <iframe
          title={file.name}
          src={fileUrl}
          className="h-[60vh] w-full rounded-lg border border-slate-200 dark:border-slate-800"
        />
      )}
      {isText && (
        <pre className="max-h-[60vh] overflow-auto rounded-lg border border-slate-200 bg-slate-50 p-4 font-mono text-xs leading-relaxed text-slate-800 whitespace-pre-wrap dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200">
          {loadingText ? 'Loading preview…' : textContent}
        </pre>
      )}
      {!isImage && !isPdf && !isText && (
        <Alert tone="info" title="Preview not available in browser">
          Use the Download file button below to open <span className="font-mono">{file.name}</span> on your device.
        </Alert>
      )}
    </Modal>
  );
}
