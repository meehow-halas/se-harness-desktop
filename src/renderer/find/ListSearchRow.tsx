import type { KeyboardEvent, ReactNode, Ref } from 'react';
import { SearchField } from '../ui/Forms';

// The row above a list (120): the search field takes the free width, the row's other controls follow it. Esc clears
// (React Aria); ArrowDown moves to the first result.
export function ListSearch({
  id,
  label,
  value,
  onChange,
  onArrowDown,
  onEnter,
  inputRef,
  className,
  children,
}: {
  id: string;
  // Placeholder and accessible name.
  label: string;
  value: string;
  onChange(value: string): void;
  onArrowDown?(): void;
  onEnter?(): void;
  inputRef?: Ref<HTMLInputElement>;
  className?: string;
  children?: ReactNode;
}) {
  function onKey(e: KeyboardEvent<HTMLDivElement>): void {
    if (e.key === 'ArrowDown' && onArrowDown !== undefined) {
      e.preventDefault();
      onArrowDown();
    } else if (e.key === 'Enter') {
      onEnter?.();
    }
  }
  return (
    <div className={['list-toolbar', className].filter(Boolean).join(' ')} data-list-search="">
      <div className="list-toolbar__search" onKeyDownCapture={onKey}>
        <SearchField id={id} label={label} hideLabel placeholder={label} value={value} inputRef={inputRef} onChange={onChange} />
      </div>
      {children}
    </div>
  );
}
