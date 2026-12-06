'use client';

interface JsonViewerProps {
  data: Record<string, unknown> | null;
  title?: string;
  maxHeight?: string;
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function syntaxHighlight(json: string): string {
  // Escape first so payload text can never inject markup, then wrap tokens.
  return escapeHtml(json).replace(
    /("(\\u[a-zA-Z0-9]{4}|\\[^u]|[^\\"])*"(\s*:)?|\b(true|false|null)\b|-?\d+(?:\.\d*)?(?:[eE][+-]?\d+)?)/g,
    (match) => {
      let cls = 'json-number';
      if (/^"/.test(match)) {
        cls = /:$/.test(match) ? 'json-key' : 'json-string';
      } else if (/true|false/.test(match)) {
        cls = 'json-boolean';
      } else if (/null/.test(match)) {
        cls = 'json-null';
      }
      return `<span class="${cls}">${match}</span>`;
    }
  );
}

export default function JsonViewer({ data, title, maxHeight = '500px' }: JsonViewerProps) {
  if (!data) {
    return (
      <div className="json-viewer flex min-h-[200px] items-center justify-center">
        <p className="text-[16px] text-ink-2">No data available</p>
      </div>
    );
  }

  const highlighted = syntaxHighlight(JSON.stringify(data, null, 2));

  return (
    <div className="min-w-0">
      {title && <h3 className="mb-2 text-[16px] font-semibold text-ink">{title}</h3>}
      <div
        className="json-viewer"
        style={{ maxHeight }}
        tabIndex={0}
        role="region"
        aria-label={title ?? 'JSON data'}
        dangerouslySetInnerHTML={{ __html: highlighted }}
      />
    </div>
  );
}
