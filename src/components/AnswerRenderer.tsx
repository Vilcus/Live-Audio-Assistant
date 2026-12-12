import { useState, type ReactNode } from "react";
import { Check, Copy } from "lucide-react";

interface Segment {
  type: "text" | "code";
  content: string;
  lang?: string;
}

function splitCodeBlocks(markdown: string): Segment[] {
  const segments: Segment[] = [];
  const regex = /```([a-zA-Z0-9_+-]*)\r?\n([\s\S]*?)```/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(markdown)) !== null) {
    if (match.index > lastIndex) {
      segments.push({
        type: "text",
        content: markdown.slice(lastIndex, match.index),
      });
    }
    segments.push({
      type: "code",
      lang: match[1] || "code",
      content: match[2].replace(/\n$/, ""),
    });
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < markdown.length) {
    segments.push({
      type: "text",
      content: markdown.slice(lastIndex),
    });
  }

  return segments;
}

function renderInline(text: string): ReactNode[] {
  const parts = text.split(/(`[^`]+`|\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("`") && part.endsWith("`") && part.length >= 2) {
      return (
        <code key={idx} className="inline-code">
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith("**") && part.endsWith("**") && part.length >= 4) {
      return <strong key={idx}>{part.slice(2, -2)}</strong>;
    }
    return part;
  });
}

function TextBlock({ content }: { content: string }) {
  const lines = content.split(/\r?\n/);
  const elements: ReactNode[] = [];
  let listItems: ReactNode[] = [];

  const flushList = (keyPrefix: string) => {
    if (listItems.length > 0) {
      elements.push(
        <ul key={`${keyPrefix}-ul`} className="answer-list">
          {listItems}
        </ul>
      );
      listItems = [];
    }
  };

  lines.forEach((rawLine, idx) => {
    const line = rawLine.trim();
    if (!line) {
      flushList(`empty-${idx}`);
      return;
    }

    const bulletMatch = line.match(/^(?:[-*•]|\d+\.)\s+(.*)$/);
    if (bulletMatch) {
      listItems.push(<li key={`li-${idx}`}>{renderInline(bulletMatch[1])}</li>);
      return;
    }

    flushList(`line-${idx}`);
    const headingMatch = line.match(/^#{1,3}\s+(.*)$/);
    if (headingMatch) {
      elements.push(
        <div key={`h-${idx}`} className="answer-heading">
          {renderInline(headingMatch[1])}
        </div>
      );
    } else {
      elements.push(
        <p key={`p-${idx}`} className="answer-paragraph">
          {renderInline(line)}
        </p>
      );
    }
  });

  flushList("end");
  return <>{elements}</>;
}

function CodeBlock({ lang, code }: { lang: string; code: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(code).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="code-embed">
      <div className="code-embed-header">
        <span className="code-lang">{lang}</span>
        <button type="button" className="code-copy-btn" onClick={handleCopy}>
          {copied ? <Check size={12} /> : <Copy size={12} />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <pre className="code-embed-body">
        <code>{code}</code>
      </pre>
    </div>
  );
}

export function AnswerRenderer({ text }: { text: string }) {
  const segments = splitCodeBlocks(text);
  return (
    <div className="answer-root">
      {segments.map((seg, idx) =>
        seg.type === "code" ? (
          <CodeBlock key={idx} lang={seg.lang || "code"} code={seg.content} />
        ) : (
          <TextBlock key={idx} content={seg.content} />
        )
      )}
    </div>
  );
}
