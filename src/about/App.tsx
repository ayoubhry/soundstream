import { createSignal, For, type JSX, onMount, Show } from 'solid-js';

import type { AboutInfo } from './types';

export const App = (): JSX.Element => {
  const [info, setInfo] = createSignal<AboutInfo | null>(null);
  const [copied, setCopied] = createSignal(false);

  onMount(() => {
    window.aboutApi
      ?.getInfo()
      .then((data) => {
        setInfo(data);
        if (data?.strings?.windowTitle) {
          document.title = data.strings.windowTitle;
        }
      })
      .catch(() => {});
  });

  const handleCopy = () => {
    const current = info();
    if (!current) return;

    const summary = [
      `${current.appName} v${current.version}`,
      `Electron: ${current.electronVersion}`,
      `Chromium: ${current.chromeVersion}`,
      `Node.js: ${current.nodeVersion}`,
      `OS: ${current.platformLabel}`,
      `Plugins actifs (${current.activePluginCount}): ${current.activePlugins.join(', ')}`,
      `Config: ${current.configDir}`,
    ].join('\n');

    window.aboutApi?.copyDetails(summary);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div class="about-shell">
      <div aria-hidden="true" class="about-ambient">
        <div class="ambient-orb orb-rose" />
        <div class="ambient-orb orb-violet" />
      </div>

      <header class="about-header">
        <div class="header-pill">
          <span class="header-dot" />
          <span>{info()?.strings.windowTitle ?? "À propos de Soundstream"}</span>
        </div>
        <button
          aria-label={info()?.strings.close ?? 'Fermer'}
          class="close-btn"
          onClick={() => window.aboutApi?.closeWindow()}
          title={info()?.strings.close ?? 'Fermer'}
          type="button"
        >
          <svg
            fill="none"
            height="14"
            stroke="currentColor"
            stroke-linecap="round"
            stroke-width="2.2"
            viewBox="0 0 24 24"
            width="14"
          >
            <line x1="6" x2="18" y1="6" y2="18" />
            <line x1="18" x2="6" y1="6" y2="18" />
          </svg>
        </button>
      </header>

      <Show when={info()}>
        {(data) => (
          <main class="about-body">
            <section class="hero-card">
              <div class="hero-logo-wrap">
                <div class="hero-logo-glow" />
                <Show
                  fallback={
                    <div class="hero-logo-fallback">
                      <svg
                        fill="none"
                        height="30"
                        stroke="currentColor"
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        stroke-width="2"
                        viewBox="0 0 24 24"
                        width="30"
                      >
                        <path d="M9 18V5l12-2v13" />
                        <circle cx="6" cy="18" r="3" />
                        <circle cx="18" cy="16" r="3" />
                      </svg>
                    </div>
                  }
                  when={data().iconDataUrl}
                >
                  {(src) => (
                    <img
                      alt={data().appName}
                      class="hero-logo"
                      draggable={false}
                      src={src()}
                    />
                  )}
                </Show>
              </div>
              <div class="hero-meta">
                <div class="hero-title-row">
                  <h1>{data().appName}</h1>
                  <span class="version-badge">v{data().version}</span>
                </div>
                <p class="hero-tagline">{data().strings.tagline}</p>
                <span class="desktop-tag">{data().strings.badgeDesktop}</span>
              </div>
            </section>

            <section class="section-block">
              <div class="section-title">{data().strings.sectionHighlights}</div>
              <div class="highlights-grid">
                <div class="highlight-card">
                  <div class="highlight-icon rose">
                    <svg
                      fill="none"
                      height="16"
                      stroke="currentColor"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      stroke-width="2"
                      viewBox="0 0 24 24"
                      width="16"
                    >
                      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                    </svg>
                  </div>
                  <div>
                    <div class="highlight-title">
                      {data().strings.highlightPluginsTitle}
                    </div>
                    <div class="highlight-desc">
                      {data().strings.highlightPluginsDesc}
                    </div>
                  </div>
                </div>

                <div class="highlight-card">
                  <div class="highlight-icon violet">
                    <svg
                      fill="none"
                      height="16"
                      stroke="currentColor"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      stroke-width="2"
                      viewBox="0 0 24 24"
                      width="16"
                    >
                      <rect height="14" rx="2" width="20" x="2" y="5" />
                      <rect
                        fill="currentColor"
                        height="5"
                        rx="1"
                        width="8"
                        x="12"
                        y="12"
                      />
                    </svg>
                  </div>
                  <div>
                    <div class="highlight-title">
                      {data().strings.highlightMiniTitle}
                    </div>
                    <div class="highlight-desc">
                      {data().strings.highlightMiniDesc}
                    </div>
                  </div>
                </div>

                <div class="highlight-card">
                  <div class="highlight-icon fuchsia">
                    <svg
                      fill="none"
                      height="16"
                      stroke="currentColor"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      stroke-width="2"
                      viewBox="0 0 24 24"
                      width="16"
                    >
                      <circle cx="13.5" cy="6.5" fill="currentColor" r=".5" />
                      <circle cx="17.5" cy="10.5" fill="currentColor" r=".5" />
                      <circle cx="8.5" cy="7.5" fill="currentColor" r=".5" />
                      <circle cx="6.5" cy="12.5" fill="currentColor" r=".5" />
                      <path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z" />
                    </svg>
                  </div>
                  <div>
                    <div class="highlight-title">
                      {data().strings.highlightThemeTitle}
                    </div>
                    <div class="highlight-desc">
                      {data().strings.highlightThemeDesc}
                    </div>
                  </div>
                </div>
              </div>
            </section>

            <section class="section-block">
              <div class="section-header-row">
                <div class="section-title">{data().strings.sectionSystem}</div>
                <span class="plugins-count-pill">
                  {data().strings.pluginsActiveCount.replace(
                    '{count}',
                    String(data().activePluginCount),
                  )}
                </span>
              </div>

              <div class="stats-grid">
                <div class="stat-cell">
                  <span class="stat-label">{data().strings.labelVersion}</span>
                  <span class="stat-value">v{data().version}</span>
                </div>
                <div class="stat-cell">
                  <span class="stat-label">{data().strings.labelElectron}</span>
                  <span class="stat-value">v{data().electronVersion}</span>
                </div>
                <div class="stat-cell">
                  <span class="stat-label">{data().strings.labelChromium}</span>
                  <span class="stat-value">{data().chromeVersion}</span>
                </div>
                <div class="stat-cell">
                  <span class="stat-label">{data().strings.labelNode}</span>
                  <span class="stat-value">v{data().nodeVersion}</span>
                </div>
                <div class="stat-cell span-2">
                  <span class="stat-label">{data().strings.labelOs}</span>
                  <span class="stat-value">{data().platformLabel}</span>
                </div>
              </div>

              <Show when={data().activePlugins.length > 0}>
                <div class="active-plugins-strip" title={data().activePlugins.join(', ')}>
                  <For each={data().activePlugins.slice(0, 3)}>
                    {(name) => <span class="plugin-tag">{name}</span>}
                  </For>
                  <Show when={data().activePlugins.length > 3}>
                    <span class="plugin-tag more">
                      +{data().activePlugins.length - 3}
                    </span>
                  </Show>
                </div>
              </Show>
            </section>
          </main>
        )}
      </Show>

      <footer class="about-footer">
        <span class="credits-text">{info()?.strings.credits ?? ''}</span>
        <div class="footer-actions">
          <button
            class="btn-secondary"
            onClick={() => window.aboutApi?.openConfigDir()}
            type="button"
          >
            {info()?.strings.openConfig ?? 'Dossier config'}
          </button>
          <button class="btn-secondary" onClick={handleCopy} type="button">
            {copied()
              ? (info()?.strings.copied ?? 'Copié ✓')
              : (info()?.strings.copyDetails ?? 'Copier')}
          </button>
          <button
            class="btn-primary"
            onClick={() => window.aboutApi?.closeWindow()}
            type="button"
          >
            {info()?.strings.close ?? 'Fermer'}
          </button>
        </div>
      </footer>
    </div>
  );
};
