import { useId } from 'react';
import { frontmatterList } from '../../shared/frontMatter';
import type { FrontMatterLinks } from '../files/frontMatterLinks';
import { MarkdownBody } from '../files/MarkdownBody';
import { STRINGS } from '../projects/strings';

// The front matter of a local stub above the text of a spec the tracker keeps (121).

// Whether the stub names a `depends` or `relates` entry that the front matter of the tracker's text does not.
export function namesMore(stub: string, shown: string): boolean {
  const entries = (text: string): string[] => ['depends', 'relates'].flatMap((key) => frontmatterList(text, key).map((value) => `${key}\0${value}`));
  const there = new Set(entries(shown));
  return entries(stub).some((e) => !there.has(e));
}

export function StubFrontMatter({ block, links }: { block: string; links?: FrontMatterLinks }) {
  const caption = useId();
  return (
    <div className="tasks-stub files-preview__markdown" role="group" aria-labelledby={caption}>
      <p id={caption} className="tasks-stub__caption">
        {STRINGS.tasks.localFrontMatter}
      </p>
      <MarkdownBody text={block} links={links} />
    </div>
  );
}
