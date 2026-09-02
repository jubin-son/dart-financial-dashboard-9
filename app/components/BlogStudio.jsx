'use client';

import { useMemo, useState } from 'react';

const money = (value) => {
  if (value === null || value === undefined || !Number.isFinite(value)) return '-';
  const abs = Math.abs(value);
  if (abs >= 1e12) return `${(value / 1e12).toFixed(1)}조원`;
  if (abs >= 1e8) return `${(value / 1e8).toFixed(1)}억원`;
  if (abs >= 1e4) return `${(value / 1e4).toFixed(1)}만원`;
  return `${value.toLocaleString('ko-KR')}원`;
};
const pct = (value, digits = 1) => Number.isFinite(value) ? `${value.toFixed(digits)}%` : '-';
const signedPct = (value) => Number.isFinite(value) ? `${value >= 0 ? '+' : ''}${value.toFixed(1)}%` : '비교 불가';

function downloadCanvas(canvas, fileName) {
  const link = document.createElement('a');
  link.download = fileName;
  link.href = canvas.toDataURL('image/png');
  link.click();
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function dateLabel(value) {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('ko-KR', { year: 'numeric', month: 'short', day: 'numeric' });
}

export default function BlogStudio({
  company,
  years,
  metrics,
  healthScore,
  sectionComments,
  checkpoints,
  executiveSummary,
  insights,
  analysisSource,
  reportLabel,
  fsLabel,
  onBack,
}) {
  const companyName = company?.corpName || '분석 기업';
  const year = metrics?.current?.year || years?.at(-1)?.year || '';
  const [title, setTitle] = useState(`${companyName} 재무제표 분석｜${year}년 핵심 지표와 재무건전성 쉽게 정리`);
  const [intro, setIntro] = useState(`${companyName}의 ${year}년 ${reportLabel || '재무제표'}를 기준으로 매출과 이익, 재무안정성, 현금흐름을 살펴보겠습니다. 숫자를 단순히 나열하기보다 전년과 비교해 무엇이 달라졌는지 쉽게 정리했습니다.`);
  const [marketBackground, setMarketBackground] = useState('아래 ‘시장 배경 자동 불러오기’를 누르면 최근 시장·산업 자료를 찾아 재무 흐름과 연결한 초안을 만듭니다. 자동 생성된 내용은 반드시 출처와 함께 최종 검수해 주세요.');
  const [marketSources, setMarketSources] = useState([]);
  const [marketMode, setMarketMode] = useState('');
  const [marketTopics, setMarketTopics] = useState([]);
  const [marketEvidenceNote, setMarketEvidenceNote] = useState('');
  const [marketLoading, setMarketLoading] = useState(false);
  const [marketError, setMarketError] = useState('');
  const [copied, setCopied] = useState(false);

  const scoreByKey = useMemo(() => Object.fromEntries((healthScore?.sections || []).map((s) => [s.key, s])), [healthScore]);
  const metricsList = useMemo(() => [
    { label: '매출액', value: money(metrics?.current?.revenue), sub: `전년 대비 ${signedPct(metrics?.revenueGrowth)}` },
    { label: '영업이익', value: money(metrics?.current?.operatingIncome), sub: `전년 대비 ${signedPct(metrics?.operatingGrowth)}` },
    { label: '영업이익률', value: pct(metrics?.operatingMargin), sub: '매출 대비 영업이익' },
    { label: '부채비율', value: pct(metrics?.debtRatio), sub: '부채 ÷ 자기자본' },
  ], [metrics]);

  const hashtags = useMemo(() => [companyName, '재무제표', '재무제표분석', '기업분석', 'DART', '재무분석', `${year}실적`].filter(Boolean), [companyName, year]);

  const sourceText = useMemo(() => marketSources.length
    ? marketSources.slice(0, 6).map((source, i) => `${i + 1}. ${source.title}${source.source ? ` - ${source.source}` : ''}`).join('\n')
    : '자동 수집한 외부 시장자료 없음', [marketSources]);

  const bodyText = useMemo(() => {
    const profitability = sectionComments?.profitability?.join(' ') || '';
    const stability = sectionComments?.stability?.join(' ') || '';
    const growth = sectionComments?.growth?.join(' ') || '';
    const cashflow = sectionComments?.cashflow?.join(' ') || '';
    return [
      title,
      '',
      intro,
      '',
      '1. 먼저 핵심 숫자부터 볼게요',
      ...metricsList.map((m) => `• ${m.label}: ${m.value} (${m.sub})`),
      '',
      '2. 수익성은 어떤가요?',
      profitability,
      '',
      '3. 재무구조는 안정적인가요?',
      stability,
      '',
      '4. 회사는 성장하고 있나요?',
      growth,
      '',
      '5. 실제 현금은 잘 들어오고 있나요?',
      cashflow,
      '',
      '6. 시장 배경과 함께 보기',
      marketBackground,
      '',
      '7. 한눈에 보는 재무 건강도',
      `종합 점수는 ${Number.isFinite(healthScore?.total) ? Math.round(healthScore.total) : '-'}점으로, 내부 기준상 '${healthScore?.grade || '산정 불가'}' 구간입니다. 이 점수는 투자등급이나 신용등급이 아니라 수익성·안정성·성장성·현금흐름 지표를 동일한 기준으로 비교하기 위한 보조지표입니다.`,
      ...(['profitability','stability','growth','cashflow'].map((key) => scoreByKey[key]).filter(Boolean).map((s) => `• ${s.label}: ${Number.isFinite(s.score) ? s.score.toFixed(1) : '-'} / 25`)),
      '',
      '8. 다음 실적에서 확인할 것',
      ...(checkpoints || []).map((x, i) => `${i + 1}) ${x}`),
      '',
      '마무리',
      ...(insights || []).slice(0, 3),
      '',
      '참고한 시장 자료',
      sourceText,
      '',
      `※ 재무분석 기준: ${year}년 ${reportLabel || ''} · ${fsLabel || ''} · ${analysisSource === 'PDF' ? '업로드한 감사보고서 PDF' : 'Open DART 공시 데이터'}`,
      '※ 시장 배경은 최신 외부 자료를 보조적으로 활용한 초안이며, 재무 변화의 직접적인 원인은 회사 공시와 실적발표를 함께 확인해야 합니다.',
      '※ 본 글은 공개된 재무정보를 이해하기 쉽게 정리한 콘텐츠이며 투자 권유를 목적으로 하지 않습니다.',
      '',
      hashtags.map((tag) => `#${tag.replace(/\s+/g, '')}`).join(' '),
    ].join('\n');
  }, [title, intro, metricsList, sectionComments, marketBackground, healthScore, scoreByKey, checkpoints, insights, sourceText, year, reportLabel, fsLabel, analysisSource, hashtags]);

  async function loadMarketBackground() {
    setMarketLoading(true);
    setMarketError('');
    try {
      const response = await fetch('/api/market-context', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyName,
          year,
          metrics: {
            revenueGrowth: metrics?.revenueGrowth,
            operatingGrowth: metrics?.operatingGrowth,
            operatingMargin: metrics?.operatingMargin,
            debtRatio: metrics?.debtRatio,
            cashConversion: metrics?.cashConversion,
          },
        }),
      });
      const json = await response.json();
      if (!response.ok) throw new Error(json?.error || '시장 배경 생성에 실패했습니다.');
      setMarketBackground(json.background || '시장 배경을 생성하지 못했습니다.');
      setMarketSources(Array.isArray(json.sources) ? json.sources : []);
      setMarketMode(json.mode || '');
      setMarketTopics(Array.isArray(json.topics) ? json.topics : []);
      setMarketEvidenceNote(json.evidenceNote || '');
    } catch (error) {
      setMarketError(error.message || '시장 배경 생성에 실패했습니다.');
    } finally {
      setMarketLoading(false);
    }
  }

  async function copyBody() {
    await navigator.clipboard.writeText(bodyText);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  }

  function saveThumbnail() {
    const canvas = document.createElement('canvas');
    canvas.width = 1080; canvas.height = 1080;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#172033'; ctx.fillRect(0, 0, 1080, 1080);
    ctx.strokeStyle = 'rgba(255,255,255,.12)'; ctx.lineWidth = 2;
    for (let x = 80; x <= 1000; x += 115) { ctx.beginPath(); ctx.moveTo(x, 760); ctx.lineTo(x, 940); ctx.stroke(); }
    ctx.strokeStyle = 'rgba(255,255,255,.34)'; ctx.lineWidth = 5; ctx.beginPath();
    ctx.moveTo(80, 900); ctx.lineTo(260, 815); ctx.lineTo(430, 850); ctx.lineTo(610, 690); ctx.lineTo(780, 735); ctx.lineTo(1000, 560); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.58)'; ctx.font = '600 34px Arial, sans-serif'; ctx.fillText('FINANCIAL REVIEW', 92, 150);
    ctx.fillStyle = '#fff'; ctx.font = '700 92px Arial, sans-serif'; ctx.fillText(companyName.slice(0, 13), 92, 390);
    ctx.font = '700 70px Arial, sans-serif'; ctx.fillText('재무제표 분석', 92, 500);
    ctx.fillStyle = 'rgba(255,255,255,.66)'; ctx.font = '500 34px Arial, sans-serif'; ctx.fillText(`${year || ''} ${reportLabel || ''}`.trim(), 92, 575);
    ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.font = '500 27px Arial, sans-serif'; ctx.fillText('DART FINANCIAL INSIGHT', 92, 982);
    downloadCanvas(canvas, `${companyName}_${year}_재무제표분석_대표이미지.png`);
  }

  function saveKpiCard() {
    const canvas = document.createElement('canvas');
    canvas.width = 1200; canvas.height = 760;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#f6f7f9'; ctx.fillRect(0,0,1200,760);
    ctx.fillStyle = '#172033'; ctx.font = '700 48px Arial, sans-serif'; ctx.fillText(`${companyName} 핵심 재무지표`, 70, 95);
    ctx.fillStyle = '#64748b'; ctx.font = '500 25px Arial, sans-serif'; ctx.fillText(`${year}년 ${reportLabel || ''}`, 70, 138);
    metricsList.forEach((m, i) => {
      const col = i % 2; const row = Math.floor(i / 2); const x = 70 + col * 540; const y = 190 + row * 245;
      ctx.fillStyle = '#ffffff'; drawRoundedRect(ctx, x, y, 500, 205, 24); ctx.fill();
      ctx.fillStyle = '#64748b'; ctx.font = '600 24px Arial, sans-serif'; ctx.fillText(m.label, x+32, y+48);
      ctx.fillStyle = '#172033'; ctx.font = '700 46px Arial, sans-serif'; ctx.fillText(m.value, x+32, y+112);
      ctx.fillStyle = '#64748b'; ctx.font = '500 22px Arial, sans-serif'; ctx.fillText(m.sub, x+32, y+160);
    });
    ctx.fillStyle = '#94a3b8'; ctx.font = '500 20px Arial, sans-serif'; ctx.fillText('Source: Open DART / DART Financial Insight', 70, 715);
    downloadCanvas(canvas, `${companyName}_${year}_핵심재무지표.png`);
  }

  function saveTrendCard() {
    const rows = (years || []).filter((y) => Number.isFinite(y.revenue) || Number.isFinite(y.operatingIncome)).slice(-4);
    if (!rows.length) return;
    const canvas = document.createElement('canvas');
    canvas.width = 1200; canvas.height = 860;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, 1200, 860);
    ctx.fillStyle = '#172033'; ctx.font = '700 48px Arial, sans-serif'; ctx.fillText(`${companyName} 실적 추이`, 70, 92);
    ctx.fillStyle = '#64748b'; ctx.font = '500 23px Arial, sans-serif'; ctx.fillText('매출액과 영업이익을 각각의 규모 기준으로 비교했습니다.', 70, 132);

    const groups = [
      { label: '매출액', key: 'revenue', top: 215, color: '#2457d6' },
      { label: '영업이익', key: 'operatingIncome', top: 505, color: '#12a594' },
    ];
    groups.forEach((group) => {
      const values = rows.map((r) => Number.isFinite(r[group.key]) ? Math.max(0, r[group.key]) : 0);
      const max = Math.max(...values, 1);
      ctx.fillStyle = '#172033'; ctx.font = '700 27px Arial, sans-serif'; ctx.fillText(group.label, 70, group.top - 28);
      const chartX = 110; const chartW = 1010; const chartH = 185; const baseY = group.top + chartH;
      ctx.strokeStyle = '#e2e8f0'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(chartX, baseY); ctx.lineTo(chartX + chartW, baseY); ctx.stroke();
      const slot = chartW / rows.length;
      rows.forEach((row, i) => {
        const value = values[i];
        const h = Math.max(4, (value / max) * 145);
        const x = chartX + i * slot + slot * .23;
        const w = slot * .54;
        ctx.fillStyle = group.color; drawRoundedRect(ctx, x, baseY - h, w, h, 12); ctx.fill();
        ctx.fillStyle = '#64748b'; ctx.font = '600 19px Arial, sans-serif'; ctx.textAlign = 'center'; ctx.fillText(String(row.year || ''), x + w / 2, baseY + 32);
        ctx.fillStyle = '#334155'; ctx.font = '600 18px Arial, sans-serif'; ctx.fillText(money(row[group.key]), x + w / 2, baseY - h - 12);
        ctx.textAlign = 'left';
      });
    });
    ctx.fillStyle = '#94a3b8'; ctx.font = '500 20px Arial, sans-serif'; ctx.fillText('Source: Open DART / DART Financial Insight', 70, 820);
    downloadCanvas(canvas, `${companyName}_${year}_매출_영업이익_추이.png`);
  }

  function saveHealthCard() {
    const sections = (healthScore?.sections || []).filter((s) => Number.isFinite(s.score));
    const canvas = document.createElement('canvas');
    canvas.width = 1200; canvas.height = 800;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#f7f9fc'; ctx.fillRect(0, 0, 1200, 800);
    ctx.fillStyle = '#172033'; ctx.font = '700 48px Arial, sans-serif'; ctx.fillText(`${companyName} 재무 건강도`, 70, 92);
    ctx.fillStyle = '#64748b'; ctx.font = '500 22px Arial, sans-serif'; ctx.fillText('수익성·안정성·성장성·현금흐름을 내부 기준으로 비교한 보조지표입니다.', 70, 130);

    ctx.fillStyle = '#ffffff'; drawRoundedRect(ctx, 70, 180, 330, 520, 28); ctx.fill();
    ctx.fillStyle = '#2457d6'; ctx.font = '700 112px Arial, sans-serif'; ctx.fillText(Number.isFinite(healthScore?.total) ? String(Math.round(healthScore.total)) : '-', 122, 390);
    ctx.fillStyle = '#94a3b8'; ctx.font = '600 27px Arial, sans-serif'; ctx.fillText('/ 100', 255, 390);
    ctx.fillStyle = '#172033'; ctx.font = '700 34px Arial, sans-serif'; ctx.fillText(healthScore?.grade || '산정 불가', 122, 455);
    ctx.fillStyle = '#64748b'; ctx.font = '500 21px Arial, sans-serif'; ctx.fillText(`지표 커버리지 ${Number.isFinite(healthScore?.coverage) ? healthScore.coverage.toFixed(0) : '-'}%`, 122, 505);

    sections.forEach((section, i) => {
      const y = 205 + i * 120;
      const ratio = Math.max(0, Math.min(1, section.score / 25));
      ctx.fillStyle = '#172033'; ctx.font = '700 25px Arial, sans-serif'; ctx.fillText(section.label, 470, y + 22);
      ctx.fillStyle = '#64748b'; ctx.font = '600 22px Arial, sans-serif'; ctx.fillText(`${section.score.toFixed(1)} / 25`, 965, y + 22);
      ctx.fillStyle = '#e6ebf5'; drawRoundedRect(ctx, 470, y + 52, 600, 24, 12); ctx.fill();
      ctx.fillStyle = section.color || '#2457d6'; drawRoundedRect(ctx, 470, y + 52, 600 * ratio, 24, 12); ctx.fill();
    });
    ctx.fillStyle = '#94a3b8'; ctx.font = '500 19px Arial, sans-serif'; ctx.fillText('※ 투자등급·신용등급이 아니며 재무지표 비교를 위한 자체 보조점수입니다.', 470, 690);
    ctx.fillText('Source: Open DART / DART Financial Insight', 70, 755);
    downloadCanvas(canvas, `${companyName}_${year}_재무건강도.png`);
  }

  return (
    <section className="blog-studio no-print">
      <div className="blog-studio-head">
        <div>
          <div className="eyebrow">NAVER BLOG STUDIO</div>
          <h2>분석 결과를 블로그 콘텐츠로 바꾸기</h2>
          <p>재무분석 수치는 그대로 사용하고, 최신 시장 자료는 출처와 함께 별도로 연결합니다.</p>
        </div>
        <span className="blog-source-badge">{analysisSource === 'PDF' ? 'PDF 분석값' : 'DART 분석값'} 연동</span>
      </div>

      <div className="blog-studio-grid">
        <aside className="blog-assets-panel">
          <div className="blog-thumbnail-preview">
            <small>FINANCIAL REVIEW</small>
            <div><strong>{companyName}</strong><b>재무제표 분석</b><span>{year} {reportLabel}</span></div>
            <svg viewBox="0 0 400 130" aria-hidden="true"><polyline fill="none" stroke="currentColor" strokeWidth="3" points="0,112 70,82 140,96 220,43 290,62 400,8" /></svg>
          </div>
          <button onClick={saveThumbnail}>대표 이미지 PNG 저장</button>

          <div className="blog-kpi-preview">
            <div className="blog-card-title"><strong>핵심 재무지표</strong><span>{year}년</span></div>
            <div className="blog-kpi-grid">{metricsList.map((m) => <article key={m.label}><span>{m.label}</span><strong>{m.value}</strong><small>{m.sub}</small></article>)}</div>
          </div>
          <button className="secondary" onClick={saveKpiCard}>핵심지표 이미지 저장</button>
          <button className="secondary" onClick={saveTrendCard}>매출·영업이익 추이 이미지 저장</button>

          <div className="blog-health-mini">
            <span>재무 건강도</span><strong>{Number.isFinite(healthScore?.total) ? Math.round(healthScore.total) : '-'}<small>/100</small></strong><em>{healthScore?.grade}</em>
          </div>
          <button className="secondary" onClick={saveHealthCard}>재무 건강도 이미지 저장</button>
        </aside>

        <div className="blog-editor-panel">
          <label>포스팅 제목<textarea rows="2" value={title} onChange={(e) => setTitle(e.target.value)} /></label>
          <label>도입부<textarea rows="4" value={intro} onChange={(e) => setIntro(e.target.value)} /></label>

          <div className="market-auto-box">
            <div>
              <strong>시장 배경 심층 분석</strong>
              <p>최근 시장·산업 이슈를 묶어 재무 변화와 연결하고, 가능한 영향 경로와 다음 체크포인트까지 풀어서 설명합니다.</p>
            </div>
            <button onClick={loadMarketBackground} disabled={marketLoading}>{marketLoading ? '자료 분석 중…' : '시장 배경 분석하기'}</button>
          </div>
          {marketError && <div className="blog-market-error">{marketError}</div>}

          <label>시장 배경 <span className="blog-field-note">재무 변화 → 시장 이슈 → 영향 경로 → 다음 확인사항 순으로 자동 분석 · 직접 수정 가능</span><textarea rows="14" value={marketBackground} onChange={(e) => setMarketBackground(e.target.value)} /></label>

          {(marketTopics.length > 0 || marketEvidenceNote) && <div className="market-analysis-meta">
            {marketTopics.length > 0 && <div className="market-topic-row"><strong>이번 분석에서 잡힌 주요 이슈</strong><div>{marketTopics.map((topic) => <span key={topic.key}>{topic.label}</span>)}</div></div>}
            {marketEvidenceNote && <p>{marketEvidenceNote}</p>}
          </div>}

          {marketSources.length > 0 && <div className="market-sources">
            <div className="blog-card-title"><strong>시장 배경 참고자료</strong><span>{marketMode === 'ai-analysis' ? 'AI 웹 검색 심층분석' : '재무+뉴스 맥락 분석'}</span></div>
            <ol>{marketSources.slice(0, 10).map((source, index) => <li key={`${source.url}-${index}`}><a href={source.url} target="_blank" rel="noreferrer">{source.title}</a><small>{[source.source, dateLabel(source.publishedAt)].filter(Boolean).join(' · ')}</small></li>)}</ol>
          </div>}

          <div className="blog-body-preview">
            <div className="blog-card-title"><strong>네이버 블로그 본문 미리보기</strong><span>초보자용 설명 형식</span></div>
            <pre>{bodyText}</pre>
          </div>

          <div className="blog-actions">
            <button className="secondary" onClick={onBack}>← 재무분석으로</button>
            <button className="secondary" onClick={copyBody}>{copied ? '본문 복사 완료' : '본문 전체 복사'}</button>
            <button
  onClick={() => {
    const blogId = process.env.NEXT_PUBLIC_NAVER_BLOG_ID;
    window.open(
      `https://blog.naver.com/PostWriteForm.naver?blogId=${blogId}`,
      '_blank',
      'noopener,noreferrer'
    );
  }}
>
  네이버 글쓰기 열기
</button>
          </div>
        </div>
      </div>
    </section>
  );
}
