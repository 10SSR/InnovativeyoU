"use client";

import { useEffect, useRef } from "react";
import { EditorState } from "@codemirror/state";
import { EditorView, keymap, lineNumbers, highlightActiveLine } from "@codemirror/view";
import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import { searchKeymap, search } from "@codemirror/search";
import { autocompletion, type CompletionContext } from "@codemirror/autocomplete";
import { cpp } from "@codemirror/lang-cpp";
import { python } from "@codemirror/lang-python";
import { javascript } from "@codemirror/lang-javascript";
import { oneDark } from "@codemirror/theme-one-dark";
import { ARDUINO_COMPLETIONS } from "@/lib/workspace/code/snippets";

function arduinoCompletionSource(context: CompletionContext) {
  const word = context.matchBefore(/[\w.]*/);
  if (!word || (word.from === word.to && !context.explicit)) return null;
  return {
    from: word.from,
    options: ARDUINO_COMPLETIONS,
  };
}

export function CodeEditorCm({
  value,
  language,
  dark = true,
  fontSize = 13,
  onChange,
}: {
  value: string;
  language: "cpp" | "python" | "javascript";
  dark?: boolean;
  fontSize?: number;
  onChange: (next: string) => void;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const onChangeRef = useRef(onChange);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    if (!hostRef.current) return;

    const langExt =
      language === "python" ? python() : language === "javascript" ? javascript() : cpp();

    const extensions = [
      lineNumbers(),
      highlightActiveLine(),
      history(),
      search(),
      autocompletion({ override: [arduinoCompletionSource] }),
      keymap.of([...defaultKeymap, ...historyKeymap, ...searchKeymap]),
      langExt,
      EditorView.theme({
        "&": { fontSize: `${fontSize}px`, height: "380px" },
        ".cm-scroller": { overflow: "auto", fontFamily: "var(--ws-font-mono), monospace" },
      }),
      EditorView.updateListener.of((update) => {
        if (update.docChanged) {
          onChangeRef.current(update.state.doc.toString());
        }
      }),
    ];

    if (dark) extensions.push(oneDark);

    const state = EditorState.create({ doc: value, extensions });
    const view = new EditorView({ state, parent: hostRef.current });
    viewRef.current = view;

    return () => {
      view.destroy();
      viewRef.current = null;
    };
    // Recreate editor when language, theme, or fontSize changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [language, dark, fontSize]);

  // Sync external value changes (e.g. file switch, snippet, AI accept)
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const current = view.state.doc.toString();
    if (current !== value) {
      view.dispatch({
        changes: { from: 0, to: current.length, insert: value },
      });
    }
  }, [value]);

  return <div ref={hostRef} data-testid="ws-code-editor" className="border border-[var(--ws-line)]" />;
}
