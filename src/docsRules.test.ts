import { describe, expect, it } from 'vitest';
import { problemsIn } from '../scripts/docs-check.ts';
import { majorsWithoutGuide } from '../scripts/upgrade-guide.ts';

const page = (body: string) => `---\ntitle: A page\ndescription: One.\ntype: guides\n---\n\n${body}\n`;

describe("the docs' voice and style check", () => {
  it('passes a page in the docs voice', () => {
    expect(
      problemsIn(page('Run the check.\n\n```console title="Terminal"\n$ pnpm exec ashlar check\n```')),
    ).toEqual([]);
  });

  it('names each line that says we, let’s, you should or like so', () => {
    const text = page("We check it.\nLet's run it.\nYou should commit it.\nAdd it like so:");
    expect(problemsIn(text).map((problem) => problem.split(':')[0])).toEqual(['7', '8', '9', '10']);
  });

  it('leaves the words alone inside code', () => {
    expect(problemsIn(page('Run `we` to see.\n\n```sh title="Terminal"\nlet\'s go\n```'))).toEqual([]);
  });

  it('wants a title on every code block, fenced or from the Code component', () => {
    const text = page('Run it.\n\n```sh\npnpm check\n```\n\n<Code code={sample} lang="ts" />');
    expect(problemsIn(text)).toEqual([
      '9: a code block has no title: give it its file name, or Terminal',
      '13: a code block has no title: give it its file name, or Terminal',
    ]);
  });

  it('refuses link text that says only here or read more', () => {
    expect(problemsIn(page('See [here](/concepts/rules/) and [read more](/guides/adopt/).'))).toEqual([
      '7: a link says only "here": say where it goes',
    ]);
    expect(problemsIn(page('Read [The ratchet](/concepts/ratchet/).'))).toEqual([]);
  });
});

describe('a major change and its upgrade guide', () => {
  const read = (files: Record<string, string>) => (file: string) => files[file]!;

  it('fails a major changeset with no change in the upgrade guide', () => {
    const files = { '.changeset/big.md': "---\n'@kurvball/ashlar': major\n---\n\nA breaking change.\n" };
    expect(majorsWithoutGuide(Object.keys(files), read(files))).toEqual(['.changeset/big.md']);
  });

  it('passes it once the upgrade guide changes too', () => {
    const files = { '.changeset/big.md': "---\n'@kurvball/ashlar': major\n---\n\nA breaking change.\n" };
    expect(
      majorsWithoutGuide([...Object.keys(files), 'docs/src/content/docs/upgrade/v2.mdx'], read(files)),
    ).toEqual([]);
  });

  it('lets a minor or patch changeset through, and a major word in the text alone', () => {
    const files = {
      '.changeset/small.md': "---\n'@kurvball/ashlar': minor\n---\n\nNo longer major: it adds an option.\n",
    };
    expect(majorsWithoutGuide(Object.keys(files), read(files))).toEqual([]);
  });
});
