"use client";
export default function Sound({ text }: { text: string }) {
  return (
    <button
      type="button"
      aria-label={text + " 발음 듣기"}
      className="size-11 shrink-0 rounded-full p-0"
      onClick={() => {
        if (!window.speechSynthesis)
          return alert("이 브라우저는 발음 재생을 지원하지 않아요.");
        speechSynthesis.cancel();
        const voice = new SpeechSynthesisUtterance(text);
        voice.lang = "en-US";
        voice.onerror = (e) => {
          if (e.error !== "canceled" && e.error !== "interrupted")
            alert(
              "발음을 재생할 수 없어요. 기기의 영어 음성 설정을 확인해 주세요.",
            );
        };
        speechSynthesis.speak(voice);
      }}
    >
      🔊
    </button>
  );
}
