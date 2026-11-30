"use client";

import type { Components } from "react-markdown";
import ReactMarkdown from "react-markdown";
import { Children, type ReactNode } from "react";
import rehypeKatex from "rehype-katex";
import remarkBreaks from "remark-breaks";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";

import { normalizeAiText } from "@/lib/learning/richText";

const markdownComponents: Components = {
  h1: ({ children }) => <h3 className="mt-4 mb-2 font-serif text-lg font-semibold leading-tight text-[#302d29] first:mt-0">{children}</h3>,
  h2: ({ children }) => <h3 className="mt-4 mb-2 font-serif text-lg font-semibold leading-tight text-[#302d29] first:mt-0">{children}</h3>,
  h3: ({ children }) => <h4 className="mt-3 mb-1.5 font-serif text-base font-semibold leading-tight text-[#38332d] first:mt-0">{children}</h4>,
  h4: ({ children }) => <h5 className="mt-3 mb-1.5 text-sm font-semibold text-[#38332d] first:mt-0">{children}</h5>,
  p: ({ children }) => <p className="mb-2 last:mb-0">{children}</p>,
  ul: ({ children }) => <ul className="my-2 list-disc space-y-1 pl-5">{children}</ul>,
  ol: ({ children }) => <ol className="my-2 list-decimal space-y-1 pl-5">{children}</ol>,
  li: ({ children }) => <li className="pl-1">{children}</li>,
  blockquote: ({ children }) => (
    <blockquote className="my-3 border-l-2 border-[#b93832]/55 pl-4 text-[#6a6056] italic">
      {children}
    </blockquote>
  ),
  strong: ({ children }) => <strong className="font-semibold text-[#302d29]">{children}</strong>,
  em: ({ children }) => <em className="text-[#665e55]">{children}</em>,
  hr: () => <hr className="my-4 border-[#e7ded5]" />,
  pre: ({ children }) => (
    <pre className="my-3 max-w-full overflow-x-auto rounded-[1.15rem_0.6rem_1.15rem_0.6rem] border border-[#e6ddd3] bg-[#f5f0e9] p-4 text-xs leading-5 text-[#4d463e]">
      {children}
    </pre>
  ),
  code: ({ children, className, ...props }) => {
    const isCodeBlock = Boolean(className?.includes("language-"));
    return (
      <code
        className={
          isCodeBlock
            ? className
            : "rounded-md bg-[#f2e6e0] px-1.5 py-0.5 font-mono text-[0.9em] text-[#8f352e]"
        }
        {...props}
      >
        {children}
      </code>
    );
  },
  table: ({ children }) => (
    <div className="my-3 max-w-full overflow-x-auto rounded-[1.1rem_0.6rem_1.1rem_0.6rem] border border-[#e7ded5]">
      <table className="w-full min-w-[20rem] border-collapse text-left text-xs">{children}</table>
    </div>
  ),
  thead: ({ children }) => <thead className="bg-[#f6eee7] text-[#51483f]">{children}</thead>,
  th: ({ children }) => <th className="border-b border-[#e7ded5] px-3 py-2 font-semibold">{children}</th>,
  td: ({ children }) => <td className="border-b border-[#eee7df] px-3 py-2 align-top">{children}</td>,
  a: ({ children, href, ...props }) => (
    <a
      {...props}
      href={href}
      className="font-medium text-[#a33a33] underline decoration-[#b93832]/35 underline-offset-2 transition-colors hover:text-[#7f2d27]"
      target={href?.startsWith("http") ? "_blank" : undefined}
      rel={href?.startsWith("http") ? "noreferrer" : undefined}
    >
      {children}
    </a>
  ),
  input: ({ checked, ...props }) => (
    <input
      {...props}
      type="checkbox"
      checked={checked ?? false}
      readOnly
      className="mr-2 accent-[#b93832]"
      aria-label={checked ? "Concluído" : "Pendente"}
    />
  ),
};

type LearningRichTextProps = {
  children: ReactNode;
  className?: string;
};

export function LearningRichText({ children, className }: LearningRichTextProps) {
  const content = normalizeAiText(
    Children.toArray(children)
      .map((child) => (typeof child === "string" || typeof child === "number" ? String(child) : ""))
      .join(""),
  );

  return (
    <div className={`learning-rich-text min-w-0 text-[14px] leading-7 text-[#4b443c] ${className ?? ""}`}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath, remarkBreaks]}
        rehypePlugins={[[rehypeKatex, { throwOnError: false, strict: false }]]}
        components={markdownComponents}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}
