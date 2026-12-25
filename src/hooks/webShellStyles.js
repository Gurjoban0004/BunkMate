export const WEB_SHELL_STYLES = `
        /* Keep native controls in the system face. Let the display styles opt into serif. */
        body, button, input, textarea, select { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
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
            background-color: var(--presence-background, #f8f6f2);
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
            outline: 2px solid var(--presence-focus, #57537f);
            outline-offset: 2px;
        }
        #root input, #root textarea { caret-color: var(--presence-focus); }
        #root ::selection { background: #ccc9ef; color: #201f2e; }
        #root { font-variant-numeric: tabular-nums; }
    `;
