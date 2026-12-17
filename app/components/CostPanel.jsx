'use client';

import { useEffect, useState } from 'react';

const VISIBLE_ITEMS = 5;

export default function CostPanel({ report, fsDiv, money, periodLabel }) {
  const [state, setState] = useState({ status: 'loading', breakdowns: [], error: '' });
  const [activeKey, setActiveKey] = useState(null);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setState({ status: 'loading', breakdowns: [], error: '' });
    setActiveKey(null);
    setExpanded(false);
    fetch(`/api/costs?rceptNo=${report.rceptNo}&fsDiv=${fsDiv}`, { signal: controller.signal })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error);
        setState({ status: 'ready', breakdowns: data.breakdowns || [], error: '' });
      })
      .catch((error) => {
        if (controller.signal.aborted) return;
        setState({ status: 'error', breakdowns: [], error: error.message || '비용 내역을 불러오지 못했습니다.' });
      });
    return () => controller.abort();
  }, [report.rceptNo, fsDiv]);

  const active = state.breakdowns.find((item) => item.key === activeKey) || state.breakdowns[0];
  const items = active ? (expanded ? active.items : active.items.slice(0, VISIBLE_ITEMS)) : [];
  const maxShare = active ? Math.max(...active.items.map((item) => item.share)) : 0;

  return (
    <section className="panel cost-panel">
      <div className="cost-head">
        <h2>비용 구성</h2>
        {state.breakdowns.length > 1 && (
          <div className="cost-tabs">
            {state.breakdowns.map((item) => (
              <button
                key={item.key}
                type="button"
                aria-pressed={item === active}
                className={item === active ? 'active' : ''}
                onClick={() => { setActiveKey(item.key); setExpanded(false); }}
              >
                {item.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {state.status === 'loading' && <div className="loading-status"><span className="spinner" />공시 원문에서 비용 주석을 읽고 있습니다.</div>}
      {state.status === 'error' && <div className="error">{state.error}</div>}
      {state.status === 'ready' && !active && (
        <p className="cost-empty">이 보고서에서는 합계가 맞는 비용 내역 표를 찾지 못했습니다. 공시 원문의 주석을 직접 확인해 주세요.</p>
      )}

      {active && (
        <>
          <div className="cost-total">
            <strong>{money(active.total)}</strong>
            {active.previousTotal ? <span>{periodLabel} {money(active.previousTotal)}</span> : null}
          </div>
          <ul className="cost-list">
            {items.map((item, index) => {
              const change = item.previous ? ((item.value - item.previous) / Math.abs(item.previous)) * 100 : null;
              return (
                <li key={`${item.label}-${index}`}>
                  <span className="cost-label">{item.label}</span>
                  <span className="cost-bar"><i style={{ width: `${Math.max(0, (item.share / maxShare) * 100)}%` }} /></span>
                  <span className="cost-amount">{money(item.value)}</span>
                  <span className="cost-share">{item.share.toFixed(1)}%</span>
                  <span className="cost-change">{change === null ? '-' : `${change >= 0 ? '+' : ''}${change.toFixed(1)}%`}</span>
                </li>
              );
            })}
          </ul>
          {active.items.length > VISIBLE_ITEMS && (
            <button type="button" className="cost-more" onClick={() => setExpanded((prev) => !prev)}>
              {expanded ? '접기' : `${active.items.length - VISIBLE_ITEMS}개 더 보기`}
            </button>
          )}
          <p className="cost-note">
            주석 {active.source} · 오른쪽 끝은 {periodLabel} 대비
            {state.breakdowns.length > 1 && ' · 두 분류는 겹치므로 더하지 않습니다.'}
          </p>
        </>
      )}
    </section>
  );
}
