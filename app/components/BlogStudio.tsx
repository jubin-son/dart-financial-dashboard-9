"use client";

import { useMemo, useRef, useState } from "react";

type Metric = {
  label: string;
  value: string;
  change?: string;
};

type BlogData = {
  company: string;
  period: string;
  title: string;
  intro: string;
  marketBackground: string;
  analysis: string[];
  checkpoints: string[];
  metrics: Metric[];
  tags: string[];
};

const sample: BlogData = {
  company: "삼성전자",
  period: "2026.09",
  title: "삼성전자 재무제표 분석｜핵심 지표와 실적 흐름 쉽게 정리",
  intro:
    "이번 글에서는 최근 재무제표를 기준으로 매출, 영업이익, 재무건전성의 흐름을 살펴봅니다. 숫자 자체보다 무엇이 달라졌는지에 초점을 맞춰 쉽게 정리했습니다.",
  marketBackground:
    "시장 배경은 최신 공시·실적 발표·산업 자료를 연결한 뒤 자동 작성하도록 구성합니다. 현재 화면은 UI 확인을 위한 예시 문구입니다.",
  analysis: [
    "매출의 증감과 영업이익의 변화를 함께 확인해 외형 성장과 실제 수익성 개선이 동시에 나타났는지 살펴봅니다.",
    "부채비율과 유동성 지표를 통해 단기적인 재무 부담이 커졌는지 확인합니다.",
    "영업현금흐름과 투자활동 현금흐름을 비교해 회계상 이익이 실제 현금 창출로 이어지는지 점검합니다.",
  ],
  checkpoints: [
    "다음 분기 영업이익률이 현재 수준을 유지하는지",
    "재고자산 증가 속도가 매출 증가 속도보다 빠르지 않은지",
    "영업현금흐름이 순이익과 같은 방향으로 움직이는지",
  ],
  metrics: [
    { label: "매출액", value: "300조원", change: "+7.2%" },
    { label: "영업이익", value: "32조원", change: "+18.5%" },
    { label: "부채비율", value: "27.3%" },
    { label: "영업이익률", value: "10.7%" },
  ],
  tags: ["재무제표", "기업분석", "삼성전자", "DART", "재무분석"],
};

function buildPlainText(data: BlogData) {
  return [
    data.title,
    "",
    data.intro,
    "",
    "■ 핵심 재무지표",
    ...data.metrics.map(
      (m) => `- ${m.label}: ${m.value}${m.change ? ` (${m.change})` : ""}`
    ),
    "",
    "■ 재무제표에서 확인할 점",
    ...data.analysis.map((x) => `- ${x}`),
    "",
    "■ 시장 배경",
    data.marketBackground,
    "",
    "■ 다음 실적에서 볼 것",
    ...data.checkpoints.map((x) => `- ${x}`),
    "",
    data.tags.map((t) => `#${t}`).join(" "),
  ].join("\n");
}

