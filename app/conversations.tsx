"use client";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type {
  ConversationPage,
  SavedConversation,
} from "../types/conversation";
import { request } from "./request";
import ConversationForm from "./conversation-form";
import Sound from "./sound";

const base = "/api/conversations?page=1";
const storageKey = "phrasebook:openConversations";
function readOpen(): Set<string> {
  try {
    const ids = JSON.parse(localStorage.getItem(storageKey) ?? "[]");
    if (Array.isArray(ids))
      return new Set(ids.filter((id) => typeof id === "string"));
  } catch {}
  return new Set();
}
function Card({
  card,
  open,
  toggle,
  review,
  children,
}: {
  card: SavedConversation;
  open: boolean;
  toggle: () => void;
  review: boolean;
  children: React.ReactNode;
}) {
  const [step, setStep] = useState(0);
  const last = card.english && card.phrases.length ? 2 : 1;
  const expanded = review ? step > 0 : open;
  const panel = "answer-" + card.id;
  const spans = card.phrases
    .map(({ phrase }) => {
      const start = card.english.toLowerCase().indexOf(phrase.toLowerCase());
      return { start, end: start + phrase.length };
    })
    .sort((a, b) => a.start - b.start || b.end - a.end);
  let offset = 0;
  const highlighted = spans.map(({ start, end }) => {
    if (start < offset) return null;
    const before = card.english.slice(offset, start);
    offset = end;
    return (
      <span key={start}>
        {before}
        <mark className="bg-sage text-forest">
          {card.english.slice(start, end)}
        </mark>
      </span>
    );
  });

  return (
    <article className={expanded ? "border-forest/30 shadow-sm" : ""}>
      <h3 className="m-0 font-normal">
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={panel}
          onClick={() => (review ? setStep(expanded ? 0 : last) : toggle())}
          className="flex w-full items-center gap-4 rounded-none border-0 bg-transparent p-4 text-left hover:bg-sage/30 focus-visible:-outline-offset-4 sm:p-5"
        >
          <span className="min-w-0 flex-1">
            <span className="mb-1 flex flex-wrap items-center gap-2 text-xs font-medium text-stone-600">
              내가 하고 싶은 말
              {!card.english && (
                <span className="rounded bg-amber-50 px-1.5 text-amber-900">
                  영어 작성 전
                </span>
              )}
            </span>
            <span className="block whitespace-pre-line text-base font-medium leading-relaxed sm:text-lg">
              {card.korean}
            </span>
          </span>
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            className={
              "size-5 shrink-0 text-forest motion-safe:transition-transform " +
              (expanded ? "rotate-180" : "")
            }
          >
            <path d="m5 9 7 7 7-7" />
          </svg>
        </button>
      </h3>
      <div
        id={panel}
        hidden={!expanded}
        className="divide-y divide-stone-200 border-t border-stone-200 [&>section]:px-5 [&>section]:py-3"
      >
        {expanded && (
          <>
            {!!card.english && (
              <section className="bg-sage/20">
                <div className="flex items-center justify-between">
                  <small>영어로 표현하기</small>
                  <Sound text={card.english} />
                </div>
                <p
                  lang="en"
                  className="whitespace-pre-line font-serif text-xl sm:text-2xl leading-relaxed text-forest"
                >
                  {highlighted}
                  {card.english.slice(offset)}
                </p>
              </section>
            )}
            {(!review || step === last) && !!card.phrases.length && (
              <section>
                <small>핵심 단어와 숙어</small>
                <ul className="mt-2 divide-y divide-stone-100">
                  {card.phrases.map(({ phrase, meaning }, i) => (
                    <li className="flex items-center gap-3 py-2" key={i}>
                      <div className="flex-1 sm:grid sm:grid-cols-2 sm:items-center sm:gap-3">
                        <span lang="en" className="font-semibold text-forest">
                          {phrase}
                        </span>
                        <span className="block text-stone-700">
                          {meaning || "뜻 미입력"}
                        </span>
                      </div>
                      <Sound text={phrase} />
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {!card.english && !card.phrases.length && (
              <section>
                <small>편집에서 영어 문장과 표현을 추가해 보세요.</small>
              </section>
            )}
            <footer className="mt-0 p-3">{children}</footer>
          </>
        )}
      </div>
      {review && (
        <div className="border-t border-stone-200 px-4 py-2">
          <button onClick={() => setStep(step === last ? 0 : step + 1)}>
            {step === last
              ? "다시 가리기"
              : step === 0 && card.english
                ? "영어 보기"
                : card.phrases.length
                  ? "뜻 보기"
                  : "카드 열기"}
          </button>
        </div>
      )}
    </article>
  );
}

export default function Conversations() {
  const [cards, setCards] = useState<SavedConversation[]>([]);
  const [open, setOpen] = useState(new Set<string>());
  const [review, setReview] = useState(false);
  const [total, setTotal] = useState<number>();
  const [editor, setEditor] = useState<SavedConversation | "new" | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const more = useRef<HTMLButtonElement>(null);
  const [next, setNext] = useState<string | null>("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  useLayoutEffect(() => {
    setOpen(readOpen());
    return () => window.speechSynthesis?.cancel();
  }, []);
  function remember(ids: Set<string>) {
    setOpen(ids);
    try {
      localStorage.setItem(storageKey, JSON.stringify([...ids]));
    } catch {}
  }
  function toggle(id: string, show: boolean) {
    const ids = new Set(open);
    if (show) ids.add(id);
    else ids.delete(id);
    remember(ids);
  }
  useEffect(() => {
    if (!loading || next === null) return;
    const ctl = new AbortController();
    setError("");
    request<ConversationPage>(
      base + (next ? "&after=" + encodeURIComponent(next) : ""),
      { signal: ctl.signal },
    )
      .then((page) => {
        if (ctl.signal.aborted) return;
        setCards((prev) => [...prev, ...page.items]);
        if (page.total !== undefined) setTotal(page.total);
        setNext(page.next);
      })
      .catch((e) => {
        if (!ctl.signal.aborted) setError(e.message);
      })
      .finally(() => {
        if (!ctl.signal.aborted) setLoading(false);
      });
    return () => ctl.abort();
  }, [loading, next]);
  useEffect(() => {
    if (
      !more.current ||
      loading ||
      error ||
      editor ||
      deleting ||
      typeof IntersectionObserver === "undefined"
    )
      return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) setLoading(true);
      },
      { rootMargin: "300px 0px" },
    );
    observer.observe(more.current);
    return () => observer.disconnect();
  }, [next, loading, error, editor, deleting]);
  useLayoutEffect(() => {
    if (!editor) return;
    const node = dialog.current!;
    node.showModal();
    node.scrollTop = 0;
    node.querySelector("textarea")?.focus();
    return () => node.close();
  }, [editor]);
  async function remove(id: string) {
    if (deleting || !confirm("이 회화 카드를 삭제할까요?")) return;
    setDeleting(true);
    setDeleteError("");
    try {
      await request("/api/conversations/" + id, { method: "DELETE" });
      setCards((prev) => prev.filter((c) => c.id !== id));
      setTotal((n) => (n === undefined ? n : n - 1));
      toggle(id, false);
    } catch (e) {
      setDeleteError(e instanceof Error ? e.message : "삭제하지 못했어요.");
    } finally {
      setDeleting(false);
    }
  }
  return (
    <main className="mx-auto max-w-3xl px-4 pt-6 pb-28 md:pt-10">
      <div className="flex items-center justify-between gap-2">
        <h1 className="max-sm:text-2xl">나만의 회화</h1>
        <button
          className="flex min-h-11 shrink-0 items-center gap-1.5 border-forest bg-forest px-4 font-semibold text-white"
          disabled={deleting || total === undefined}
          onClick={() => setEditor("new")}
        >
          <span aria-hidden="true" className="text-xl">
            +
          </span>
          새 회화
        </button>
      </div>
      <div className="mt-6 mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base">
          저장한 회화{" "}
          {total !== undefined && (
            <span className="ml-1 text-forest">{total}</span>
          )}
        </h2>
        {!!cards.length && (
          <div className="flex items-center gap-1 text-sm max-[360px]:text-xs">
            {!review && open.size > 0 && (
              <button
                className="border-0 bg-transparent px-2 text-stone-600"
                onClick={() => remember(new Set())}
              >
                모두 접기
              </button>
            )}
            <button
              aria-pressed={review}
              className="px-2 aria-pressed:bg-sage"
              onClick={() => setReview(!review)}
            >
              {review ? "복습 끝내기" : "가리고 복습"}
            </button>
          </div>
        )}
      </div>
      {deleteError && <p role="alert">{deleteError}</p>}
      {!cards.length && !loading && !error && (
        <p className="rounded-2xl border border-dashed border-stone-300 p-8 text-center text-stone-600">
          새 회화에서 말하고 싶은 문장을 한국어로 적어 보세요.
        </p>
      )}
      <div className="space-y-3">
        {cards.map((card) => (
          <Card
            key={card.id + String(review)}
            card={card}
            review={review}
            open={open.has(card.id)}
            toggle={() => toggle(card.id, !open.has(card.id))}
          >
            <button
              className="border-0 bg-transparent text-sm text-stone-600"
              disabled={deleting}
              onClick={() => remove(card.id)}
            >
              삭제
            </button>
            <button disabled={deleting} onClick={() => setEditor(card)}>
              편집
            </button>
          </Card>
        ))}
      </div>
      <div
        className="mt-4 text-center text-sm text-stone-600"
        aria-live="polite"
      >
        {error && !loading && <p role="alert">{error}</p>}
        {loading ? (
          <span>불러오는 중…</span>
        ) : next !== null ? (
          <button ref={more} onClick={() => setLoading(true)}>
            {error ? "다시 시도" : "더 보기"}
          </button>
        ) : cards.length >= 20 ? (
          "마지막 회화까지 모두 봤어요."
        ) : null}
      </div>
      {editor && (
        <dialog
          ref={dialog}
          aria-label={editor === "new" ? "새 회화 카드" : "회화 카드 편집"}
          className="w-[min(680px,96vw)] p-0 overscroll-contain backdrop:bg-black/40"
          onCancel={(e) => {
            e.preventDefault();
            if (!dialog.current?.querySelector("fieldset:disabled"))
              setEditor(null);
          }}
        >
          <ConversationForm
            initial={editor === "new" ? undefined : editor}
            cancel={() => setEditor(null)}
            onSave={(saved) => {
              if (editor === "new") {
                setCards((prev) => [saved, ...prev]);
                setTotal((n) => (n ?? 0) + 1);
                setReview(false);
                toggle(saved.id, true);
              } else
                setCards((prev) =>
                  prev.map((c) => (c.id === saved.id ? saved : c)),
                );
              setEditor(null);
            }}
          />
        </dialog>
      )}
    </main>
  );
}
