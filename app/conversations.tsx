"use client";
import { useEffect, useState } from "react";
import type { Conversation, SavedConversation } from "../types/conversation";
import { request } from "./request";
import Sound from "./sound";

const base = "/api/conversations";
const primary = "border-forest bg-forest text-white disabled:opacity-50";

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
      {step >= 1 && (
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
      {step === 2 && (
        <section>
          <small>핵심 단어와 숙어</small>
          <ul className="mt-2 divide-y divide-stone-100">
            {card.phrases.map(({ phrase, meaning }) => (
              <li className="flex items-center gap-3 py-2" key={phrase}>
                <div className="flex-1 sm:grid sm:grid-cols-2 sm:items-center sm:gap-3">
                  <span lang="en" className="font-semibold text-forest">
                    {phrase}
                  </span>
                  <span className="block text-stone-700">{meaning}</span>
                </div>
                <Sound text={phrase} />
              </li>
            ))}
          </ul>
        </section>
      )}
      <footer className="mt-0 items-center p-3">
        {review && (
          <button className="mr-auto" onClick={() => setStep((step + 1) % 3)}>
            {["영어 보기", "뜻 보기", "다시 가리기"][step]}
          </button>
        )}
        {children}
      </footer>
    </article>
  );
}

export default function Conversations() {
  const [input, setInput] = useState("");
  const [draft, setDraft] = useState<Conversation | null>(null);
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
  async function run(action: string, id?: string) {
    if (busy || (id && !confirm("이 회화 카드를 삭제할까요?"))) return;
    setError("");
    setBusy(action);
    try {
      if (id) {
        await request(base + "/" + id, { method: "DELETE" });
        setCards((prev) => prev.filter((c) => c.id !== id));
      } else {
        const generate = action === "generate";
        const result = await request<SavedConversation>(
          generate ? "/api/assist" : base,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(
              generate ? { task: "conversation", korean: input } : draft,
            ),
          },
        );
        if (generate) setDraft(result);
        else {
          setCards((prev) => [result, ...prev]);
          setDraft(null);
          setInput("");
          setReview(false);
        }
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "다시 시도해 주세요.");
    } finally {
      setBusy("");
    }
  }
  return (
    <main className="mx-auto max-w-3xl space-y-5 px-4 pt-6 pb-24 md:pt-10">
      <h1>나만의 회화</h1>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void run("generate");
        }}
      >
        <label htmlFor="korean">
          영어로 하고 싶은 말을 한국어로 적어 주세요.
        </label>
        <textarea
          id="korean"
          rows={3}
          maxLength={1000}
          disabled={!!busy}
          value={input}
          placeholder="혹시 시간 되실 때 제가 올린 코드 한번 봐주실 수 있을까요?"
          onChange={(e) => {
            setInput(e.target.value);
            setDraft(null);
          }}
        />
        <div className="mt-2 flex items-center justify-between gap-2">
          <small>{input.length} / 1,000</small>
          <button className={primary} disabled={!!busy || !input.trim()}>
            {busy === "generate"
              ? "영어로 바꾸는 중…"
              : draft
                ? "다시 생성"
                : "쉽고 공손한 영어로 바꾸기"}
          </button>
        </div>
      </form>
      {error && (
        <p role="alert" className="sticky top-2 bg-paper p-3">
          {error}
        </p>
      )}
      {draft && (
        <Card card={draft}>
          <button
            className={primary}
            disabled={!!busy}
            onClick={() => run("save")}
          >
            {busy === "save" ? "저장 중…" : "카드 저장"}
          </button>
        </Card>
      )}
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
      {cards.map((card) => (
        <Card key={card.id + review} card={card} review={review}>
          <button
            className="border-0 bg-transparent text-sm text-stone-600"
            disabled={!!busy}
            onClick={() => run("delete", card.id)}
          >
            삭제
          </button>
        </Card>
      ))}
    </main>
  );
}
