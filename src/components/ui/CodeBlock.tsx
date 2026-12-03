import React, { useState } from 'react';
import { Check, Copy } from 'lucide-react';

interface CodeBlockProps {
  language: string;
  code: string;
  label?: string;
}

export const CodeBlock: React.FC<CodeBlockProps> = ({ language, code, label }) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="overflow-hidden rounded-md border border-outline bg-surface text-text-primary">
      <div className="flex items-center justify-between border-b border-outline bg-surface-elevated px-space-200 py-space-100 text-xs">
        <span className="font-mono text-accent-light">{label ?? language}</span>
        <button
          type="button"
          onClick={handleCopy}
          aria-label={`Copy ${label ?? language} code`}
          className="glass-btn-secondary inline-flex min-h-[30px] items-center gap-1.5 rounded px-space-100 py-1 font-label text-label-sm whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5 text-on-success-tint" aria-hidden="true" />
              <span>Copied</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5 text-text-secondary" aria-hidden="true" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
      <pre className="overflow-x-auto p-space-200 font-mono text-mono-sm leading-relaxed text-text-primary bg-background-secondary">
        <code>{code}</code>
      </pre>
    </div>
  );
};
