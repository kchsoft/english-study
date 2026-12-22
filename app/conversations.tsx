"use client";
import { useEffect, useState } from "react";
import type { Conversation, SavedConversation } from "../types/conversation";
import { request } from "./request";
import ConversationForm from "./conversation-form";
import Sound from "./sound";

const base = "/api/conversations";

function Card({
  card,
  review = false,
  children,
}: {
  card: Conversation;
  review?: boolean;
  children: React.ReactNode;
}) {
  const [step, setStep] = useState(review ? 0 : 2);
  const last = card.phrases.length ? 2 : 1;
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
    <article className="divide-y divide-stone-200 [&>section]:p-5">
      <section>
        <small>내가 하고 싶은 말</small>
        <p className="mt-1 whitespace-pre-line text-lg">{card.korean}</p>
      </section>
      {step >= 1 && !!card.english && (
        <section>
          <div className="flex items-center justify-between">
            <small>영어로 표현하기</small>
            <Sound text={card.english} />
          </div>
          <p
            lang="en"
            className="font-serif text-2xl leading-relaxed text-forest"
          >
            {highlighted}
            {card.english.slice(offset)}
          </p>
        </section>
      )}
      {step === 2 && !!card.phrases.length && (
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
      <footer className="mt-0 items-center p-3">
        {!card.english && <small className="mr-auto">영어 작성 전</small>}
        {review && !!card.english && (
          <button
            className="mr-auto"
            onClick={() => setStep(step === last ? 0 : step + 1)}
          >
            {step === last
              ? "다시 가리기"
              : step === 0
                ? "영어 보기"
                : "뜻 보기"}
          </button>
        )}
        {children}
      </footer>
    </article>
  );
}

export default function Conversations() {
  const [editing, edit] = useState<string | null>(null);
  const [cards, setCards] = useState<SavedConversation[]>([]);
  const [busy, setBusy] = useState("loading");
  const [error, setError] = useState("");
  const [review, setReview] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    request<SavedConversation[]>(base, { signal: controller.signal })
      .then(setCards)
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setBusy("");
      });
    return () => {
      controller.abort();
      window.speechSynthesis?.cancel();
    };
  }, []);
  async function remove(id: string) {
    if (busy || !confirm("이 회화 카드를 삭제할까요?")) return;
    setBusy("delete");
    setError("");
    try {
      await request(base + "/" + id, { method: "DELETE" });
      setCards((prev) => prev.filter((c) => c.id !== id));
    } catch (e) {
      setError(e instanceof Error ? e.message : "다시 시도해 주세요.");
    } finally {
      setBusy("");
    }
  }
  return (
    <main className="mx-auto max-w-3xl space-y-5 px-4 pt-6 pb-24 md:pt-10">
      <h1>나만의 회화</h1>
      {busy !== "loading" && (
        <ConversationForm
          onSave={(card) => {
            setCards((prev) => [card, ...prev]);
            setReview(false);
          }}
        />
      )}
      {error && <p role="alert">{error}</p>}
      <div className="flex items-center justify-between pt-4">
        <h2>
          저장한 회화 <small>{cards.length}</small>
        </h2>
        <button
          aria-pressed={review}
          className="aria-pressed:bg-sage"
          onClick={() => setReview(!review)}
        >
          {review ? "전체 보기" : "가리고 복습"}
        </button>
      </div>
      {busy === "loading" ? (
        <p>불러오는 중…</p>
      ) : (
        !cards.length &&
        !error && <p>저장한 카드를 여기에서 다시 듣고 복습할 수 있어요.</p>
      )}
      {cards.map((card) =>
        editing === card.id ? (
          <ConversationForm
            key={card.id}
            initial={card}
            cancel={() => edit(null)}
            onSave={(saved) => {
              setCards((prev) =>
                prev.map((c) => (c.id === saved.id ? saved : c)),
              );
              edit(null);
            }}
          />
        ) : (
          <Card
            key={card.id + review}
            card={card}
            review={review && !!card.english}
          >
            <button
              disabled={!!busy || !!editing}
              onClick={() => edit(card.id)}
            >
              편집
            </button>
            <button
              className="border-0 bg-transparent text-sm text-stone-600"
              disabled={!!busy}
              onClick={() => remove(card.id)}
            >
              삭제
            </button>
          </Card>
        ),
      )}
    </main>
  );
}
