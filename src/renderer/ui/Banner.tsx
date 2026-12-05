import type { ReactNode } from 'react';
import { Icon } from './Icon';

// A tinted strip with an icon, text and actions (017). The caller says the role; without one it is plain content.
export function Banner({ tone = 'info', role, className, children }: { tone?: 'info' | 'error'; role?: 'alert' | 'status'; className?: string; children: ReactNode }) {
  return (
    <div className={['banner', tone === 'error' ? 'banner--error' : null, className].filter(Boolean).join(' ')} role={role}>
      <Icon name={tone === 'error' ? 'alert-circle' : 'info'} />
      <div className="banner__body">{children}</div>
    </div>
  );
}
