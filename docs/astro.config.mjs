import starlight from '@astrojs/starlight';
import { defineConfig } from 'astro/config';
import starlightLinksValidator from 'starlight-links-validator';

// DOCS_SITE and DOCS_BASE come from the release workflow's Pages job. Without them the site builds for the
// root of an unnamed host (.invalid is reserved for exactly this), as CI and local builds do.
const site = process.env.DOCS_SITE || 'https://ashlar.invalid';
const base = (process.env.DOCS_BASE || '').replace(/\/+$/, '');

export default defineConfig({
  site,
  ...(base && { base }),
  markdown: { smartypants: false },
  integrations: [
    starlight({
      title: 'Ashlar',
      description: 'The rules for building software with agents.',
      social: [{ icon: 'github', label: 'GitHub', href: 'https://github.com/kurvball/ashlar' }],
      lastUpdated: false,
      favicon: '/favicon.svg',
      disable404Route: true,
      plugins: base ? [] : [starlightLinksValidator({ errorOnRelativeLinks: false })],
      sidebar: [
        { label: 'Overview', link: '/' },
        { label: 'Get started', link: '/get-started/' },
        {
          label: 'Concepts',
          items: [
            { label: 'Rules', link: '/concepts/rules/' },
            { label: 'The ratchet', link: '/concepts/ratchet/' },
            { label: 'The feature map', link: '/concepts/feature-map/' },
            { label: 'Corrections', link: '/concepts/corrections/' },
            { label: 'Onboarding', link: '/concepts/onboarding/' },
          ],
        },
        { label: 'Guides', items: [{ autogenerate: { directory: 'guides' } }] },
        {
          label: 'Reference',
          items: [
            { label: 'CLI', link: '/reference/cli/' },
            { label: 'Config', link: '/reference/config/' },
            { label: 'JSON outputs', link: '/reference/json/' },
            { label: 'Versions and releases', link: '/reference/versioning/' },
          ],
        },
        { label: 'Examples', items: [{ autogenerate: { directory: 'examples' } }] },
        { label: 'Agent skills', link: '/skills/' },
        { label: 'Changelog', link: '/changelog/' },
      ],
    }),
  ],
});