export default function BlogStudio() {
  const [data] = useState<BlogData>(sample);
  const [copied, setCopied] = useState(false);
  const thumbRef = useRef<HTMLDivElement>(null);
  const text = useMemo(() => buildPlainText(data), [data]);

  const copyBody = async () => {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1400);
  };

  const downloadThumbnail = () => {
    const canvas = document.createElement("canvas");
    canvas.width = 1080;
    canvas.height = 1080;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.fillStyle = "#182233";
    ctx.fillRect(0, 0, 1080, 1080);

    ctx.strokeStyle = "rgba(255,255,255,.16)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(110, 830);
    ctx.lineTo(270, 750);
    ctx.lineTo(430, 790);
    ctx.lineTo(610, 590);
    ctx.lineTo(780, 650);
    ctx.lineTo(960, 430);
    ctx.stroke();

    ctx.fillStyle = "rgba(255,255,255,.64)";
    ctx.font = "500 34px sans-serif";
    ctx.fillText("FINANCIAL REVIEW", 110, 180);

    ctx.fillStyle = "#ffffff";
    ctx.font = "700 86px sans-serif";
    ctx.fillText(data.company, 110, 390);

    ctx.font = "700 68px sans-serif";
    ctx.fillText("재무제표 분석", 110, 500);

    ctx.fillStyle = "rgba(255,255,255,.72)";
    ctx.font = "500 34px sans-serif";
    ctx.fillText(data.period, 110, 580);

    const a = document.createElement("a");
    a.download = `${data.company}-재무제표분석-thumbnail.png`;
    a.href = canvas.toDataURL("image/png");
    a.click();
  };

  return (
    <main className="min-h-screen bg-slate-50 px-5 py-8 text-slate-900">
      <div className="mx-auto max-w-7xl">
        <div className="mb-7 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="mb-2 text-sm font-semibold tracking-[0.18em] text-slate-500">
              BLOG STUDIO
            </p>
            <h1 className="text-3xl font-bold tracking-tight">
              네이버 블로그 콘텐츠 생성
            </h1>
            <p className="mt-2 text-sm text-slate-500">
              재무분석 결과를 블로그용 글과 이미지로 변환합니다.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              onClick={copyBody}
              className="rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white"
            >
              {copied ? "복사 완료" : "본문 복사"}
            </button>
            <button
              onClick={downloadThumbnail}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold"
            >
              대표 이미지 저장
            </button>
            <button
              onClick={() =>
                window.open("https://blog.naver.com/PostWriteForm.naver", "_blank")
              }
              className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold"
            >
              네이버 글쓰기 열기
            </button>
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-[420px_1fr]">
          <section className="space-y-6">
            <div
              ref={thumbRef}
              className="aspect-square overflow-hidden rounded-3xl bg-slate-900 p-10 text-white shadow-sm"
            >
              <p className="text-sm font-semibold tracking-[0.22em] text-white/60">
                FINANCIAL REVIEW
              </p>
              <div className="mt-24">
                <h2 className="text-5xl font-bold">{data.company}</h2>
                <p className="mt-4 text-3xl font-bold">재무제표 분석</p>
                <p className="mt-5 text-base text-white/60">{data.period}</p>
              </div>
              <svg
                viewBox="0 0 400 150"
                className="mt-20 w-full opacity-35"
                aria-hidden="true"
              >
                <polyline
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="3"
                  points="0,120 70,88 140,103 215,48 290,70 400,8"
                />
              </svg>
            </div>

            <div className="rounded-3xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
              <p className="text-sm font-semibold text-slate-500">핵심 재무지표</p>
              <div className="mt-4 grid grid-cols-2 gap-3">
                {data.metrics.map((metric) => (
                  <div key={metric.label} className="rounded-2xl bg-slate-50 p-4">
                    <p className="text-xs text-slate-500">{metric.label}</p>
                    <p className="mt-1 text-xl font-bold">{metric.value}</p>
                    {metric.change && (
                      <p className="mt-1 text-xs font-semibold text-slate-600">
                        전년 대비 {metric.change}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </section>

          <section className="rounded-3xl bg-white p-6 shadow-sm ring-1 ring-slate-200 md:p-8">
            <div className="mb-6 border-b border-slate-200 pb-6">
              <p className="text-xs font-semibold tracking-[0.16em] text-slate-400">
                TITLE
              </p>
              <h2 className="mt-2 text-2xl font-bold leading-snug">{data.title}</h2>
            </div>

            <article className="space-y-8 text-[15px] leading-8 text-slate-700">
              <p>{data.intro}</p>

              <div>
                <h3 className="mb-3 text-lg font-bold text-slate-900">
                  핵심 재무지표
                </h3>
                <div className="grid gap-3 sm:grid-cols-2">
                  {data.metrics.map((metric) => (
                    <div
                      key={metric.label}
                      className="rounded-2xl border border-slate-200 p-4"
                    >
                      <span className="text-sm text-slate-500">{metric.label}</span>
                      <p className="mt-1 text-lg font-bold text-slate-900">
                        {metric.value}
                        {metric.change && (
                          <span className="ml-2 text-sm font-semibold text-slate-500">
                            {metric.change}
                          </span>
                        )}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <h3 className="mb-3 text-lg font-bold text-slate-900">
                  재무제표에서 확인할 점
                </h3>
                <ul className="space-y-3">
                  {data.analysis.map((item) => (
                    <li key={item} className="rounded-2xl bg-slate-50 p-4">
                      {item}
                    </li>
                  ))}
                </ul>
              </div>

              <div>
                <h3 className="mb-3 text-lg font-bold text-slate-900">시장 배경</h3>
                <p className="rounded-2xl bg-slate-50 p-4">{data.marketBackground}</p>
              </div>

              <div>
                <h3 className="mb-3 text-lg font-bold text-slate-900">
                  다음 실적에서 볼 것
                </h3>
                <ol className="space-y-2">
                  {data.checkpoints.map((item, index) => (
                    <li key={item}>
                      <span className="mr-2 font-bold text-slate-400">
                        {String(index + 1).padStart(2, "0")}
                      </span>
                      {item}
                    </li>
                  ))}
                </ol>
              </div>

              <p className="pt-4 text-sm text-slate-500">
                {data.tags.map((tag) => `#${tag}`).join(" ")}
              </p>
            </article>
          </section>
        </div>
      </div>
    </main>
  );
}
