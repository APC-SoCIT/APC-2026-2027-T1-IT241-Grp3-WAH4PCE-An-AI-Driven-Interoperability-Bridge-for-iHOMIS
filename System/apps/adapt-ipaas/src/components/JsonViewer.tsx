'use client';

import type { ReactNode } from 'react';

interface JsonViewerProps {
  data: Record<string, unknown> | null;
  title?: string;
  maxHeight?: string;
}

const TOKEN_RE =
  /("(\\u[a-zA-Z0-9]{4}|\\[^u]|[^\\"])*"(\s*:)?|\b(true|false|null)\b|-?\d+(?:\.\d*)?(?:[eE][+-]?\d+)?)/g;

/** Renders syntax-highlighted JSON purely as React text nodes (no dangerouslySetInnerHTML). */
function renderHighlightedJson(json: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  TOKEN_RE.lastIndex = 0;
  while ((match = TOKEN_RE.exec(json)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(json.slice(lastIndex, match.index));
    }
    const token = match[0];
    let cls = 'json-number';
    if (token.startsWith('"')) {
      cls = token.endsWith(':') ? 'json-key' : 'json-string';
    } else if (token === 'true' || token === 'false') {
      cls = 'json-boolean';
    } else if (token === 'null') {
      cls = 'json-null';
    }
    nodes.push(
      <span key={key++} className={cls}>
        {token}
      </span>
    );
    lastIndex = TOKEN_RE.lastIndex;
  }

  if (lastIndex < json.length) {
    nodes.push(json.slice(lastIndex));
  }
  return nodes;
}

export default function JsonViewer({ data, title, maxHeight = '500px' }: JsonViewerProps) {
  if (!data) {
    return (
      <div className="json-viewer flex min-h-[200px] items-center justify-center">
        <p className="text-[16px] text-ink-2">No data available</p>
      </div>
    );
  }

  const formatted = JSON.stringify(data, null, 2);

  return (
    <div className="min-w-0">
      {title && <h3 className="mb-2 text-[16px] font-semibold text-ink">{title}</h3>}
      <div
        className="json-viewer"
        style={{ maxHeight }}
        tabIndex={0}
        role="region"
        aria-label={title ?? 'JSON data'}
      >
        {renderHighlightedJson(formatted)}
      </div>
    </div>
  );
}
