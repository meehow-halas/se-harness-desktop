import { useEffect, useRef, type ClipboardEvent, type KeyboardEvent, type ReactElement, type ReactNode, type Ref, type RefObject } from 'react';
import {
  Checkbox as AriaCheckbox,
  Switch as AriaSwitch,
  ComboBox as AriaComboBox,
  FieldError,
  Input,
  Label,
  ListBox,
  ListBoxItem,
  ListBoxSection,
  Header,
  NumberField as AriaNumberField,
  Popover,
  SearchField as AriaSearchField,
  Select as AriaSelect,
  SelectValue,
  Text,
  TextArea,
  TextField as AriaTextField,
  ToggleButton,
  ToggleButtonGroup,
  type Key,
} from 'react-aria-components';
import { Icon } from './Icon';
import { Button } from './Button';
import { Tooltip } from './Tooltip';
import { UI_STRINGS } from './strings';

// Form wrappers (026 D9, D10, D11): label, description (hint) and error are linked to the control by React Aria
// (label for, aria-describedby, aria-invalid). Error text is shown below the field with the invalid token.

export interface FieldShellProps {
  label: string;
  hint?: string;
  error?: string | null;
  // Hides the label visually but keeps it as the accessible name.
  hideLabel?: boolean;
  className?: string;
}

// Plain text field: value and onChange are controlled.
export function TextField(props: FieldShellProps & { id: string; value: string; onChange?(value: string): void; inputMode?: 'numeric' | 'decimal' | 'text'; readOnly?: boolean; placeholder?: string; autoFocus?: boolean; onBlur?(): void; onKeyDown?(e: KeyboardEvent<HTMLInputElement>): void; onPaste?(e: ClipboardEvent<HTMLInputElement>): void; inputRef?: Ref<HTMLInputElement>; autoComplete?: string; inputClassName?: string; // Icon buttons drawn inside the field, at its end (for example Browse for a folder).
  suffix?: ReactNode }) {
  const { id, value, onChange, label, hint, error, hideLabel, className, inputMode, placeholder, readOnly, autoFocus, onBlur, onKeyDown, onPaste, inputRef, autoComplete, inputClassName, suffix } = props;
  const input = <Input ref={inputRef} className={inputClassName} inputMode={inputMode} placeholder={placeholder} autoComplete={autoComplete} onKeyDown={onKeyDown} onPaste={onPaste} />;
  return (
    <AriaTextField id={id} value={value} onChange={onChange} onBlur={onBlur} isInvalid={Boolean(error)} isReadOnly={readOnly} autoFocus={autoFocus} className={['field', className].filter(Boolean).join(' ')}>
      <Label className={hideLabel ? 'visually-hidden' : undefined}>{label}</Label>
      {suffix ? <div className="field__control">{input}{suffix}</div> : input}
      {hint ? <Text slot="description" className="field-hint">{hint}</Text> : null}
      {error ? <FieldError className="field-error">{error}</FieldError> : null}
    </AriaTextField>
  );
}

// A multi-line text field.
export function TextAreaField(props: FieldShellProps & { id: string; value: string; onChange(value: string): void; rows?: number; onKeyDown?(e: KeyboardEvent<HTMLTextAreaElement>): void }) {
  const { id, value, onChange, label, hint, error, hideLabel, className, rows, onKeyDown } = props;
  return (
    <AriaTextField id={id} value={value} onChange={onChange} isInvalid={Boolean(error)} className={['field', className].filter(Boolean).join(' ')}>
      <Label className={hideLabel ? 'visually-hidden' : undefined}>{label}</Label>
      <TextArea rows={rows} onKeyDown={onKeyDown} />
      {hint ? <Text slot="description" className="field-hint">{hint}</Text> : null}
      {error ? <FieldError className="field-error">{error}</FieldError> : null}
    </AriaTextField>
  );
}

// A multi-line field named by aria-label, without a visible label: the review note field and the inline note edit (058).
export function NoteTextArea(props: { label: string; value: string; onChange(value: string): void; rows?: number; autoFocus?: boolean; onKeyDown?(e: KeyboardEvent<HTMLTextAreaElement>): void; onBlur?(): void; className?: string }) {
  const { label, value, onChange, rows, autoFocus, onKeyDown, onBlur, className } = props;
  return (
    <AriaTextField aria-label={label} value={value} onChange={onChange} className={['field', className].filter(Boolean).join(' ')}>
      <TextArea rows={rows} autoFocus={autoFocus} onKeyDown={onKeyDown} onBlur={onBlur} />
    </AriaTextField>
  );
}

