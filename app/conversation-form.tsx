"use client";
import { useState } from "react";
import type { Conversation, SavedConversation } from "../types/conversation";
import { request } from "./request";
import Sound from "./sound";

const empty: Conversation = { korean: "", english: "", phrases: [] };
const row = { phrase: "", meaning: "" };
function editable(card: Conversation) {
  return { ...card, phrases: card.phrases.length ? card.phrases : [row] };
}
export default function ConversationForm({
  initial,
  onSave,
  cancel,
}: {
  initial?: SavedConversation;
  onSave: (card: SavedConversation) => void;
  cancel?: () => void;
}) {
  const [draft, set] = useState(() => editable(initial ?? empty));
  const [busy, wait] = useState("");
  const [error, report] = useState("");
  const { korean, english, phrases } = draft;
  const active = phrases.filter((p) => p.phrase.trim() || p.meaning.trim());
  const filled = !!english.trim() || !!active.length;
  function change(i: number, patch: Partial<typeof row>) {
    set({
      ...draft,
      phrases: phrases.map((p, n) => (n === i ? { ...p, ...patch } : p)),
    });
  }
  async function submit(action: "save" | "fill" | "replace") {
    if (busy || !korean.trim()) return;
    if (action !== "replace" && active.some((p) => !p.phrase.trim()))
      return report("뜻에 해당하는 영어 단어나 숙어를 입력해 주세요.");
    if (
      action === "replace" &&
      !confirm(
        "영어 문장과 단어·숙어를 모두 새로 생성할까요? 입력한 내용을 대체합니다.",
      )
    )
      return;
    wait(action);
    report("");
    try {
      const card = { korean, english, phrases: active };
      const options = {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      };
      if (action !== "save") {
        const result = await request<Conversation>("/api/assist", {
          ...options,
          body: JSON.stringify({
            task: "conversation",
            ...(action === "replace" ? { korean } : card),
          }),
        });
        set(editable(result));
      } else {
        const saved = await request<SavedConversation>(
          "/api/conversations" + (initial ? "/" + initial.id : ""),
          {
            ...options,
            method: initial ? "PUT" : "POST",
            body: JSON.stringify(card),
          },
        );
        set(editable(empty));
        onSave(saved);
      }
    } catch (e) {
      report(e instanceof Error ? e.message : "다시 시도해 주세요.");
    } finally {
      wait("");
    }
  }
  return (
    <form
      className="relative rounded-2xl border border-stone-200 bg-paper p-4 sm:p-6"
      onSubmit={(e) => {
        e.preventDefault();
        void submit("save");
      }}
    >
      {cancel && (
        <button
          type="button"
          aria-label="작성 창 닫기"
          disabled={!!busy}
          onClick={cancel}
          className="absolute right-2 top-1.5 size-11 border-0 bg-transparent p-0 text-2xl text-stone-600 sm:right-4 sm:top-3"
        >
          ×
        </button>
      )}
      <fieldset
        disabled={!!busy}
        className="m-0 min-w-0 space-y-4 border-0 p-0"
      >
        <legend className="font-semibold text-forest">
          {initial ? "회화 카드 편집" : "새 회화 카드"}
        </legend>
        <label>
          한국어 <small>필수 · 한국어만 먼저 저장해도 돼요.</small>
          <textarea
            className="mt-1"
            rows={2}
            required
            maxLength={1000}
            value={korean}
            onChange={(e) => set({ ...draft, korean: e.target.value })}
            placeholder="혹시 시간 되실 때 제가 올린 코드 한번 봐주실 수 있을까요?"
          />
        </label>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className="border-forest bg-sage text-forest"
            disabled={!korean.trim()}
            onClick={() => submit("fill")}
          >
            {busy === "fill" ? "채우는 중…" : "AI로 빈칸 채우기"}
          </button>
          {filled && (
            <button
              type="button"
              disabled={!korean.trim()}
              onClick={() => submit("replace")}
            >
              {busy === "replace" ? "생성 중…" : "AI로 다시 생성"}
            </button>
          )}
          <small>입력한 영어와 표현은 빈칸을 채울 때 유지돼요.</small>
        </div>
        <div>
          <div className="flex items-center justify-between">
            <span>영어 문장</span>
            {english.trim() && <Sound text={english} />}
          </div>
          <textarea
            aria-label="영어 문장"
            lang="en"
            rows={2}
            maxLength={4000}
            value={english}
            onChange={(e) => set({ ...draft, english: e.target.value })}
            placeholder="직접 쓰거나 AI로 채워 보세요."
          />
        </div>
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            단어·숙어와 뜻{" "}
            <button
              type="button"
              disabled={phrases.length >= 5}
              onClick={() => set({ ...draft, phrases: [...phrases, row] })}
            >
              + 표현 추가 ({phrases.length}/5)
            </button>
          </div>
          {phrases.map((p, i) => (
            <div
              key={i}
              className="flex items-center gap-1 border-t border-stone-200 pt-2"
            >
              <div className="grid min-w-0 flex-1 gap-1 sm:grid-cols-2">
                <input
                  aria-label={"영어 표현 " + (i + 1)}
                  lang="en"
                  placeholder="단어 또는 숙어"
                  maxLength={180}
                  value={p.phrase}
                  onChange={(e) => change(i, { phrase: e.target.value })}
                />
                <input
                  aria-label={"한국어 뜻 " + (i + 1)}
                  placeholder="한국어 뜻"
                  maxLength={300}
                  value={p.meaning}
                  onChange={(e) => change(i, { meaning: e.target.value })}
                />
              </div>
              {p.phrase.trim() && <Sound text={p.phrase} />}
              <button
                type="button"
                className="size-11 border-0 bg-transparent"
                aria-label={"표현 삭제 " + (i + 1)}
                onClick={() =>
                  set(
                    editable({
                      ...draft,
                      phrases: phrases.filter((_, n) => n !== i),
                    }),
                  )
                }
              >
                ×
              </button>
            </div>
          ))}
        </div>
        {error && <p role="alert" className="whitespace-pre-line [overflow-wrap:anywhere]">{error}</p>}
        <footer>
          {cancel && (
            <button type="button" onClick={cancel}>
              취소
            </button>
          )}
          <button
            className="border-forest bg-forest text-white disabled:opacity-50"
            disabled={!korean.trim()}
          >
            {busy === "save" ? "저장 중…" : initial ? "수정 저장" : "카드 저장"}
          </button>
        </footer>
      </fieldset>
    </form>
  );
}
