"use client";

import { memo, useMemo } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import rehypeSanitize, { defaultSchema } from "rehype-sanitize";
import type { PluggableList } from "unified";
import { cn } from "./ui/primitives";

const mathSafeSchema = {
  ...defaultSchema,
  tagNames: [...(defaultSchema.tagNames ?? []), "span", "div", "code", "pre"],
  attributes: {
    ...defaultSchema.attributes,
    code: [["className", /^language-math$/, /^math-inline$/, /^math-display$/]],
    span: [["className", /^math-inline$/, /^math-display$/]],
    div: [["className", /^math-display$/]],
  },
};

const REMARK_PLUGINS: PluggableList = [remarkGfm, remarkMath];
const REHYPE_PLUGINS: PluggableList = [
  [rehypeSanitize, mathSafeSchema],
  [
    rehypeKatex,
    {
      trust: false,
      strict: false,
      throwOnError: false,
    },
  ],
];
const MARKDOWN_COMPONENTS: Components = {
  a: ({ children }) => <span>{children}</span>,
  img: () => null,
};

function normalizeLatexDelimiters(input: string): string {
  // Convert \[...\] and \(...\) to $$...$$ and $...$ so remark-math renders cleanly.
  return input
    .replace(/\\\[([\s\S]*?)\\\]/g, (_m, inner: string) => `$$\n${inner.trim()}\n$$`)
    .replace(/\\\(([\s\S]*?)\\\)/g, (_m, inner: string) => `$${inner.trim()}$`);
}

interface MathTextProps {
  content: string;
  className?: string;
  inline?: boolean;
  hindi?: boolean;
}

export const MathText = memo(function MathText({
  content,
  className,
  inline = false,
  hindi = false,
}: MathTextProps) {
  const prepared = useMemo(
    () => (content ? normalizeLatexDelimiters(content) : ""),
    [content]
  );

  if (!prepared) return null;

  return (
    <div
      className={cn(
        "study-prose break-words",
        inline && "[&_p]:inline [&_p]:m-0",
        hindi && "font-hindi",
        className
      )}
    >
      <ReactMarkdown
        skipHtml
        remarkPlugins={REMARK_PLUGINS}
        rehypePlugins={REHYPE_PLUGINS}
        components={MARKDOWN_COMPONENTS}
      >
        {prepared}
      </ReactMarkdown>
    </div>
  );
});
