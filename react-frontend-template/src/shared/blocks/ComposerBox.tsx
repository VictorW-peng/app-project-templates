import clsx from 'clsx';
import { ArrowUp, Link2, Square, X } from 'lucide-react';
import type { KeyboardEvent } from 'react';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import './ComposerBox.css';

export interface ComposerContextChip {
  id: string;
  label: string;
  kind?: string;
}

export interface ComposerBoxProps {
  value: string;
  onChange: (value: string) => void;
  onSend: () => void;
  onStop?: () => void;
  contexts?: ComposerContextChip[];
  onRemoveContext?: (id: string) => void;
  outputFormat?: string;
  placeholder?: string;
  streaming?: boolean;
  disabled?: boolean;
  ariaLabel?: string;
  className?: string;
}

export function ComposerBox({
  value,
  onChange,
  onSend,
  onStop,
  contexts = [],
  onRemoveContext,
  outputFormat,
  placeholder = '输入业务问题或执行指令，Enter 发送，Shift + Enter 换行…',
  streaming = false,
  disabled = false,
  ariaLabel = '对话输入框',
  className,
}: ComposerBoxProps) {
  const canSend = !disabled && !streaming && value.trim().length > 0;

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.nativeEvent.isComposing || event.keyCode === 229) {
      return;
    }
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      if (canSend) onSend();
    }
  }

  return (
    <div className={clsx('blk-composer', className)}>
      <textarea
        className="blk-composer__textarea"
        aria-label={ariaLabel}
        placeholder={placeholder}
        value={value}
        disabled={disabled}
        rows={2}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={handleKeyDown}
      />
      <div className="blk-composer__footer">
        <div className="blk-composer__chips">
          {contexts.map((chip) => (
            <span key={chip.id} className="blk-composer__chip">
              <Link2 size={12} aria-hidden="true" />
              <span className="blk-composer__chip-label">
                {chip.kind ? `${chip.kind} · ` : ''}
                {chip.label}
              </span>
              {onRemoveContext ? (
                <button
                  type="button"
                  className="blk-composer__chip-remove"
                  aria-label={`移除上下文 ${chip.label}`}
                  onClick={() => onRemoveContext(chip.id)}
                >
                  <X size={11} />
                </button>
              ) : null}
            </span>
          ))}
        </div>
        <div className="blk-composer__controls">
          {outputFormat ? <Badge tone="neutral">{outputFormat}</Badge> : null}
          {streaming ? (
            <Button size="sm" variant="danger" icon={<Square size={12} />} onClick={onStop}>
              停止
            </Button>
          ) : (
            <Button
              size="sm"
              variant="primary"
              disabled={!canSend}
              icon={<ArrowUp size={14} />}
              onClick={onSend}
            >
              发送
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