// A number field: rejects values outside min and max with the caller's message (`error` is set by the caller
// from the same range), increments by step with Arrow Up / Down. No spin buttons (026 D9).
export function NumberField(props: FieldShellProps & { id: string; value: number | null; onChange(value: number | null): void; minValue?: number; maxValue?: number; step?: number; onBlur?(): void; onEnter?(): void; onEdit?(): void }) {
  const { id, value, onChange, label, hint, error, hideLabel, className, minValue, maxValue, step, onBlur, onEnter, onEdit } = props;
  return (
    <AriaNumberField
      id={id}
      value={value ?? Number.NaN}
      onChange={(next) => onChange(Number.isNaN(next) ? null : next)}
      minValue={minValue}
      maxValue={maxValue}
      step={step}
      onBlur={onBlur}
      isInvalid={Boolean(error)}
      className={['field', className].filter(Boolean).join(' ')}
    >
      <Label className={hideLabel ? 'visually-hidden' : undefined}>{label}</Label>
      <Input inputMode="numeric" onInput={() => onEdit?.()} onKeyDown={(e) => { if (e.key === 'Enter') onEnter?.(); }} />
      {hint ? <Text slot="description" className="field-hint">{hint}</Text> : null}
      {error ? <FieldError className="field-error">{error}</FieldError> : null}
    </AriaNumberField>
  );
}

export interface SelectOption {
  id: string;
  label: string;
  disabled?: boolean;
  // A second fact beside the label (111): `text` is shown after "·", `spoken` is read after a comma.
  detail?: { text: string; spoken: string };
  // The detail of the closed select, when it differs from the list's; and one that is never cut (123).
  closedDetail?: { text: string; spoken: string };
  detailKept?: boolean;
  // Options with the same group stand together under it as a heading (113).
  group?: string;
  // What the closed select shows for this option, when that differs from its text in the list (113).
  closed?: string;
  // A row that can be focused but not chosen: the arrow keys reach it, Enter, Space and a click do nothing (113).
  inert?: boolean;
  // The accessible name of an inert row.
  spoken?: string;
}

