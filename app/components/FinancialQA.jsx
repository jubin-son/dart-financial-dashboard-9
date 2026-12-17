'use client';

import { useRef, useState } from 'react';
import { selectExcerpts } from '../../lib/noteSearch';

const SUGGESTIONS = [
  '비용을 어디에 가장 많이 썼어?',
  '작년보다 크게 늘어난 비용은 뭐야?',
  '이익이 변한 이유를 쉽게 설명해줘',
];

// PDF 원문은 "--- PAGE n ---" 표시를 기준으로 쪽마다 나눕니다.
function pdfSections(sourceText) {
  return String(sourceText || '')
    .split(/--- PAGE (\d+) ---\n/)
    .slice(1)
    .reduce((pages, part, index, parts) => {
      if (index % 2 === 0) pages.push({ title: `PDF ${part}쪽`, text: parts[index + 1] || '' });
      return pages;
    }, []);
}

export default function FinancialQA({ companyName, year, reportCode, reportLabel, fsDiv, corpCode, rceptNo, source, years, sourceText }) {
  const [question, setQuestion] = useState('');
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const busyRef = useRef(false);

  async function ask(text) {
    const trimmed = text.trim();
    if (!trimmed || busyRef.current) return;
    busyRef.current = true;
    const history = messages.map(({ role, content }) => ({ role, content }));
    setMessages((prev) => [...prev, { role: 'user', content: trimmed }]);
    setQuestion('');
    setError('');
    setLoading(true);
    try {
      const previousQuestion = history.filter((item) => item.role === 'user').at(-1)?.content || '';
      const response = await fetch('/api/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: trimmed,
          history,
          companyName,
          year,
          reportCode,
          reportLabel,
          fsDiv,
          corpCode,
          rceptNo,
          source,
          ...(source === 'PDF' && {
            years,
            excerpts: selectExcerpts(`${trimmed} ${previousQuestion}`, pdfSections(sourceText)),
          }),
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || '답변을 생성하지 못했습니다.');
      setMessages((prev) => [...prev, { role: 'assistant', content: data.answer, sources: data.sources || [], news: data.news || [], notice: data.notice }]);
    } catch (err) {
      // 실패한 질문은 대화에서 빼고 입력창에 되돌려 바로 다시 보낼 수 있게 합니다.
      setMessages((prev) => prev.slice(0, -1));
      setQuestion(trimmed);
      setError(err.message);
    } finally {
      busyRef.current = false;
      setLoading(false);
    }
  }

  return (
    <section className="panel qa-panel no-print">
      <h2>무엇이 궁금하세요?</h2>

      {messages.length === 0 && (
        <div className="qa-suggestions">
          {SUGGESTIONS.map((text) => (
            <button key={text} type="button" disabled={loading} onClick={() => ask(text)}>{text}</button>
          ))}
        </div>
      )}

      <div className="qa-messages" aria-live="polite">
        {messages.map((message, index) => (
          <div key={index} className={`qa-message ${message.role}`}>
            <p>{message.content}</p>
            {message.notice && <small>{message.notice}</small>}
            {message.news?.length > 0 && (
              <div className="qa-news">
                <strong>인용한 뉴스</strong>
                <ol>
                  {message.news.map((item) => (
                    <li key={item.url}>
                      <a href={item.url} target="_blank" rel="noreferrer">{item.title}</a>
                      <span>{[item.source, item.date.replaceAll('-', '.')].filter(Boolean).join(' · ')}</span>
                    </li>
                  ))}
                </ol>
              </div>
            )}
            {message.sources?.length > 0 && (
              <details>
                <summary>참고한 {source === 'PDF' ? '보고서' : '공시'} 원문 {message.sources.length}곳</summary>
                <ul>{message.sources.map((title) => <li key={title}>{title}</li>)}</ul>
                {rceptNo && source !== 'PDF' && (
                  <a href={`https://dart.fss.or.kr/dsaf001/main.do?rcpNo=${rceptNo}`} target="_blank" rel="noreferrer">DART에서 원문 보기</a>
                )}
              </details>
            )}
          </div>
        ))}
        {loading && <div className="loading-status"><span className="spinner" />관련 주석과 뉴스를 찾아 답변을 작성하고 있습니다.</div>}
      </div>

      {error && <div className="error" role="alert">{error}</div>}

      <form className="qa-form" onSubmit={(event) => { event.preventDefault(); ask(question); }}>
        <input
          value={question}
          maxLength={500}
          onChange={(event) => setQuestion(event.target.value)}
          placeholder="예: 판매비와관리비가 왜 늘었어?"
          aria-label="재무제표 질문"
        />
        <button disabled={loading || !question.trim()}>{loading ? '답변 중' : '질문'}</button>
      </form>
      <p className="qa-note">AI 답변은 틀릴 수 있어요. 뉴스는 기사 제목만 참고합니다.</p>
    </section>
  );
}
