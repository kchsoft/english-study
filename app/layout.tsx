import "./globals.css";
export const metadata = {
  title: "Phrasebook · 나의 표현장",
  description: "내가 모은 영어 표현과 회화 연습",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}
