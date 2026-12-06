import type { ReactNode } from 'react';
import { Tab, TabList, TabPanel, Tabs as AriaTabs, type Key } from 'react-aria-components';

// Tabs (026 requirement 1): React Aria Tabs. Arrow keys move between tabs and Home / End; the selected panel is
// labelled by its tab. Panels are passed as children (TabPanelBox), so each view decides what its panel holds.
export interface TabItem {
  id: string;
  label: string;
}

export function Tabs({ label, items, selectedId, onSelectionChange, children, className }: { label: string; items: readonly TabItem[]; selectedId: string; onSelectionChange(id: string): void; children?: ReactNode; className?: string }) {
  return (
    <AriaTabs selectedKey={selectedId} onSelectionChange={(key: Key) => onSelectionChange(String(key))} className="tabs">
      <TabList aria-label={label} className={['tabs__list', className].filter(Boolean).join(' ')}>
        {items.map((item) => (
          <Tab key={item.id} id={item.id} className="tabs__tab">
            {item.label}
          </Tab>
        ))}
      </TabList>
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
