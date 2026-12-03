import { project, testRule } from '../test/scratch.ts';
import { noDomQuery, noEffect, noTimer } from './features.ts';

const app = project({});

const copied = `import { useEffect, useState } from 'react';
export function Copy({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), COPIED_MS);
    return () => clearTimeout(timer);
  }, [copied]);
  return copied;
}
`;

const clock = `import { useEffect, useState } from 'react';
function useNow(now: () => number): number {
  const [at, setAt] = useState(now);
  useEffect(() => {
    setAt(now());
    const timer = setInterval(() => setAt(now()), MINUTE);
    return () => clearInterval(timer);
  }, [now]);
  return at;
}
`;

const raised = `import { useEffect } from 'react';
export function useRaised(raised: boolean) {
  useEffect(() => {
    if (!raised) return;
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        if (focusInColumn()) return;
        document.querySelector<HTMLElement>('[data-slot="column-switch"] [aria-pressed="true"]')?.focus();
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [raised]);
}
`;

const calm = `import { useNow } from '../../primitives/useNow.ts';
export function Ongoing({ since }: { since: number }) {
  const now = useNow();
  return now - since;
}
`;

const byRef = `import { useRef } from 'react';
export function Switch() {
  const pressed = useRef<HTMLButtonElement>(null);
  return () => pressed.current?.focus();
}
`;

testRule('no-effect', noEffect, app, {
  valid: [
    {
      name: 'a feature reads the time from useNow',
      file: 'desktop/electron-renderer/features/sidebar/Ongoing.tsx',
      code: calm,
    },
    {
      name: 'a primitive owns its effect',
      file: 'desktop/electron-renderer/primitives/useNow.ts',
      code: clock,
    },
    { name: 'the client owns its effect', file: 'desktop/electron-renderer/client/live.ts', code: clock },
    {
      name: "a feature's test renders with effects",
      file: 'desktop/src/renderer/shell/turns.test.tsx',
      code: copied,
    },
  ],
  invalid: [
    {
      name: "the turns' Copied flag cleared by an effect",
      file: 'desktop/src/renderer/shell/turns.tsx',
      code: copied,
    },
    {
      name: "Ongoing's clock, redrawn by an effect",
      file: 'desktop/src/renderer/shell/Ongoing.tsx',
      code: clock,
    },
    {
      name: "the column's sheet raised, focused by an effect",
      file: 'desktop/src/renderer/shell/Column.tsx',
      code: raised,
    },
  ],
});

testRule('no-timer', noTimer, app, {
  valid: [
    {
      name: 'a feature reads the time from useNow',
      file: 'desktop/electron-renderer/features/sidebar/Ongoing.tsx',
      code: calm,
    },
    {
      name: 'a primitive keeps its timer',
      file: 'desktop/electron-renderer/primitives/useFlash.ts',
      code: copied,
    },
  ],
  invalid: [
    {
      name: "the turns' Copied flag cleared by a timeout",
      file: 'desktop/src/renderer/shell/turns.tsx',
      code: copied,
    },
    { name: "Ongoing's clock on an interval", file: 'desktop/src/renderer/shell/Ongoing.tsx', code: clock },
    {
      name: "the column's sheet focused two frames later",
      file: 'desktop/src/renderer/shell/Column.tsx',
      code: raised,
      errors: 2,
    },
  ],
});

testRule('no-dom-query', noDomQuery, app, {
  valid: [
    {
      name: 'a feature focuses by its ref',
      file: 'desktop/electron-renderer/features/session/Switch.tsx',
      code: byRef,
    },
    {
      name: 'a primitive may query',
      file: 'desktop/electron-renderer/primitives/focusAfter.ts',
      code: raised,
    },
  ],
  invalid: [
    {
      name: 'the column found its pressed switch by a selector',
      file: 'desktop/src/renderer/shell/Column.tsx',
      code: raised,
    },
  ],
});
