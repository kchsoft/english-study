"use client";
import { useEffect, useRef, useState } from "react";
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
  const [draft, setDraft] = useState(() => ({
    ...initial,
    examples: append
      ? [...initial.examples, { english: "", situation: "" }]
      : initial.examples,
  }));
  const [busy, setBusy] = useState(false),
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
        if (!busy) close();
      }}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <fieldset disabled={busy} className="m-0 min-w-0 border-0 p-0">
          <div className="flex items-center justify-between gap-3">
            <h2 id="editor-title">{draft.id ? "표현 편집" : "표현 추가"}</h2>
            <button type="button" aria-label="닫기" onClick={close}>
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
          <button
            type="button"
            onClick={() =>
              change("examples", [
                ...draft.examples,
                { english: "", situation: "" },
              ])
            }
          >
            ＋ 예문 추가
          </button>
          {error && <p role="alert">{error}</p>}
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
