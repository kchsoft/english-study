"use client";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import Conversations from "./conversations";
import Sound from "./sound";
import Editor from "./editor";
import { request } from "./request";
import type {
  Draft,
  Example,
  Expression,
  ExpressionDate,
  ExpressionGroup,
  HistoryPage,
} from "../types/expression";
const base = "/api/expressions";
const blank: Draft = { kind: "숙어", term: "", meaning: "", examples: [] };
const sessionSize = 10;
const tabKey = "phrasebook:lastTab";
type Tab = "expressions" | "practice" | "personal";
function dateLabel(date: string) {
  const [year, month, day] = date.split("-");
  return `${year}년 ${Number(month)}월 ${Number(day)}일`;
}
function monthLabel(month: string) {
  const [year, value] = month.split("-");
  return `${year}년 ${Number(value)}월`;
}
function moveMonth(month: string, distance: number) {
  const [year, value] = month.split("-").map(Number);
  return new Date(Date.UTC(year, value - 1 + distance, 1))
    .toISOString()
    .slice(0, 7);
}
function deal(pool: Example[]) {
  const deck = [...pool];
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck.slice(0, sessionSize);
}
export default function Phrasebook({ signedIn }: { signedIn: boolean }) {
  const listScroll = useRef<number | null>(null);
  const historyEnd = useRef<HTMLDivElement>(null);
  const historyPending = useRef(false);
  const [personal, setPersonal] = useState(false);
  const [login, setLogin] = useState(signedIn),
    [error, setError] = useState(""),
    [items, setItems] = useState<Expression[]>([]),
    [dates, setDates] = useState<ExpressionDate[]>([]),
    [historyGroups, setHistoryGroups] = useState<ExpressionGroup[]>([]),
    [nextCursor, setNextCursor] = useState<string | null>(null),
    [historyLoading, setHistoryLoading] = useState(false),
    [historyMoreLoading, setHistoryMoreLoading] = useState(false),
    [historyError, setHistoryError] = useState(""),
    [collapsed, setCollapsed] = useState<Set<string>>(new Set()),
    [calendarMonth, setCalendarMonth] = useState(""),
    [selectedDate, setSelectedDate] = useState(""),
    [id, select] = useState<string | null>(null);
  const [query, setQuery] = useState(""),
    [kind, setKind] = useState(""),
    [view, setView] = useState<"list" | "grouped">("list"),
    [revision, refresh] = useState(0),
    [loading, setLoading] = useState(true);
  const [editor, edit] = useState<{ initial: Draft; append?: boolean } | null>(
      null,
    ),
    [practice, setPractice] = useState(false),
    [pool, setPool] = useState<Example[]>([]),
    [queue, setQueue] = useState<Example[]>([]),
    [round, setRound] = useState(0),
    [shown, reveal] = useState(false);
  const [detailOpen, setDetailOpen] = useState(false);
  useLayoutEffect(() => {
    try {
      const saved = window.localStorage.getItem(tabKey);
      if (saved === "personal") setPersonal(true);
      if (saved === "practice") setPractice(true);
    } catch {
      // Keep the default tab when browser storage is unavailable.
    }
  }, []);
  useLayoutEffect(() => {
    if (!detailOpen && listScroll.current !== null) {
      window.scrollTo(0, listScroll.current);
      listScroll.current = null;
    }
  }, [detailOpen]);
  useEffect(() => {
    if (!login) return;
    let active = true;
    request<ExpressionDate[]>("/api/dates")
      .then((rows) => {
        if (active) setDates(rows);
      })
      .catch((e) => {
        if (active)
          setError(e instanceof Error ? e.message : "날짜를 불러올 수 없어요.");
      });
    return () => {
      active = false;
    };
  }, [login, revision]);
  useEffect(() => {
    if (!login || (view === "grouped" && !practice)) return;
    const controller = new AbortController();
    setError("");
    setLoading(true);
    const timer = setTimeout(async () => {
      try {
        const rows = await request<Expression[]>(
          base +
            "?" +
            new URLSearchParams({
              q: practice ? "" : query,
              kind: practice ? "" : kind,
              date: "",
              order: "",
            }),
          { signal: controller.signal },
        );
        if (controller.signal.aborted) return;
        setItems(rows);
        if (practice) {
          const examples = rows.flatMap((d) =>
            d.examples.map((e) => ({
              ...e,
              situation: e.situation || d.meaning,
            })),
          );
          setPool(examples);
          restart(examples);
        }
      } catch (e) {
        if (!controller.signal.aborted)
          setError(e instanceof Error ? e.message : "요청에 실패했어요.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 120);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [login, query, kind, view, revision, practice]);
  useEffect(() => {
    if (!login || practice || view !== "grouped") return;
    const controller = new AbortController();
    setHistoryGroups([]);
    setNextCursor(null);
    setCollapsed(new Set());
    setHistoryError("");
    setHistoryLoading(true);
    setHistoryMoreLoading(false);
    const timer = setTimeout(async () => {
      try {
        const page = await request<HistoryPage>(
          "/api/history?" +
            new URLSearchParams({ q: query, kind, date: selectedDate }),
          { signal: controller.signal },
        );
        if (controller.signal.aborted) return;
        setHistoryGroups(page.groups);
        setCollapsed(new Set(page.groups.slice(1).map((group) => group.date)));
        setNextCursor(page.nextCursor);
      } catch (e) {
        if (!controller.signal.aborted)
          setHistoryError(
            e instanceof Error ? e.message : "날짜별 기록을 불러올 수 없어요.",
          );
      } finally {
        if (!controller.signal.aborted) setHistoryLoading(false);
      }
    }, 120);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [login, practice, view, query, kind, selectedDate, revision]);
  useEffect(() => {
    if (
      !login ||
      practice ||
      view !== "grouped" ||
      selectedDate ||
      !nextCursor ||
      historyLoading ||
      historyError ||
      !historyEnd.current
    )
      return;
    const controller = new AbortController();
    const observer = new IntersectionObserver(
      async ([entry]) => {
        if (!entry.isIntersecting || historyPending.current) return;
        historyPending.current = true;
        setHistoryMoreLoading(true);
        try {
          const page = await request<HistoryPage>(
            "/api/history?" +
              new URLSearchParams({ q: query, kind, before: nextCursor }),
            { signal: controller.signal },
          );
          if (controller.signal.aborted) return;
          setHistoryGroups((previous) => {
            const existing = new Set(previous.map((group) => group.date));
            return [
              ...previous,
              ...page.groups.filter((group) => !existing.has(group.date)),
            ];
          });
          setCollapsed(
            (previous) =>
              new Set([...previous, ...page.groups.map((group) => group.date)]),
          );
          setNextCursor(page.nextCursor);
        } catch (e) {
          if (!controller.signal.aborted)
            setHistoryError(
              e instanceof Error ? e.message : "다음 기록을 불러올 수 없어요.",
            );
        } finally {
          if (!controller.signal.aborted) {
            historyPending.current = false;
            setHistoryMoreLoading(false);
          }
        }
      },
      { rootMargin: "300px" },
    );
    observer.observe(historyEnd.current);
    return () => {
      observer.disconnect();
      controller.abort();
      historyPending.current = false;
    };
  }, [
    login,
    practice,
    view,
    query,
    kind,
    selectedDate,
    revision,
    nextCursor,
    historyLoading,
    historyError,
  ]);
  const current =
    view === "grouped" && !practice
      ? (historyGroups
          .flatMap((group) => group.items)
          .find((item) => item.id === id) ?? historyGroups[0]?.items[0])
      : items.find((item) => item.id === id) || items[0];
  const displayedMonth =
    calendarMonth ||
    dates[0]?.date.slice(0, 7) ||
    new Intl.DateTimeFormat("sv-SE", {
      timeZone: "Asia/Seoul",
      year: "numeric",
      month: "2-digit",
    }).format(new Date());
  const [calendarYear, calendarMonthNumber] = displayedMonth
    .split("-")
    .map(Number);
  const firstWeekday =
    (new Date(Date.UTC(calendarYear, calendarMonthNumber - 1, 1)).getUTCDay() +
      6) %
    7;
  const daysInMonth = new Date(
    Date.UTC(calendarYear, calendarMonthNumber, 0),
  ).getUTCDate();
  const dateCounts = new Map(dates.map((entry) => [entry.date, entry.count]));
  function row(item: Expression, grouped = false) {
    return (
      <button
        key={item.id}
        className={
          "flex w-full items-center justify-between gap-3 border-0 border-t border-stone-200 px-2 py-3 text-left md:block [&_b]:block [&_b]:font-serif [&_b]:text-xl " +
          (item.id === current?.id
            ? "rounded-none bg-transparent md:rounded-lg md:bg-sage"
            : "rounded-none bg-transparent")
        }
        onClick={() => {
          select(item.id);
          setDetailOpen(true);
          if (window.matchMedia("(max-width: 47.99rem)").matches) {
            listScroll.current = window.scrollY;
            window.scrollTo(0, 0);
          }
        }}
      >
        <span className="min-w-0">
          <b lang="en">{item.term}</b>
          <small>{item.meaning}</small>
          {grouped && <small>{item.kind}</small>}
        </span>
        <span aria-hidden="true" className="text-xl text-stone-500 md:hidden">
          ›
        </span>
      </button>
    );
  }
  async function commit(draft: Draft, remove: boolean) {
    const path = draft.id ? base + "/" + draft.id : base;
    const result = await request<{ id: string }>(path, {
      method: remove ? "DELETE" : draft.id ? "PUT" : "POST",
      headers: { "Content-Type": "application/json" },
      body: remove ? undefined : JSON.stringify(draft),
    });
    edit(null);
    select(remove ? null : result.id);
    setDetailOpen(!remove);
    setLoading(true);
    if (!draft.id) {
      setKind("");
      setQuery("");
      setSelectedDate("");
    }
    refresh((v) => v + 1);
  }
  function restart(examples = pool) {
    setQueue(deal(examples));
    setRound(0);
    reveal(false);
  }
  function switchTab(tab: Tab) {
    try {
      window.localStorage.setItem(tabKey, tab);
    } catch {
      // Navigation still works when storage is blocked or full.
    }
    if (tab === "personal") {
      setPersonal(true);
      return;
    }
    const next = tab === "practice";
    setPersonal(false);
    setDetailOpen(false);
    if (next !== practice) {
      setLoading(true);
      setPractice(next);
    }
  }
  const card = queue[round];
  return (
    <>
      <header className="flex items-center gap-2 bg-forest px-4 py-3 text-white md:gap-5 md:px-[5vw] [&_button]:border-0 [&_button]:bg-transparent [&_button[aria-pressed=true]]:bg-white/15">
        <strong className="mr-auto font-serif text-3xl italic">
          Phrasebook
        </strong>
        {login && (
          <nav
            aria-label="주 메뉴"
            className="fixed inset-x-0 bottom-0 z-10 grid grid-cols-3 max-md:text-sm max-md:[&_button]:px-1 border-t border-stone-200 bg-paper px-3 pt-1 pb-[max(.25rem,env(safe-area-inset-bottom))] text-forest md:static md:flex md:border-0 md:bg-transparent md:p-0 md:text-white max-md:[&_button]:rounded-none max-md:[&_button]:py-2 max-md:[&_button[aria-pressed=true]]:border-t-2 max-md:[&_button[aria-pressed=true]]:border-forest max-md:[&_button[aria-pressed=true]]:font-bold"
          >
            <button
              aria-pressed={!personal && !practice}
              onClick={() => switchTab("expressions")}
            >
              표현장
            </button>
            <button
              aria-pressed={!personal && practice}
              onClick={() => switchTab("practice")}
            >
              회화 연습
            </button>
            <button
              aria-pressed={personal}
              onClick={() => switchTab("personal")}
            >
              나만의 회화
            </button>
          </nav>
        )}
      </header>
      {!login ? (
        <main className="mx-auto max-w-[1180px] px-4 py-6 md:px-7 md:py-10">
          <form
            className="h-fit rounded-2xl border border-stone-200 bg-paper p-4 md:p-5 mx-auto my-[8vh] max-w-sm"
            onSubmit={async (e) => {
              e.preventDefault();
              const key = new FormData(e.currentTarget).get("key");
              try {
                await request("/api/session", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ key }),
                });
                setError("");
                setLogin(true);
              } catch (e) {
                setError(e instanceof Error ? e.message : "요청에 실패했어요.");
              }
            }}
          >
            <h1>나의 표현장</h1>
            <label>
              개인 접속 키
              <input
                name="key"
                type="password"
                autoComplete="current-password"
                required
              />
            </label>
            <button className="border-forest bg-forest text-white">
              표현장 열기
            </button>
            {error && <p role="alert">{error}</p>}
          </form>
        </main>
      ) : personal ? (
        <Conversations />
      ) : (
        <main className="mx-auto max-w-[1180px] px-4 pt-5 pb-24 md:px-7 md:py-10">
          <div className="flex items-center justify-between gap-3">
            {detailOpen && !practice && (
              <button
                className="flex items-center gap-2 border-0 bg-transparent pl-0 text-forest md:hidden"
                onClick={() => setDetailOpen(false)}
              >
                ‹ 표현 목록
              </button>
            )}
            <h1
              className={
                detailOpen && !practice ? "hidden md:block" : undefined
              }
            >
              {practice ? "상황으로 말해 보기" : "나의 표현장"}
            </h1>
            {!practice && (
              <button
                className="border-forest bg-forest text-white"
                onClick={() => edit({ initial: blank })}
              >
                ＋ 표현 추가
              </button>
            )}
          </div>
          {error && (
            <p role="alert">
              {error}{" "}
              <button onClick={() => refresh((v) => v + 1)}>다시 시도</button>
            </p>
          )}
          {!practice ? (
            <section className="mt-6 grid gap-4 md:grid-cols-[minmax(270px,.85fr)_minmax(0,1.5fr)] md:gap-7">
              <aside
                className={`h-fit rounded-2xl border border-stone-200 bg-paper p-4 md:block md:p-5 ${detailOpen ? "hidden" : ""}`}
              >
                <div
                  className="mb-4 grid grid-cols-2 gap-2"
                  aria-label="표현 보기 방식"
                  role="group"
                >
                  <button
                    aria-pressed={view === "list"}
                    className={
                      view === "list"
                        ? "border-forest bg-forest text-white"
                        : ""
                    }
                    onClick={() => setView("list")}
                  >
                    목록
                  </button>
                  <button
                    aria-pressed={view === "grouped"}
                    className={
                      view === "grouped"
                        ? "border-forest bg-forest text-white"
                        : ""
                    }
                    onClick={() => {
                      setView("grouped");
                    }}
                  >
                    날짜별
                  </button>
                </div>
                <input
                  type="search"
                  aria-label="표현 검색"
                  placeholder="영어, 뜻, 예문으로 검색"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
                <div className="my-4 grid grid-cols-4 gap-1 md:flex [&_button]:border-0 [&_button]:text-sm">
                  {["", "단어", "숙어", "문장"].map((v) => (
                    <button
                      key={v}
                      aria-pressed={v === kind}
                      className={
                        v === kind ? "bg-forest text-white" : "bg-stone-100"
                      }
                      onClick={() => setKind(v)}
                    >
                      {v || "전체"}
                    </button>
                  ))}
                </div>
                {view === "grouped" && (
                  <div
                    className="mb-5 rounded-xl border border-stone-200 p-3"
                    aria-label="날짜 선택"
                  >
                    <div className="mb-3 flex items-center justify-between gap-2">
                      <button
                        aria-label="이전 달"
                        onClick={() =>
                          setCalendarMonth(moveMonth(displayedMonth, -1))
                        }
                      >
                        ‹
                      </button>
                      <strong>{monthLabel(displayedMonth)}</strong>
                      <button
                        aria-label="다음 달"
                        onClick={() =>
                          setCalendarMonth(moveMonth(displayedMonth, 1))
                        }
                      >
                        ›
                      </button>
                    </div>
                    <div
                      className="grid grid-cols-7 gap-1 text-center text-xs text-stone-500"
                      aria-hidden="true"
                    >
                      {["월", "화", "수", "목", "금", "토", "일"].map((day) => (
                        <span key={day}>{day}</span>
                      ))}
                    </div>
                    <div className="mt-1 grid grid-cols-7 gap-1">
                      {Array.from({ length: firstWeekday }, (_, index) => (
                        <span key={`empty-${index}`} />
                      ))}
                      {Array.from({ length: daysInMonth }, (_, index) => {
                        const dateValue = `${displayedMonth}-${String(index + 1).padStart(2, "0")}`;
                        const count = dateCounts.get(dateValue) ?? 0;
                        return (
                          <button
                            key={dateValue}
                            aria-label={`${dateLabel(dateValue)} ${count}개`}
                            aria-pressed={selectedDate === dateValue}
                            className={`min-w-0 p-1 text-sm ${selectedDate === dateValue ? "border-forest bg-forest text-white" : count ? "bg-sage" : "border-transparent bg-transparent text-stone-400"}`}
                            onClick={() => {
                              setSelectedDate(dateValue);
                              select(null);
                            }}
                          >
                            {index + 1}
                          </button>
                        );
                      })}
                    </div>
                    {selectedDate && (
                      <button
                        className="mt-3 w-full text-sm text-forest"
                        onClick={() => {
                          setSelectedDate("");
                          select(null);
                        }}
                      >
                        전체 기록 보기
                      </button>
                    )}
                  </div>
                )}
                {view === "list" && !items.length && (
                  <p
                    className="py-4 text-sm text-stone-600 md:hidden"
                    role="status"
                  >
                    {loading
                      ? "불러오는 중…"
                      : error
                        ? "표현을 불러올 수 없어요."
                        : query || kind
                          ? "검색 결과가 없어요."
                          : "기억하고 싶은 첫 표현을 추가해 보세요."}
                  </p>
                )}
                {view === "list" &&
                  !loading &&
                  !error &&
                  !items.length &&
                  (query || kind) && (
                    <button
                      className="mb-3 text-sm text-forest"
                      onClick={() => {
                        setQuery("");
                        setKind("");
                      }}
                    >
                      조건 지우기
                    </button>
                  )}
                {view === "grouped" && historyGroups.length > 0 && (
                  <p className="mb-3 text-xs text-stone-600">
                    이전에 저장한 표현의 날짜는 마지막 수정 날짜일 수 있어요.
                  </p>
                )}
                {view === "list" ? (
                  <div>{items.map((item) => row(item))}</div>
                ) : (
                  <div>
                    {historyLoading && (
                      <p role="status">날짜별 기록을 불러오는 중…</p>
                    )}
                    {historyError && (
                      <p role="alert">
                        {historyError}{" "}
                        <button onClick={() => refresh((value) => value + 1)}>
                          다시 시도
                        </button>
                      </p>
                    )}
                    {!historyLoading &&
                      !historyError &&
                      !historyGroups.length && (
                        <p role="status">
                          {selectedDate
                            ? "이 날짜에 저장한 표현이 없어요."
                            : query || kind
                              ? "검색 결과가 없어요."
                              : "저장한 표현이 없어요."}
                        </p>
                      )}
                    {historyGroups.map((group) => (
                      <section key={group.date} className="mb-4 last:mb-0">
                        <h2 className="m-0 text-base">
                          <button
                            className="w-full bg-sage px-3 py-2 text-left text-base font-semibold text-forest"
                            aria-expanded={!collapsed.has(group.date)}
                            onClick={() => {
                              setCollapsed((previous) => {
                                const next = new Set(previous);
                                if (next.has(group.date))
                                  next.delete(group.date);
                                else next.add(group.date);
                                return next;
                              });
                            }}
                          >
                            {dateLabel(group.date)} · {group.count}개{" "}
                            <span aria-hidden="true">
                              {collapsed.has(group.date) ? "⌄" : "⌃"}
                            </span>
                          </button>
                        </h2>
                        {!collapsed.has(group.date) && (
                          <div id={`date-group-${group.date}`}>
                            {group.items.map((item) => row(item, true))}
                          </div>
                        )}
                      </section>
                    ))}
                    {!selectedDate && nextCursor && (
                      <div
                        ref={historyEnd}
                        className="h-2"
                        aria-hidden="true"
                      />
                    )}
                    {historyMoreLoading && (
                      <p role="status" className="py-3 text-center text-sm">
                        이전 기록을 불러오는 중…
                      </p>
                    )}
                  </div>
                )}
              </aside>
              <article
                id="detail"
                className={detailOpen ? "" : "hidden md:block"}
              >
                {current ? (
                  <>
                    <div className="bg-sage p-5 md:p-8 [&_h2]:my-3 [&_h2]:font-serif [&_h2]:text-4xl md:[&_h2]:text-5xl">
                      <div className="flex items-center justify-between gap-3">
                        <b className="text-sm text-forest">{current.kind}</b>
                        <button onClick={() => edit({ initial: current })}>
                          편집
                        </button>
                      </div>
                      <div className="flex items-center justify-between gap-3">
                        <h2>{current.term}</h2>
                        <Sound text={current.term} />
                      </div>
                      <p>{current.meaning}</p>
                    </div>
                    <div className="p-5 md:p-7">
                      <div className="flex items-center justify-between gap-3">
                        <h3>내 예문 · {current.examples.length}</h3>
                        <button
                          onClick={() =>
                            edit({ initial: current, append: true })
                          }
                        >
                          ＋ 예문 추가
                        </button>
                      </div>
                      {current.examples.map((e, i) => (
                        <div
                          key={i}
                          className="flex items-center justify-between gap-3 border-t border-stone-200 py-4 [&_small]:mt-1 [&_small]:block"
                        >
                          <div>
                            <p className="font-serif text-[22px] leading-snug">
                              {e.english}
                            </p>
                            {e.translation && <p>{e.translation}</p>}
                            {e.situation && <small>{e.situation}</small>}
                          </div>
                          <Sound text={e.english} />
                        </div>
                      ))}
                    </div>
                  </>
                ) : (
                  <p className="p-5">
                    {loading
                      ? "불러오는 중…"
                      : error
                        ? "표현을 불러올 수 없어요."
                        : query || kind || selectedDate
                          ? "검색 결과가 없어요."
                          : "기억하고 싶은 첫 표현을 추가해 보세요."}
                  </p>
                )}
              </article>
            </section>
          ) : (
            <article className="mx-auto my-7 max-w-2xl max-md:[&_footer_button]:flex-1 px-6 py-10 text-center [&_h2]:my-6">
              {loading ? (
                "예문을 불러오는 중…"
              ) : error ? (
                "연습을 불러올 수 없어요."
              ) : card ? (
                <>
                  <small>
                    회화 연습 · {round + 1} / {queue.length}
                  </small>
                  <h2>{card.situation}</h2>
                  {shown ? (
                    <>
                      <p className="my-4 font-serif text-3xl">{card.english}</p>
                      {card.translation && (
                        <p className="mb-4">{card.translation}</p>
                      )}
                      <Sound text={card.english} />
                      <footer>
                        <button
                          onClick={() => {
                            setQueue([...queue, card]);
                            setRound(round + 1);
                            reveal(false);
                          }}
                        >
                          다시 연습
                        </button>
                        <button
                          className="border-forest bg-forest text-white"
                          onClick={() => {
                            setRound(round + 1);
                            reveal(false);
                          }}
                        >
                          기억했어요
                        </button>
                      </footer>
                    </>
                  ) : (
                    <button
                      className="border-forest bg-forest text-white"
                      onClick={() => reveal(true)}
                    >
                      영어 예문 확인
                    </button>
                  )}
                </>
              ) : (
                <>
                  <h2>
                    {queue.length
                      ? "이번 연습을 마쳤어요."
                      : "연습할 예문을 추가해 주세요."}
                  </h2>
                  <footer className="justify-center">
                    <button onClick={() => switchTab("expressions")}>
                      표현장으로
                    </button>
                    {queue.length > 0 && (
                      <button
                        className="border-forest bg-forest text-white"
                        onClick={() => restart()}
                      >
                        한 번 더 연습
                      </button>
                    )}
                  </footer>
                </>
              )}
            </article>
          )}
          {editor && (
            <Editor {...editor} close={() => edit(null)} commit={commit} />
          )}
        </main>
      )}
    </>
  );
}
