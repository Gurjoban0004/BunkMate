export const WEB_SHELL_STYLES = `
        /* Keep native controls in Schibsted Grotesk with system fallback. Let display styles opt into Newsreader. */
        body, button, input, textarea, select { font-family: "SchibstedGrotesk_400Regular", "Schibsted Grotesk", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
        @media (prefers-reduced-motion: reduce) {
            #root *, #root *::after, #root *::before { transition-duration: 0s !important; animation-duration: 0s !important; }
        }
        html, body {
            height: 100%;
            height: 100dvh;
            margin: 0;
            overflow: hidden;
            overscroll-behavior: none;
            touch-action: pan-y;
            -webkit-text-size-adjust: 100%;
            background-color: var(--presence-background, #efe6d5);
        }
        /* Subtle 3.2% Honey Vellum paper grain on Web Light only. */
        html[data-vellum-grain='on'] body::after {
            content: '';
            position: fixed;
            inset: 0;
            pointer-events: none;
            z-index: 0;
            background-image: url("data:image/svg+xml,%3Csvg viewBox='0 0 160 160' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.88' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='0.032'/%3E%3C/svg%3E");
        }
        /* The screen and capsule share one containing block in installed Safari. */
        #root { position: absolute; inset: 0; height: 100%; min-height: 0; overflow: hidden; }
        html[data-keyboard='open'] #root {
            position: fixed;
            top: var(--presence-vv-top, 0px);
            left: 0;
            right: 0;
            height: var(--presence-vv-height, 100%);
        }
        /* RN Web sets user-select:none globally; Safari treats that as
           "do not focus". Inputs must behave like normal web fields. */
        input, textarea, [contenteditable] {
            -webkit-user-select: text !important;
            user-select: text !important;
            pointer-events: auto !important;
            font-size: max(16px, 1em) !important;
        }
        #root, #root > div {
            pointer-events: auto !important;
        }
        #root :focus-visible {
            outline: 2px solid var(--presence-focus, #1e1610);
            outline-offset: 2px;
        }
        #root input, #root textarea { caret-color: var(--presence-focus); }
        #root ::selection { background: #1e4f78; color: #ffffff; }
        #root { font-variant-numeric: tabular-nums; }
    `;
