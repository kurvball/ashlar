import starlight from '@astrojs/starlight';
import kurvballTheme from '@kurvball/starlight-theme';
import { defineConfig } from 'astro/config';
import starlightLinksValidator from 'starlight-links-validator';
import starlightLlmsTxt from 'starlight-llms-txt';
import manifest from '../package.json' with { type: 'json' };

const site = process.env.DOCS_SITE || 'https://ashlar.kurvball.ca';
const base = (process.env.DOCS_BASE || '').replace(/\/+$/, '');

const llmsTxt = starlightLlmsTxt({
  description:
    'Ashlar is the rules for designing and building software with agents, for TypeScript repositories. It checks every change against rules that came from corrections, holds each file to a baseline that only shrinks, and keeps what agents need to know.',
  details:
    'Run Ashlar through a package manager (`pnpm exec ashlar`), never a bare `npx ashlar`. Every command that takes `--json` prints one JSON value whose shape the JSON contract page describes.',
  customSets: [
    {
      label: 'Start',
      paths: ['index', 'get-started', 'tutorial/**'],
      description: 'what Ashlar is, how to install it, and a tutorial',
    },
    {
      label: 'Learn',
      paths: ['concepts/**'],
      description: 'rules, the ratchet, the feature map, corrections and onboarding',
    },
    {
      label: 'Do',
      paths: ['guides/**', 'recipes/**', 'examples/**'],
      description: 'guides, recipes and examples for one task each',
    },
    {
      label: 'Look up',
      paths: ['reference/**', 'changelog'],
      description: 'the CLI, the config file, the JSON contract, versions and the changelog',
    },
    {
      label: 'For agents',
      paths: ['agent-skill'],
      description: 'the skills Ashlar writes for coding agents',
    },
  ],
  exclude: ['404'],
});

export default defineConfig({
  site,
  ...(base && { base }),
  markdown: { smartypants: false },
  redirects: { '/skills/': '/agent-skill/' },
  integrations: [
    starlight({
      title: 'Ashlar',
      description: 'The rules for building software with agents.',
      social: [{ icon: 'github', label: 'GitHub', href: 'https://github.com/kurvball/ashlar' }],
      editLink: { baseUrl: 'https://github.com/kurvball/ashlar/edit/main/docs/' },
      lastUpdated: false,
      favicon: '/favicon.svg',
      disable404Route: true,
      plugins: [
        kurvballTheme({ project: 'ashlar', version: manifest.version }),
        llmsTxt,
        ...(base
          ? []
          : [starlightLinksValidator({ errorOnRelativeLinks: false, exclude: ['/llms*.txt', '/SKILL.md'] })]),
      ],
      sidebar: [
        {
          label: 'Start',
          items: [
            { label: 'Overview', link: '/' },
            { label: 'Get started', link: '/get-started/' },
            { label: 'Tutorial', items: [{ autogenerate: { directory: 'tutorial' } }] },
          ],
        },
        {
          label: 'Learn',
          items: [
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
          ],
        },
        {
          label: 'Do',
          items: [
            { label: 'Guides', items: [{ autogenerate: { directory: 'guides' } }] },
            { label: 'Recipes', items: [{ autogenerate: { directory: 'recipes' } }] },
            { label: 'Examples', items: [{ autogenerate: { directory: 'examples' } }] },
          ],
        },
        {
          label: 'Look up',
          items: [
            {
              label: 'Reference',
              items: [
                { label: 'CLI', link: '/reference/cli/' },
                { label: 'Config file', link: '/reference/config/' },
                { label: 'JSON contract', link: '/reference/json/' },
                { label: 'MCP server', link: '/reference/mcp/' },
                { label: 'Versions and releases', link: '/reference/versioning/' },
              ],
            },
            { label: 'Changelog', link: '/changelog/' },
          ],
        },
        { label: 'For agents', items: [{ label: 'Agent skill', link: '/agent-skill/' }] },
      ],
    }),
  ],
});