// A row that is reached and not chosen: react-aria has only rows that are both or neither, so its presses are stopped
// before they reach the list.
function InertRow({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLSpanElement | null>(null);
  useEffect(() => {
    const row = ref.current?.closest<HTMLElement>('[role="option"]');
    if (!row) return;
    row.setAttribute('aria-disabled', 'true');
    const stop = (e: Event): void => {
      if (e.type.startsWith('key') && (e as globalThis.KeyboardEvent).key !== 'Enter' && (e as globalThis.KeyboardEvent).key !== ' ') return;
      e.preventDefault();
      e.stopImmediatePropagation();
    };
    const events = ['keydown', 'keyup', 'pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click'];
    for (const name of events) row.addEventListener(name, stop, true);
    return () => {
      for (const name of events) row.removeEventListener(name, stop, true);
    };
  }, []);
  return <span ref={ref}>{children}</span>;
}

function optionItem(option: SelectOption, wrap: boolean): ReactElement {
  const text = option.detail === undefined ? option.label : `${option.label} · ${option.detail.text}`;
  return (
    <ListBoxItem
      key={option.id}
      id={option.id}
      textValue={option.label}
      isDisabled={option.disabled}
      className={[wrap || option.inert ? 'list-item list-item--wrap' : 'list-item', option.inert ? 'list-item--inert' : null].filter(Boolean).join(' ')}
      {...(option.detail !== undefined ? { 'aria-label': `${option.label}, ${option.detail.spoken}` } : option.spoken === undefined ? {} : { 'aria-label': option.spoken })}
    >
      {option.inert ? <InertRow>{text}</InertRow> : text}
    </ListBoxItem>
  );
}

// The options in order, each run of one group under its heading.
function optionRows(options: readonly SelectOption[], wrap: boolean): ReactElement[] {
  const rows: ReactElement[] = [];
  for (let i = 0; i < options.length; ) {
    const group = options[i].group;
    if (group === undefined) {
      rows.push(optionItem(options[i], wrap));
      i += 1;
      continue;
    }
    let end = i;
    while (end < options.length && options[end].group === group) end += 1;
    rows.push(
      <ListBoxSection key={`group:${group}`} id={`group:${group}`} className="list-section">
        <Header className="list-section__head">{group}</Header>
        {options.slice(i, end).map((o) => optionItem(o, wrap))}
      </ListBoxSection>,
    );
    i = end;
  }
  return rows;
}

function DetailedValue({ label, detail, kept = false }: { label: string; detail: { text: string; spoken: string }; kept?: boolean }) {
  return (
    <>
      <span className="select__name" aria-hidden="true">
        {label}
      </span>
      <span className={kept ? 'select__detail select__detail--kept' : 'select__detail'} aria-hidden="true">
        {'\u00a0· '}
        {detail.text}
      </span>
      <span className="visually-hidden">{`${label}, ${detail.spoken}`}</span>
    </>
  );
}

// The trigger's whole value on hover and keyboard focus, for a select that cuts it (111).
function TriggerTooltip({ text, children }: { text: string | undefined; children: ReactElement }) {
  return text === undefined ? children : <Tooltip text={text}>{children}</Tooltip>;
}

// A select with the app's chevron at md padding (023 R23). The list opens in a popover as wide as the field.
export function Select(props: FieldShellProps & { id: string; selectedKey: string | null; onSelectionChange(key: string): void; options: readonly SelectOption[]; placeholder?: string; disabled?: boolean; triggerTitle?: string; wrapOptions?: boolean; onOpenChange?(open: boolean): void }) {
  const { id, selectedKey, onSelectionChange, options, label, hint, error, hideLabel, className, placeholder, disabled, triggerTitle, wrapOptions = false } = props;
  const selected = options.find((o) => o.id === selectedKey);
  return (
    <AriaSelect
      id={id}
      selectedKey={selectedKey}
      onSelectionChange={(key: Key | null) => {
        if (key !== null) onSelectionChange(String(key));
      }}
      isInvalid={Boolean(error)}
      isDisabled={disabled}
      placeholder={placeholder}
      className={['field', 'select', className].filter(Boolean).join(' ')}
      onOpenChange={props.onOpenChange}
    >
      <Label className={hideLabel ? 'visually-hidden' : undefined}>{label}</Label>
      <TriggerTooltip text={triggerTitle}>
        <Button className="select__trigger">
          {selected?.closed !== undefined ? (
            <SelectValue className="select__value">{() => selected.closed}</SelectValue>
          ) : selected?.detail === undefined ? (
            <SelectValue className="select__value" />
          ) : (
            <SelectValue className="select__value select__value--detail">{() => <DetailedValue label={selected.label} detail={selected.closedDetail ?? (selected.detail as { text: string; spoken: string })} kept={selected.detailKept} />}</SelectValue>
          )}
          <Icon name="chevron-down" className="select__chevron" />
        </Button>
      </TriggerTooltip>
      {hint ? <Text slot="description" className="field-hint">{hint}</Text> : null}
      {error ? <FieldError className="field-error">{error}</FieldError> : null}
      <Popover className="list-popover" placement="bottom start">
        <ListBox className="list-box">
          {optionRows(options, wrapOptions)}
        </ListBox>
      </Popover>
    </AriaSelect>
  );
}

// A free-text field with suggestions. Typed text that matches no suggestion is kept (allowsCustomValue).
export function ComboBox(props: FieldShellProps & { id: string; inputValue: string; onInputChange(value: string): void; onBlur?(): void; options: readonly SelectOption[]; onSelectSuggestion?(id: string): void; readOnly?: boolean; autoFocus?: boolean }) {
  const { id, inputValue, onInputChange, options, label, hint, error, hideLabel, className, onSelectSuggestion, onBlur, readOnly, autoFocus } = props;
  return (
    <AriaComboBox
      id={id}
      inputValue={inputValue}
      onInputChange={onInputChange}
      allowsCustomValue
      menuTrigger="focus"
      isReadOnly={readOnly}
      autoFocus={autoFocus}
      onBlur={onBlur}
      isInvalid={Boolean(error)}
      onSelectionChange={(key: Key | null) => {
        if (key !== null) onSelectSuggestion?.(String(key));
      }}
      className={['field', 'combobox', className].filter(Boolean).join(' ')}
    >
      <Label className={hideLabel ? 'visually-hidden' : undefined}>{label}</Label>
      <div className="combobox__row">
        <Input />
        <Button iconOnly className="combobox__trigger" aria-label={UI_STRINGS.showSuggestions(label)}>
          <Icon name="chevron-down" />
        </Button>
      </div>
      {hint ? <Text slot="description" className="field-hint">{hint}</Text> : null}
      {error ? <FieldError className="field-error">{error}</FieldError> : null}
      <Popover className="list-popover" placement="bottom start">
        <ListBox className="list-box" items={options.map((o) => ({ ...o }))}>
          {(option: SelectOption) => (
            <ListBoxItem id={option.id} textValue={option.label} isDisabled={option.disabled} className="list-item">
              {option.label}
            </ListBoxItem>
          )}
        </ListBox>
      </Popover>
    </AriaComboBox>
  );
}

// A checkbox or on/off setting (026 requirement 1: a checkbox stays a checkbox).
export function Checkbox(props: { isSelected: boolean; onChange(value: boolean): void; children: ReactNode; isDisabled?: boolean; className?: string; describedBy?: string; inputRef?: RefObject<HTMLInputElement | null> }) {
  return (
    <AriaCheckbox isSelected={props.isSelected} onChange={props.onChange} isDisabled={props.isDisabled} inputRef={props.inputRef} aria-describedby={props.describedBy} className={['checkbox', props.className].filter(Boolean).join(' ')}>
      {({ isSelected }) => (
        <>
          <div className="checkbox__box" aria-hidden="true">
            {isSelected ? <Icon name="check" /> : null}
          </div>
          {props.children}
        </>
      )}
    </AriaCheckbox>
  );
}

// The segmented control (theme setting, 026 D9): single selection, arrows move between items, no empty selection.
export function SegmentedControl<T extends string>(props: {
  label: string;
  value: T;
  onChange(value: T): void;
  items: readonly { id: T; label: string }[];
  isDisabled?: boolean;
  className?: string;
  describedBy?: string;
}) {
  return (
    <ToggleButtonGroup
      aria-describedby={props.describedBy}
      aria-label={props.label}
      selectionMode="single"
      disallowEmptySelection
      selectedKeys={[props.value]}
      isDisabled={props.isDisabled}
      onSelectionChange={(keys) => {
        const next = [...keys][0];
        if (next !== undefined) props.onChange(String(next) as T);
      }}
      className={['segmented', props.className].filter(Boolean).join(' ')}
    >
      {props.items.map((item) => (
        <ToggleButton key={item.id} id={item.id} className="segmented__item">
          {item.label}
        </ToggleButton>
      ))}
    </ToggleButtonGroup>
  );
}

// A search field: the label is visible, the clear button comes from React Aria.
export function SearchField(props: FieldShellProps & { id: string; value?: string; defaultValue?: string; onChange?(value: string): void; placeholder?: string; inputRef?: Ref<HTMLInputElement>; describedBy?: string }) {
  const { id, value, defaultValue, onChange, label, hint, hideLabel, className, placeholder, inputRef, describedBy } = props;
  return (
    <AriaSearchField id={id} value={value} defaultValue={defaultValue} onChange={onChange} className={['field', 'search-field', className].filter(Boolean).join(' ')}>
      <Label className={hideLabel ? 'visually-hidden' : undefined}>{label}</Label>
      <Input ref={inputRef} placeholder={placeholder} aria-describedby={describedBy} />
      {hint ? <Text slot="description" className="field-hint">{hint}</Text> : null}
    </AriaSearchField>
  );
}

// The command palette's query (026 deviation, logged): a combobox whose list and active row the palette draws itself
// (its keys and aria-activedescendant are its own). React Aria's TextField cannot carry the combobox role, so this one
// wrapper keeps the native input inside ui/, the only place raw controls may live.
export function PaletteInput(props: { label: string; value: string; onChange(value: string): void; onKeyDown(e: KeyboardEvent<HTMLInputElement>): void; placeholder: string; listId: string; activeId?: string; autoFocus?: boolean }) {
  const { label, value, onChange, onKeyDown, placeholder, listId, activeId, autoFocus } = props;
  return (
    <input
      className="palette__field"
      type="text"
      role="combobox"
      aria-label={label}
      aria-expanded="true"
      aria-controls={listId}
      aria-activedescendant={activeId}
      placeholder={placeholder}
      autoFocus={autoFocus}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      onKeyDown={onKeyDown}
    />
  );
}

// An on/off switch (075): a native checkbox with the switch role inside a label. The caller gives the accessible name.
export function Switch(props: {
  isSelected: boolean;
  onChange(value: boolean): void;
  'aria-label': string;
  isDisabled?: boolean;
  busy?: boolean;
  excludeFromTabOrder?: boolean;
  className?: string;
  // Looks and answers as disabled (aria-disabled) but stays focusable, and changes nothing; `describedBy` gives the reason.
  softDisabled?: boolean;
  describedBy?: string;
}) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  // React Aria's Switch does not pass aria-disabled to its input, so it is set on the element (the switch stays focusable).
  useEffect(() => {
    const input = inputRef.current;
    if (input === null) return;
    if (props.softDisabled) input.setAttribute('aria-disabled', 'true');
    else input.removeAttribute('aria-disabled');
  }, [props.softDisabled]);
  return (
    <AriaSwitch
      inputRef={inputRef}
      isSelected={props.isSelected}
      onChange={props.softDisabled ? () => undefined : props.onChange}
      isDisabled={props.isDisabled}
      excludeFromTabOrder={props.excludeFromTabOrder}
      aria-label={props['aria-label']}
      aria-describedby={props.describedBy}
      aria-busy={props.busy ? true : undefined}
      className={['switch', props.softDisabled ? 'is-soft-disabled' : null, props.className].filter(Boolean).join(' ')}
    >
      <span className="switch__track" aria-hidden="true">
        <span className="switch__thumb" />
      </span>
    </AriaSwitch>
  );
}
