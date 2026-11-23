import React, { useEffect, useRef } from 'react';
import { EditorView, keymap, lineNumbers, highlightActiveLine, highlightActiveLineGutter, drawSelection, dropCursor, rectangularSelection, highlightSpecialChars } from '@codemirror/view';
import { EditorState, Compartment } from '@codemirror/state';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { indentOnInput, bracketMatching, foldGutter, foldKeymap, syntaxHighlighting, HighlightStyle, indentUnit } from '@codemirror/language';
import { closeBrackets, closeBracketsKeymap, autocompletion, completionKeymap } from '@codemirror/autocomplete';
import { searchKeymap, highlightSelectionMatches } from '@codemirror/search';
import { tags as t } from '@lezer/highlight';
import { javascript } from '@codemirror/lang-javascript';
import { python } from '@codemirror/lang-python';
import { cpp } from '@codemirror/lang-cpp';
import { java } from '@codemirror/lang-java';

const LANG = { javascript: () => javascript(), python: () => python(), c: () => cpp(), cpp: () => cpp(), java: () => java() };

// "Ember & Stone" colours for the editor
const theme = EditorView.theme(
  {
    '&': { height: '100%', backgroundColor: '#141110', color: '#EDE6DA', fontSize: '13px' },
    '.cm-scroller': { fontFamily: '"JetBrains Mono", ui-monospace, monospace', lineHeight: '1.6' },
    '.cm-content': { caretColor: '#E8A06A', padding: '12px 0' },
    '.cm-cursor, .cm-dropCursor': { borderLeftColor: '#E8A06A' },
    '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, ::selection': { backgroundColor: 'rgba(232,160,106,0.25) !important' },
    '.cm-gutters': { backgroundColor: '#141110', color: 'rgba(237,230,218,0.28)', border: 'none', borderRight: '1px solid rgba(255,255,255,0.06)' },
    '.cm-activeLine': { backgroundColor: 'rgba(255,255,255,0.03)' },
    '.cm-activeLineGutter': { backgroundColor: 'rgba(255,255,255,0.04)', color: 'rgba(237,230,218,0.6)' },
    '.cm-matchingBracket': { backgroundColor: 'rgba(143,179,154,0.25)', outline: 'none' },
    '.cm-tooltip': { backgroundColor: '#1D1917', border: '1px solid rgba(255,255,255,0.1)' },
    '.cm-tooltip-autocomplete > ul > li[aria-selected]': { backgroundColor: 'rgba(232,160,106,0.25)', color: '#EDE6DA' },
    '.cm-foldPlaceholder': { backgroundColor: 'transparent', border: 'none', color: '#E8A06A' },
  },
  { dark: true }
);
const highlight = HighlightStyle.define([
  { tag: [t.keyword, t.controlKeyword, t.moduleKeyword, t.operatorKeyword], color: '#E8A06A' },
  { tag: [t.string, t.special(t.string), t.regexp], color: '#A9C8A0' },
  { tag: [t.number, t.bool, t.null, t.atom], color: '#E0B66A' },
  { tag: [t.comment, t.lineComment, t.blockComment], color: 'rgba(237,230,218,0.4)', fontStyle: 'italic' },
  { tag: [t.function(t.variableName), t.function(t.propertyName)], color: '#F2CFA6' },
  { tag: [t.typeName, t.className, t.namespace], color: '#9FC1C8' },
  { tag: [t.definition(t.variableName)], color: '#EDE6DA' },
  { tag: [t.propertyName], color: '#D9CBB8' },
  { tag: [t.operator, t.punctuation, t.bracket], color: 'rgba(237,230,218,0.7)' },
  { tag: [t.processingInstruction, t.meta], color: '#C9A0DC' },
]);

/** CodeMirror 6 editor with syntax highlighting for the coding round. */
export default function CodeEditor({ value, onChange, language = 'javascript', label = 'Code editor', height = 420 }) {
  const host = useRef(null);
  const view = useRef(null);
  const langSlot = useRef(new Compartment());
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  useEffect(() => {
    const v = new EditorView({
      parent: host.current,
      state: EditorState.create({
        doc: value,
        extensions: [
          lineNumbers(),
          highlightActiveLineGutter(),
          highlightSpecialChars(),
          history(),
          foldGutter(),
          drawSelection(),
          dropCursor(),
          EditorState.allowMultipleSelections.of(true),
          indentOnInput(),
          indentUnit.of('    '),
          bracketMatching(),
          closeBrackets(),
          autocompletion(),
          rectangularSelection(),
          highlightActiveLine(),
          highlightSelectionMatches(),
          keymap.of([indentWithTab, ...closeBracketsKeymap, ...defaultKeymap, ...searchKeymap, ...historyKeymap, ...foldKeymap, ...completionKeymap]),
          syntaxHighlighting(highlight),
          theme,
          langSlot.current.of((LANG[language] || LANG.javascript)()),
          EditorView.contentAttributes.of({ 'aria-label': label, autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false' }),
          EditorView.updateListener.of((u) => {
            if (u.docChanged) onChangeRef.current?.(u.state.doc.toString());
          }),
        ],
      }),
    });
    view.current = v;
    return () => v.destroy();
    // created once; value/language changes are applied below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    view.current?.dispatch({ effects: langSlot.current.reconfigure((LANG[language] || LANG.javascript)()) });
  }, [language]);

  // External value changes (reset, language switch, loaded draft)
  useEffect(() => {
    const v = view.current;
    if (v && value !== v.state.doc.toString()) v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: value } });
  }, [value]);

  return <div ref={host} style={{ height }} className="overflow-hidden rounded-2xl border border-white/10 [&_.cm-editor]:h-full [&_.cm-editor.cm-focused]:outline-none" />;
}
