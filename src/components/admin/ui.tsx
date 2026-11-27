import { X } from 'lucide-react';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { getApi, ApiError } from '../../lib/api/client';
import type { AdminOps } from '../../lib/api/types';
import { toast } from '../../stores/ui';
import type { OpResult } from '@shared/services/api';

/** Loads an admin operation and exposes reload; errors surface as toasts. */
export function useAdmin<K extends keyof AdminOps>(op: K, data?: unknown, deps: unknown[] = []) {
  const [value, setValue] = useState<OpResult<AdminOps, K> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const key = JSON.stringify(data ?? null);
  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const api = await getApi();
      setValue((await api.admin(op, data)) as OpResult<AdminOps, K>);
      setError(null);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to load');
    } finally {
      setLoading(false);
    }
  }, [op, key, ...deps]);
  useEffect(() => {
    void reload();
  }, [reload]);
  return { value, error, loading, reload, setValue };
}

export async function adminCall<K extends keyof AdminOps>(op: K, data: unknown, success?: string): Promise<OpResult<AdminOps, K> | null> {
  try {
    const api = await getApi();
    const r = (await api.admin(op, data)) as OpResult<AdminOps, K>;
    if (success) toast(success, 'success');
    return r;
  } catch (e) {
    toast(e instanceof ApiError ? e.message : 'Action failed', 'error');
    return null;
  }
}

export function PageHeader({ title, description, actions }: { title: string; description?: string; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {description && <p className="mt-1 text-sm text-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Card({ title, children, actions, className = '' }: { title?: string; children: ReactNode; actions?: ReactNode; className?: string }) {
  return (
    <section className={`border border-line bg-white ${className}`}>
      {(title || actions) && (
        <div className="flex items-center justify-between border-b border-line px-5 py-3">
          {title && <h2 className="text-sm font-semibold">{title}</h2>}
          {actions}
        </div>
      )}
      <div className="p-5">{children}</div>
    </section>
  );
}

export function Field({ label, children, hint, error }: { label: string; children: ReactNode; hint?: string; error?: string }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-ink-soft">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
      {error && <span className="mt-1 block text-xs text-error">{error}</span>}
    </label>
  );
}

export const inputCls = 'w-full border border-line-strong bg-white px-3 py-2 text-sm outline-none focus:border-ink';

export function TextInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={`${inputCls} ${props.className ?? ''}`} />;
}
export function TextArea(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...props} className={`${inputCls} min-h-24 ${props.className ?? ''}`} />;
}
export function Select({ children, ...props }: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} className={`${inputCls} ${props.className ?? ''}`}>{children}</select>;
}

/** Rupee input that stores integer paise. */
export function MoneyInput({ value, onChange, ...rest }: { value: number | null; onChange: (paise: number | null) => void } & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'>) {
  const [text, setText] = useState(value === null ? '' : (value / 100).toString());
  useEffect(() => setText(value === null ? '' : (value / 100).toString()), [value]);
  return (
    <div className="flex">
      <span className="grid place-items-center border border-r-0 border-line-strong bg-canvas px-2 text-sm">₹</span>
      <input {...rest} inputMode="decimal" className={inputCls} value={text} onChange={(e) => {
        setText(e.target.value);
        const n = Number(e.target.value);
        onChange(e.target.value === '' ? null : Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : value);
      }} />
    </div>
  );
}

export function Button({ variant = 'primary', size = 'md', ...props }: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'outline' | 'danger' | 'ghost'; size?: 'sm' | 'md' }) {
  const v = { primary: 'bg-ink text-white hover:bg-ink-soft border-ink', outline: 'bg-white text-ink border-line-strong hover:border-ink', danger: 'bg-white text-error border-error/40 hover:bg-error hover:text-white', ghost: 'border-transparent text-ink-soft hover:text-ink' }[variant];
  const s = size === 'sm' ? 'h-8 px-3 text-xs' : 'h-10 px-4 text-sm';
  return <button type="button" {...props} className={`inline-flex items-center justify-center gap-1.5 border font-medium disabled:opacity-40 ${v} ${s} ${props.className ?? ''}`} />;
}

export function Badge({ children, tone = 'neutral' }: { children: ReactNode; tone?: 'neutral' | 'good' | 'warn' | 'bad' | 'info' }) {
  const cls = { neutral: 'bg-canvas text-ink-soft', good: 'bg-success/10 text-success', warn: 'bg-warning/10 text-warning', bad: 'bg-error/10 text-error', info: 'bg-navy-2/10 text-navy-2' }[tone];
  return <span className={`inline-flex items-center px-2 py-0.5 text-[0.6875rem] font-semibold uppercase tracking-wide ${cls}`}>{children}</span>;
}

export function Modal({ title, onClose, children, wide = false }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', k);
    return () => document.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[90] grid place-items-center overflow-y-auto bg-ink/50 p-4" role="dialog" aria-modal="true" aria-label={title}>
      <div className={`relative w-full bg-white ${wide ? 'max-w-4xl' : 'max-w-lg'}`}>
        <div className="flex items-center justify-between border-b border-line px-5 py-3">
          <h2 className="text-sm font-semibold">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close"><X className="size-4" /></button>
        </div>
        <div className="max-h-[80vh] overflow-y-auto p-5">{children}</div>
      </div>
    </div>
  );
}

export function Table({ head, children, empty }: { head: string[]; children: ReactNode; empty?: boolean }) {
  return (
    <div className="overflow-x-auto border border-line bg-white">
      <table className="w-full text-sm">
        <thead className="bg-canvas text-left text-xs uppercase tracking-wide text-muted">
          <tr>{head.map((h) => <th key={h} className="whitespace-nowrap px-4 py-2.5 font-medium">{h}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-line">{children}</tbody>
      </table>
      {empty && <p className="p-6 text-center text-sm text-muted">Nothing here yet.</p>}
    </div>
  );
}

export function Loading() {
  return <div className="h-40 skeleton" aria-busy="true" />;
}

export function ErrorNote({ message }: { message: string }) {
  return <p className="border border-error/30 bg-error/5 p-4 text-sm text-error" role="alert">{message}</p>;
}

export function downloadCsv(filename: string, rows: string[][]) {
  const esc = (v: string) => (/[",\n]/.test(v) || /^[=+\-@]/.test(v) ? `"${(/^[=+\-@]/.test(v) ? `'${v}` : v).replace(/"/g, '""')}"` : v);
  const blob = new Blob([`﻿${rows.map((r) => r.map((c) => esc(String(c ?? ''))).join(',')).join('\r\n')}`], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/** RFC 4180 CSV parser (quoted fields, escaped quotes, CRLF). */
export function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  const src = text.replace(/^﻿/, '');
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') {
      row.push(field);
      field = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && src[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else field += c;
  }
  if (field || row.length) {
    row.push(field);
    rows.push(row);
  }
  const [header, ...body] = rows.filter((r) => r.some((x) => x.trim()));
  if (!header) return [];
  return body.map((r) => Object.fromEntries(header.map((h, i) => [h.trim(), (r[i] ?? '').trim()])));
}
