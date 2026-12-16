import { useId, useState, type ReactNode } from "react";

function inline(text: string): ReactNode[] {
  const token = /([[^]\n]+\]\([^\s)]+\)|\*\*[^*]+\*\*|`[^`]+`)/g;
  return text.split(token).map((part, index) => {
    if (part.startsWith("**") && part.endsWith("**")) return <strong key={index}>{part.slice(2, -2)}</strong>;
    if (part.startsWith("`") && part.endsWith("`")) return <code key={index}>{part.slice(1, -1)}</code>;
    const link = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(part);
    if (link) {
      try {
        const url = new URL(link[2]);
        if (url.protocol === "https:" || url.protocol === "http:") {
          return <a key={index} href={url.href} target="_blank" rel="noreferrer">{link[1]}</a>;
        }
      } catch { /* Unsupported URLs remain visible as text. */ }
    }
    return part;
  });
}

export function MarkdownPreview({ value }: { value: string }) {
  const lines = value.replaceAll("\r\n", "\n").split("\n");
  const blocks = [];
  for (let index = 0; index < lines.length;) {
    const key = index;
    const line = lines[index++];
    if (!line.trim()) continue;
    if (/^```/.test(line)) {
      const code = [];
      while (index < lines.length && !/^```\s*$/.test(lines[index])) code.push(lines[index++]);
      index++;
      blocks.push(<pre key={key}><code>{code.join("\n")}</code></pre>);
    } else if (/^#{1,6}\s/.test(line)) {
      const [, level, title] = /^(#{1,6})\s+(.*)$/.exec(line) ?? [];
      if (level) blocks.push(
        <div key={key} role="heading" aria-level={Math.min(6, level.length + 2)} className="markdown-heading">{inline(title)}</div>,
      );
    } else {
      const list = /^(?:[-+*]|\d+\.)\s+(.+)$/;
      const item = list.exec(line);
      if (item) {
        const ordered = /^\d/.test(line);
        const items = [item[1]];
        while (index < lines.length && /^\d/.test(lines[index]) === ordered) {
          const next = list.exec(lines[index]);
          if (!next) break;
          items.push(next[1]); index++;
        }
        const Tag = ordered ? "ol" : "ul";
        blocks.push(<Tag key={key}>{items.map((entry, position) => <li key={position}>{inline(entry)}</li>)}</Tag>);
      } else {
        blocks.push(<p key={key}>{inline(line)}</p>);
      }
    }
  }
  return <div className="markdown-preview">{blocks.length ? blocks : <p className="muted">Nothing to preview yet.</p>}</div>;
}

export function MarkdownField({ label, value, onChange, readOnly }: {
  label: string; value: string; onChange: (value: string) => void; readOnly: boolean;
}) {
  const [preview, setPreview] = useState(false);
  const inputId = useId();
  if (readOnly) return <section className="field full" aria-label={label}><h3>{label}</h3><MarkdownPreview value={value} /></section>;
  return <div className="field full stack markdown-field">
    <label htmlFor={inputId}>{label}</label>
    <textarea id={inputId} value={value} onChange={(event) => onChange(event.target.value)} />
    <button className="btn" type="button" aria-expanded={preview} onClick={() => setPreview(!preview)}>
      {preview ? "Hide" : "Preview"} {label.toLowerCase()}
    </button>
    {preview && <section aria-label={`${label} Markdown preview`}><MarkdownPreview value={value} /></section>}
  </div>;
}
