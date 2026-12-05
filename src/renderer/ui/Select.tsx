import type { ComponentProps } from 'react';

// A native select with the app's own chevron (023 user feedback; 024 design): the platform arrow ignores the field
// padding. The wrapper draws the chevron; every prop, the ref included, goes to the select.
export function Select(props: ComponentProps<'select'>) {
  return (
    <span className="select">
      <select {...props} />
    </span>
  );
}
