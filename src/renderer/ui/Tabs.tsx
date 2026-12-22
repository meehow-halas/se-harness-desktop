import { useEffect, useRef, type ReactNode } from 'react';
import { Tab, TabList, TabPanel, Tabs as AriaTabs, type Key } from 'react-aria-components';

// Tabs (026 requirement 1): React Aria Tabs. Arrow keys move between tabs and Home / End; the selected panel is
// labelled by its tab. Panels are passed as children (TabPanelBox), so each view decides what its panel holds.
// One look for every tab strip (055): the strip sits on a divider, the selected tab carries an accent bar.
export interface TabItem {
  id: string;
  label: string;
  // Tooltip of the tab label (the session pane shows the shortcut here).
  title?: string;
}

export function Tabs({
  label,
  items,
  selectedId,
  onSelectionChange,
  onTabClick,
  children,
  className,
  barClassName,
  rootClassName,
  bar,
}: {
  label: string;
  items: readonly TabItem[];
  selectedId: string;
  onSelectionChange(id: string): void;
  // A click on a tab, the selected one too.
  onTabClick?(id: string): void;
  children?: ReactNode;
  // Class of the tab list (the tablist element).
  className?: string;
  // Class of the row that holds the tab list and `bar`.
  barClassName?: string;
  // Class of the whole strip, panels included.
  rootClassName?: string;
  // Controls drawn on the strip's row, after the tabs. They are not tabs and get no tab look.
  bar?: ReactNode;
}) {
  const barRef = useRef<HTMLDivElement>(null);
  // Keeps the selected tab reachable when the strip scrolls sideways (narrow side pane).
  useEffect(() => {
    barRef.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }, [selectedId]);
  return (
    <AriaTabs selectedKey={selectedId} onSelectionChange={(key: Key) => onSelectionChange(String(key))} className={['tabs', rootClassName].filter(Boolean).join(' ')}>
      <div ref={barRef} className={['tabs__bar', barClassName].filter(Boolean).join(' ')}>
        <TabList aria-label={label} className={['tabs__list', className].filter(Boolean).join(' ')}>
          {items.map((item) => (
            <Tab key={item.id} id={item.id} className="tabs__tab" onClick={() => onTabClick?.(item.id)}>
              <span className="tabs__label" data-label={item.label} title={item.title}>
                {item.label}
              </span>
            </Tab>
          ))}
        </TabList>
        {bar}
      </div>
      {children}
    </AriaTabs>
  );
}

// The panel of the selected tab. `id` is the tab's id.
export function TabPanelBox({ id, className, children }: { id: string; className?: string; children: ReactNode }) {
  return (
    <TabPanel id={id} className={['tabs__panel', className].filter(Boolean).join(' ')}>
      {children}
    </TabPanel>
  );
}
