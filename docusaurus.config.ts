import {themes as prismThemes} from 'prism-react-renderer';
import type {Config} from '@docusaurus/types';
import type * as Preset from '@docusaurus/preset-classic';

const config: Config = {
  title: 'OPA Guide',
  tagline: 'Open Policy Agent - Policy as Code Framework',
  favicon: 'img/favicon.ico',

  future: {
    v4: true,
  },

  url: 'https://mypalesong.github.io',
  baseUrl: '/opa/',

  organizationName: 'mypalesong',
  projectName: 'opa',

  onBrokenLinks: 'throw',

  i18n: {
    defaultLocale: 'ko',
    locales: ['ko'],
  },

  presets: [
    [
      'classic',
      {
        docs: {
          sidebarPath: './sidebars.ts',
          routeBasePath: '/',
        },
        blog: false,
        theme: {
          customCss: './src/css/custom.css',
        },
      } satisfies Preset.Options,
    ],
  ],

  themeConfig: {
    image: 'img/opa-social-card.png',
    colorMode: {
      respectPrefersColorScheme: true,
    },
    navbar: {
      title: 'OPA Guide',
      logo: {
        alt: 'OPA Logo',
        src: 'img/logo.svg',
      },
      items: [
        {
          type: 'docSidebar',
          sidebarId: 'tutorialSidebar',
          position: 'left',
          label: 'Documentation',
        },
        {
          href: 'https://github.com/open-policy-agent/opa',
          label: 'OPA GitHub',
          position: 'right',
        },
        {
          href: 'https://github.com/mypalesong/opa',
          label: 'Repo',
          position: 'right',
        },
      ],
    },
    footer: {
      style: 'dark',
      links: [
        {
          title: 'Documentation',
          items: [
            {
              label: 'Getting Started',
              to: '/',
            },
            {
              label: 'Rego Language',
              to: '/category/rego-언어',
            },
          ],
        },
        {
          title: 'Community',
          items: [
            {
              label: 'OPA Official',
              href: 'https://www.openpolicyagent.org/',
            },
            {
              label: 'OPA Slack',
              href: 'https://slack.openpolicyagent.org/',
            },
            {
              label: 'GitHub',
              href: 'https://github.com/open-policy-agent/opa',
            },
          ],
        },
        {
          title: 'Resources',
          items: [
            {
              label: 'OPA Playground',
              href: 'https://play.openpolicyagent.org/',
            },
            {
              label: 'CNCF',
              href: 'https://www.cncf.io/',
            },
          ],
        },
      ],
      copyright: `Copyright © ${new Date().getFullYear()} OPA Guide. Built with Docusaurus.`,
    },
    prism: {
      theme: prismThemes.github,
      darkTheme: prismThemes.dracula,
      additionalLanguages: ['rego', 'bash', 'json', 'yaml'],
    },
  } satisfies Preset.ThemeConfig,
};

export default config;
