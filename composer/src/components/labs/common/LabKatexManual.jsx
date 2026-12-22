import React, { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import 'katex/dist/katex.min.css';
import { LAB_KATEX_MANUALS } from '../../../quantum-engine/labs/curriculum-tracks';

export default function LabKatexManual({ labId = 'qml' }) {
  const manual = LAB_KATEX_MANUALS[labId] || LAB_KATEX_MANUALS.qml;
  const [openVivaIdx, setOpenVivaIdx] = useState(0);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
      <div style={{
        background: '#070709',
        border: '1px solid var(--lab-border)',
        borderRadius: '6px',
        padding: '10px'
      }}>
        <div style={{ fontSize: '0.64rem', color: 'var(--lab-cyan)', fontFamily: 'var(--lab-font-mono)', marginBottom: '2px' }}>
          {manual.trackTag}
        </div>
        <div style={{ fontSize: '0.78rem', fontWeight: '700', color: '#f4f4f5', marginBottom: '6px' }}>
          {manual.title}
        </div>
        <div className="lab-katex-body" style={{ fontSize: '0.7rem', color: '#cbd5e1', lineHeight: 1.5, overflowX: 'auto' }}>
          <ReactMarkdown remarkPlugins={[remarkMath]} rehypePlugins={[rehypeKatex]}>
            {manual.markdown}
          </ReactMarkdown>
        </div>
      </div>

      {/* Reality Check Banner */}
      <div style={{
        background: 'rgba(245, 158, 11, 0.07)',
        border: '1px solid rgba(245, 158, 11, 0.28)',
        borderRadius: '5px',
        padding: '8px 10px',
        fontSize: '0.67rem',
        color: '#fcd34d',
        lineHeight: 1.42
      }}>
        {manual.realityCheck}
      </div>

      {/* Interactive Viva Voce Checkpoints */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
        <div style={{ fontSize: '0.68rem', fontWeight: '700', color: 'var(--lab-emerald)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
          Faculty Viva Voce Checkpoints
        </div>
        {manual.vivaQuestions.map((vq, idx) => {
          const isOpen = openVivaIdx === idx;
          return (
            <div
              key={idx}
              style={{
                background: '#0a0c10',
                border: '1px solid rgba(255,255,255,0.08)',
                borderRadius: '4px',
                padding: '6px 8px'
              }}
            >
              <button
                type="button"
                onClick={() => setOpenVivaIdx(isOpen ? -1 : idx)}
                style={{
                  width: '100%',
                  background: 'none',
                  border: 'none',
                  color: '#f4f4f5',
                  textAlign: 'left',
                  fontSize: '0.68rem',
                  fontWeight: '600',
                  cursor: 'pointer',
                  padding: 0,
                  display: 'flex',
                  justifyContent: 'space-between',
                  gap: '6px'
                }}
              >
                <span>Q{idx + 1}: {vq.q}</span>
                <span style={{ color: 'var(--lab-cyan)' }}>{isOpen ? '−' : '+'}</span>
              </button>
              {isOpen && (
                <div style={{ marginTop: '5px', fontSize: '0.66rem', color: '#94a3b8', lineHeight: 1.42, borderTop: '1px solid rgba(255,255,255,0.06)', paddingTop: '4px' }}>
                  {vq.a}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
