"use client";
import { useEffect, useRef, useState } from "react";
import { request } from "./request";
import { isKind, kinds, type Draft, type Example } from "../types/expression";
interface EditorProps {
  initial: Draft;
  append?: boolean;
  close: () => void;
  commit: (draft: Draft, remove: boolean) => Promise<void>;
}
export default function Editor({
  initial,
  append,
  close,
  commit,
}: EditorProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const newExample = useRef<HTMLTextAreaElement>(null);
  const [start] = useState(() => ({
    ...initial,
    examples: append
      ? [...initial.examples, { english: "", translation: "", situation: "" }]
      : initial.examples,
  }));
  const [draft, setDraft] = useState(start);
  const [busy, setBusy] = useState(false),
    [assisting, setAssisting] = useState(""),
    [review, setReview] = useState(""),
    [assisted, setAssisted] = useState(false),
    [error, setError] = useState("");
  const change = <K extends keyof Draft>(name: K, value: Draft[K]) =>
    setDraft({ ...draft, [name]: value });
  const example = (index: number, name: keyof Example, value: string) =>
    change(
      "examples",
      draft.examples.map((e, i) => (i === index ? { ...e, [name]: value } : e)),
    );
  useEffect(() => {
    dialog.current?.showModal();
    if (append) newExample.current?.focus();
  }, [append]);
  const written = draft.examples.filter((e) => e.english.trim());
  const unexplained = written.filter((e) => !e.situation.trim());
  const untranslated = written.filter((e) => !e.translation.trim());
  async function assist(task: "examples" | "situations" | "translations") {
    setAssisting(task);
    setError("");
    const sentences = (
      task === "examples"
        ? written
        : task === "translations"
          ? untranslated
          : unexplained
    )
      .slice(0, 20)
      .map((e) => e.english);
    try {
      const result = await request<{
        term?: string;
        meaning?: string;
        examples?: Example[];
        translations?: string[];
        situations?: string[];
      }>("/api/assist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: draft.kind,
          term: draft.term,
          meaning: draft.meaning,
          task,
          sentences,
        }),
      });
      setAssisted(true);
      if (result.examples)
        setReview(
          [
            result.term &&
              result.term !== draft.term.trim() &&
              draft.term + " → " + result.term,
            result.meaning &&
              result.meaning !== draft.meaning.trim() &&
              draft.meaning + " → " + result.meaning,
          ]
            .filter(Boolean)
            .join(" · "),
        );
      setDraft((current) => {
        if (result.examples)
          return {
            ...current,
            term: result.term ?? current.term,
            meaning: result.meaning ?? current.meaning,
            examples: [
              ...current.examples.filter((e) => e.english.trim()),
              ...result.examples,
            ],
          };
        const field = task === "translations" ? "translation" : "situation";
        const queue = [...(result.translations ?? result.situations ?? [])];
        return {
          ...current,
          examples: current.examples.map((e) =>
            queue.length && e.english.trim() && !e[field].trim()
              ? { ...e, [field]: queue.shift() || "" }
              : e,
          ),
        };
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "AI 호출에 실패했어요.");
    } finally {
      setAssisting("");
    }
  }
  function dismiss() {
    if (busy || assisting) return;
    if (
      JSON.stringify(draft) !== JSON.stringify(start) &&
      !confirm("저장하지 않은 내용이 있어요. 닫을까요?")
    )
      return;
    close();
  }
  async function submit(remove = false) {
    if (remove && !confirm("표현과 예문을 함께 삭제할까요?")) return;
    setBusy(true);
    setError("");
    try {
      await commit(draft, remove);
    } catch (e) {
      setError(e instanceof Error ? e.message : "저장에 실패했어요.");
      setBusy(false);
    }
  }
  return (
    <dialog
      ref={dialog}
      className="max-md:inset-x-0 max-md:top-auto max-md:bottom-0 max-md:m-0 max-md:max-h-[94dvh] max-md:w-full max-md:max-w-full max-md:rounded-b-none max-md:px-5 max-md:pt-4 max-md:pb-[max(1rem,env(safe-area-inset-bottom))]"
      aria-labelledby="editor-title"
      onCancel={(e) => {
        e.preventDefault();
        dismiss();
      }}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <fieldset
          disabled={busy || Boolean(assisting)}
          className="m-0 min-w-0 border-0 p-0"
        >
          <div className="flex items-center justify-between gap-3">
            <h2 id="editor-title">{draft.id ? "표현 편집" : "표현 추가"}</h2>
            <button type="button" aria-label="닫기" onClick={dismiss}>
              ×
            </button>
          </div>
          <label>
            유형
            <select
              value={draft.kind}
              onChange={(e) => {
                if (isKind(e.target.value)) change("kind", e.target.value);
              }}
            >
              {kinds.map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          <label>
            영어 표현
            <input
              required
              maxLength={10000}
              value={draft.term}
              onChange={(e) => change("term", e.target.value)}
            />
          </label>
          <label>
            뜻
            <textarea
              required
              maxLength={10000}
              value={draft.meaning}
              onChange={(e) => change("meaning", e.target.value)}
            />
          </label>
          {review && <p role="status">AI 교정 내역 · {review}</p>}
          {draft.examples.map((item, i) => (
            <fieldset key={i}>
              <legend>예문 {i + 1}</legend>
              <label>
                영어 예문
                <textarea
                  required
                  maxLength={10000}
                  ref={i === draft.examples.length - 1 ? newExample : undefined}
                  value={item.english}
                  onChange={(e) => example(i, "english", e.target.value)}
                />
              </label>
              <label>
                예문 해석 (선택)
                <textarea
                  maxLength={10000}
                  value={item.translation}
                  onChange={(e) => example(i, "translation", e.target.value)}
                />
              </label>
              <label>
                떠올릴 상황 (선택)
                <input
                  maxLength={10000}
                  value={item.situation}
                  onChange={(e) => example(i, "situation", e.target.value)}
                />
              </label>
              <button
                type="button"
                onClick={() =>
                  change(
                    "examples",
                    draft.examples.filter((_, n) => n !== i),
                  )
                }
              >
                예문 삭제
              </button>
            </fieldset>
          ))}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() =>
                change("examples", [
                  ...draft.examples,
                  { english: "", translation: "", situation: "" },
                ])
              }
            >
              ＋ 예문 추가
            </button>
            <button
              type="button"
              disabled={!draft.term.trim() || !draft.meaning.trim()}
              title="영어 표현과 뜻을 입력하면 쓸 수 있어요"
              className="disabled:cursor-not-allowed disabled:opacity-50"
              onClick={() => assist("examples")}
            >
              {assisting === "examples"
                ? "만드는 중…"
                : "✨ AI 교정 및 예문 3개"}
            </button>
            {untranslated.length > 0 && (
              <button
                type="button"
                disabled={!draft.term.trim() || !draft.meaning.trim()}
                onClick={() => assist("translations")}
              >
                {assisting === "translations"
                  ? "번역 중…"
                  : `✨ 빈 해석 채우기 (${Math.min(20, untranslated.length)})`}
              </button>
            )}
            {unexplained.length > 0 && (
              <button type="button" onClick={() => assist("situations")}>
                {assisting === "situations"
                  ? "채우는 중…"
                  : `✨ 빈 상황 채우기 (${unexplained.length})`}
              </button>
            )}
          </div>
          {assisted && (
            <small className="mt-2 block">
              AI가 만든 내용은 저장 전에 확인하고 고쳐 주세요.
            </small>
          )}
          {error && <p role="alert" className="whitespace-pre-line [overflow-wrap:anywhere]">{error}</p>}
          <footer className="sticky bottom-0 bg-paper py-2 md:static">
            {draft.id && (
              <button type="button" onClick={() => submit(true)}>
                표현 삭제
              </button>
            )}
            <button className="flex-1 border-forest md:flex-none bg-forest text-white">
              {busy ? "처리 중…" : "저장"}
            </button>
          </footer>
        </fieldset>
      </form>
    </dialog>
  );
}
