// Presence Design System — Multi-Palette Theme Engine
// Single source of truth for all visual constants.
// NEVER hardcode colors, spacing, or radii in components.
import { Platform, Easing } from 'react-native';

// ─────────────────────────────────────────────────────────────
// 1. PALETTE DEFINITIONS
// ─────────────────────────────────────────────────────────────

export const PALETTES = {
    // Default — Honey Vellum & Bottle Green (Refined R2).
    // Rich warm parchment, crisp ivory cards, calm Prussian blue Skip,
    // terracotta strictly for below-75% risk.
    vellum: {
        id: 'vellum',
        name: 'Honey Vellum',
        description: 'Warm vellum, bottle green & Prussian blue',
        swatches: ['#efe6d5', '#156047', '#1e4f78'],
        light: {
            background:      '#efe6d5',
            cardBackground:  '#fffdf8',
            inputBackground: '#e5dac6',
            bgSkip:          '#f6dfd9',
            bgAttend:        '#dceee6',
            primary:         '#1e4f78',
            primaryLight:    '#dfe9f2',
            primaryDark:     '#143754',
            textOnPrimary:   '#ffffff',
            success:         '#156047',
            successLight:    '#dceee6',
            successDark:     '#0e4633',
            successText:     '#156047',
            danger:          '#a6311a',
            dangerLight:     '#f6dfd9',
            dangerDark:      '#7e2311',
            dangerText:      '#a6311a',
            warning:         '#875100',
            warningLight:    '#f6e7c9',
            warningDark:     '#6f4800',
            warningText:     '#875100',
            textPrimary:     '#1e1610',
            textSecondary:   '#5a4c3e',
            textMuted:       '#5a4c3e',
            border:          'rgba(45, 31, 18, 0.10)',
            borderSubtle:    'rgba(45, 31, 18, 0.08)',
            borderLight:     '#e5dac6',
            shadow:          '#302214',
            overlay:         'rgba(14, 10, 8, 0.48)',
            subjectPalette: [
                '#156047', '#1e4f78', '#875100', '#a6311a', '#4e6759',
                '#6b5578', '#7c6538', '#2d6870', '#874c5e', '#4f6d40',
            ],
        },
        dark: {
            background:      '#14100d',
            cardBackground:  '#1f1a15',
            inputBackground: '#2c241c',
            bgSkip:          '#361d17',
            bgAttend:        '#152d24',
            primary:         '#8fc0ea',
            primaryLight:    '#172736',
            primaryDark:     '#b8d8f4',
            textOnPrimary:   '#0b1b29',
            success:         '#64d1a8',
            successLight:    '#152d24',
            successDark:     '#96e2c5',
            successText:     '#64d1a8',
            danger:          '#f28e73',
            dangerLight:     '#361d17',
            dangerDark:      '#f7b29e',
            dangerText:      '#f28e73',
            warning:         '#f2c46d',
            warningLight:    '#2f2512',
            warningDark:     '#f6d89c',
            warningText:     '#f2c46d',
            textPrimary:     '#f6efe4',
            textSecondary:   '#bcac97',
            textMuted:       '#bcac97',
            border:          'rgba(246, 239, 228, 0.09)',
            borderSubtle:    'rgba(246, 239, 228, 0.08)',
            borderLight:     '#2c241c',
            shadow:          '#000000',
            overlay:         'rgba(0, 0, 0, 0.72)',
            subjectPalette: [
                '#64d1a8', '#8fc0ea', '#f2c46d', '#f28e73', '#84b8a6',
                '#b8a0d1', '#d9bc7a', '#7bc4cc', '#d496aa', '#96c484',
            ],
        },
    },

    paper: {
        id: 'paper',
        name: 'Paper',
        description: 'Warm parchment, bottle green & ink',
        swatches: ['#efe6d5', '#156047', '#1e4f78'],
        light: {
            background:      '#efe6d5',
            cardBackground:  '#fffdf8',
            inputBackground: '#e5dac6',
            bgSkip:          '#f6dfd9',
            bgAttend:        '#dceee6',
            primary:         '#1e4f78',
            primaryLight:    '#dfe9f2',
            primaryDark:     '#143754',
            textOnPrimary:   '#ffffff',
            success:         '#156047',
            successLight:    '#dceee6',
            successDark:     '#0e4633',
            successText:     '#156047',
            danger:          '#a6311a',
            dangerLight:     '#f6dfd9',
            dangerDark:      '#7e2311',
            dangerText:      '#a6311a',
            warning:         '#875100',
            warningLight:    '#f6e7c9',
            warningDark:     '#6f4800',
            warningText:     '#875100',
            textPrimary:     '#1e1610',
            textSecondary:   '#5a4c3e',
            textMuted:       '#5a4c3e',
            border:          'rgba(45, 31, 18, 0.10)',
            borderSubtle:    'rgba(45, 31, 18, 0.08)',
            borderLight:     '#e5dac6',
            shadow:          '#302214',
            overlay:         'rgba(14, 10, 8, 0.48)',
            subjectPalette: [
                '#156047', '#1e4f78', '#875100', '#a6311a', '#4e6759',
                '#6b5578', '#7c6538', '#2d6870', '#874c5e', '#4f6d40',
            ],
        },
        dark: {
            background:      '#14100d',
            cardBackground:  '#1f1a15',
            inputBackground: '#2c241c',
            bgSkip:          '#361d17',
            bgAttend:        '#152d24',
            primary:         '#8fc0ea',
            primaryLight:    '#172736',
            primaryDark:     '#b8d8f4',
            textOnPrimary:   '#0b1b29',
            success:         '#64d1a8',
            successLight:    '#152d24',
            successDark:     '#96e2c5',
            successText:     '#64d1a8',
            danger:          '#f28e73',
            dangerLight:     '#361d17',
            dangerDark:      '#f7b29e',
            dangerText:      '#f28e73',
            warning:         '#f2c46d',
            warningLight:    '#2f2512',
            warningDark:     '#f6d89c',
            warningText:     '#f2c46d',
            textPrimary:     '#f6efe4',
            textSecondary:   '#bcac97',
            textMuted:       '#bcac97',
            border:          'rgba(246, 239, 228, 0.09)',
            borderSubtle:    'rgba(246, 239, 228, 0.08)',
            borderLight:     '#2c241c',
            shadow:          '#000000',
            overlay:         'rgba(0, 0, 0, 0.72)',
            subjectPalette: [
                '#64d1a8', '#8fc0ea', '#f2c46d', '#f28e73', '#84b8a6',
                '#b8a0d1', '#d9bc7a', '#7bc4cc', '#d496aa', '#96c484',
            ],
        },
    },

    chalkpad: {
        id: 'chalkpad',
        name: 'Chalkpad Classic',
        description: 'Original blue & sweet pastels',
        swatches: ['#F0F7FF', '#5B9BF2', '#F472B6'],
        light: {
            // Softened off-white. The old #F0F7FF read as a blue wash behind
            // every screen; the tint now only whispers.
            background:      '#FAFBFD',
            cardBackground:  '#FFFFFF',
            inputBackground: '#F1F5F9',
            bgSkip:          '#FEF2F2',
            bgAttend:        '#F0FDF4',
            primary:         '#5B9BF2',
            primaryLight:    '#E8F1FF',
            primaryDark:     '#2D6FD4',
            textOnPrimary:   '#0F172A',
            success:         '#34D399',
            successLight:    '#ECFDF5',
            successDark:     '#059669',
            successText:     '#1F7D5B',
            danger:          '#F87171',
            dangerLight:     '#FEF2F2',
            dangerDark:      '#DC2626',
            dangerText:      '#B15151',
            warning:         '#FBBF24',
            warningLight:    '#FFFBEB',
            warningDark:     '#D97706',
            warningText:     '#8B6914',
            textPrimary:     '#0F172A',
            textSecondary:   '#495465',
            textMuted:       '#656F7E',
            border:          '#E2E8F0',
            borderSubtle:    'rgba(91, 155, 242, 0.15)',
            borderLight:     '#F8FAFC',
            shadow:          '#0F172A',
            overlay:         'rgba(15, 23, 42, 0.5)',
            subjectPalette: [
                '#F472B6', '#34D399', '#FBBF24', '#FB7185', '#2DD4BF',
                '#F97316', '#A3E635', '#38BDF8', '#FACC15', '#FB923C',
            ],
        },
        dark: {
            background:      '#0B1120',
            cardBackground:  '#141D2E',
            inputBackground: '#1E293B',
            bgSkip:          '#2D1F1F',
            bgAttend:        '#1A2E22',
            primary:         '#5B9BF2',
            primaryLight:    '#1E3A5F',
            primaryDark:     '#8EC4FF',
            textOnPrimary:   '#0B1120',
            success:         '#6EE7B7',
            successLight:    '#14332A',
            successDark:     '#A7F3D0',
            successText:     '#6EE7B7',
            danger:          '#FCA5A5',
            dangerLight:     '#2D1F1F',
            dangerDark:      '#FECACA',
            dangerText:      '#FCA5A5',
            warning:         '#FCD34D',
            warningLight:    '#2D2814',
            warningDark:     '#FDE68A',
            warningText:     '#FCD34D',
            textPrimary:     '#E2E8F0',
            textSecondary:   '#94A3B8',
            textMuted:       '#8592A4',
            border:          '#2D3A4F',
            borderSubtle:    'rgba(91, 155, 242, 0.12)',
            borderLight:     '#1E293B',
            shadow:          '#000000',
            overlay:         'rgba(0, 0, 0, 0.75)',
            subjectPalette: [
                '#F9A8D4', '#6EE7B7', '#FCD34D', '#FDA4AF', '#5EEAD4',
                '#FDBA74', '#BEF264', '#7DD3FC', '#FDE047', '#FED7AA',
            ],
        },
    },

    nordic: {
        id: 'nordic',
        name: 'Nordic Slate',
        description: 'Warm minimal gray & coal',
        swatches: ['#FAF9F6', '#1C1917', '#609384'],
        light: {
            background:      '#FDFDFD',
            cardBackground:  '#FFFFFF',
            inputBackground: '#F4F3EF',
            bgSkip:          '#F7EBE8',
            bgAttend:        '#E2ECE9',
            primary:         '#1C1917',
            primaryLight:    '#F4F3EF',
            primaryDark:     '#0C0A09',
            textOnPrimary:   '#FFFFFF',
            success:         '#609384',
            successLight:    '#E2ECE9',
            successDark:     '#3D6B5E',
            successText:     '#496F64',
            danger:          '#C85B49',
            dangerLight:     '#F7EBE8',
            dangerDark:      '#A0483A',
            dangerText:      '#AB4E3F',
            warning:         '#B89647',
            warningLight:    '#FAF4E5',
            warningDark:     '#8F7436',
            warningText:     '#836A32',
            textPrimary:     '#1C1917',
            textSecondary:   '#57534E',
            textMuted:       '#716D6B',
            border:          '#E6E4E0',
            borderSubtle:    '#F5F4F0',
            borderLight:     '#F5F4F0',
            shadow:          '#1C1917',
            overlay:         'rgba(28, 25, 23, 0.5)',
            subjectPalette: [
                '#609384', '#4A72B4', '#C85B49', '#B89647', '#5F738E',
                '#8B6E4E', '#7A8B6E', '#6E7A8B', '#8B6E7A', '#6E8B7A',
            ],
        },
        dark: {
            background:      '#0C0A09',
            cardBackground:  '#1C1917',
            inputBackground: '#292524',
            bgSkip:          '#321B19',
            bgAttend:        '#172622',
            primary:         '#FAFAFA',
            primaryLight:    '#292524',
            primaryDark:     '#D6D3D1',
            textOnPrimary:   '#0C0A09',
            success:         '#82B3A4',
            successLight:    '#172622',
            successDark:     '#A4D4C5',
            successText:     '#82B3A4',
            danger:          '#E28271',
            dangerLight:     '#321B19',
            dangerDark:      '#F5A898',
            dangerText:      '#E28271',
            warning:         '#D8B76D',
            warningLight:    '#2D2718',
            warningDark:     '#EAD194',
            warningText:     '#D8B76D',
            textPrimary:     '#F5F5F4',
            textSecondary:   '#A8A29E',
            textMuted:       '#908E8A',
            border:          '#2E2A28',
            borderSubtle:    '#23201E',
            borderLight:     '#23201E',
            shadow:          '#000000',
            overlay:         'rgba(0, 0, 0, 0.75)',
            subjectPalette: [
                '#82B3A4', '#729CDA', '#E28271', '#D8B76D', '#8A9DB4',
                '#C4A07A', '#A4B89A', '#9AA4B8', '#B89AA4', '#9AB8A4',
            ],
        },
    },

    midnight: {
        id: 'midnight',
        name: 'Midnight Synth',
        description: 'Pitch dark OLED & neon',
        swatches: ['#000000', '#A78BFA', '#2DD4BF'],
        oledOnly: true,
        light: {
            background:      '#000000',
            cardBackground:  '#0A0A0C',
            inputBackground: '#14141A',
            bgSkip:          '#32161A',
            bgAttend:        '#0D2B26',
            primary:         '#A78BFA',
            primaryLight:    '#231C35',
            primaryDark:     '#C4B5FD',
            textOnPrimary:   '#000000',
            success:         '#2DD4BF',
            successLight:    '#0D2B26',
            successDark:     '#5EEAD4',
            successText:     '#2DD4BF',
            danger:          '#FB7185',
            dangerLight:     '#32161A',
            dangerDark:      '#FDA4AF',
            dangerText:      '#FB7185',
            warning:         '#FBBF24',
            warningLight:    '#2C200C',
            warningDark:     '#FDE68A',
            warningText:     '#FBBF24',
            textPrimary:     '#FAFAFA',
            textSecondary:   '#A1A1AA',
            textMuted:       '#7F7F85',
            border:          '#1E1E26',
            borderSubtle:    '#111116',
            borderLight:     '#111116',
            shadow:          '#000000',
            overlay:         'rgba(0, 0, 0, 0.85)',
            subjectPalette: [
                '#2DD4BF', '#60A5FA', '#FB7185', '#FBBF24', '#A78BFA',
                '#34D399', '#F472B6', '#38BDF8', '#FDE047', '#C084FC',
            ],
        },
        dark: {
            background:      '#000000',
            cardBackground:  '#0A0A0C',
            inputBackground: '#14141A',
            bgSkip:          '#32161A',
            bgAttend:        '#0D2B26',
            primary:         '#A78BFA',
            primaryLight:    '#231C35',
            primaryDark:     '#C4B5FD',
            textOnPrimary:   '#000000',
            success:         '#2DD4BF',
            successLight:    '#0D2B26',
            successDark:     '#5EEAD4',
            successText:     '#2DD4BF',
            danger:          '#FB7185',
            dangerLight:     '#32161A',
            dangerDark:      '#FDA4AF',
            dangerText:      '#FB7185',
            warning:         '#FBBF24',
            warningLight:    '#2C200C',
            warningDark:     '#FDE68A',
            warningText:     '#FBBF24',
            textPrimary:     '#FAFAFA',
            textSecondary:   '#A1A1AA',
            textMuted:       '#7F7F85',
            border:          '#1E1E26',
            borderSubtle:    '#111116',
            borderLight:     '#111116',
            shadow:          '#000000',
            overlay:         'rgba(0, 0, 0, 0.85)',
            subjectPalette: [
                '#2DD4BF', '#60A5FA', '#FB7185', '#FBBF24', '#A78BFA',
                '#34D399', '#F472B6', '#38BDF8', '#FDE047', '#C084FC',
            ],
        },
    },

    forest: {
        id: 'forest',
        name: 'Forest Sage',
        description: 'Earthy matcha & organic tones',
        swatches: ['#F5F6F3', '#40513B', '#C85B49'],
        light: {
            background:      '#F5F6F3',
            cardBackground:  '#FFFFFF',
            inputBackground: '#E3E8DF',
            bgSkip:          '#FBF0ED',
            bgAttend:        '#EDF4EE',
            primary:         '#40513B',
            primaryLight:    '#ECEFEA',
            primaryDark:     '#2C3527',
            textOnPrimary:   '#FFFFFF',
            success:         '#609966',
            successLight:    '#EDF4EE',
            successDark:     '#3D6B42',
            successText:     '#466F4A',
            danger:          '#D8604C',
            dangerLight:     '#FBF0ED',
            dangerDark:      '#B0473A',
            dangerText:      '#A64A3B',
            warning:         '#DCA842',
            warningLight:    '#FBF7EC',
            warningDark:     '#A47E2F',
            warningText:     '#806126',
            textPrimary:     '#2C3527',
            textSecondary:   '#586450',
            textMuted:       '#5E6958',
            border:          '#D2D8CB',
            borderSubtle:    '#ECEFEA',
            borderLight:     '#ECEFEA',
            shadow:          '#2C3527',
            overlay:         'rgba(44, 53, 39, 0.5)',
            subjectPalette: [
                '#609966', '#6A9C89', '#D8604C', '#DCA842', '#5F738E',
                '#8B6E4E', '#7A8B6E', '#6E7A8B', '#8B6E7A', '#6E8B7A',
            ],
        },
        dark: {
            background:      '#141712',
            cardBackground:  '#1E231B',
            inputBackground: '#272E23',
            bgSkip:          '#321F1C',
            bgAttend:        '#1A2E20',
            primary:         '#EDF3EB',
            primaryLight:    '#272E23',
            primaryDark:     '#C5D4C1',
            textOnPrimary:   '#141712',
            success:         '#7FBD86',
            successLight:    '#1A2E20',
            successDark:     '#A6E3A1',
            successText:     '#7FBD86',
            danger:          '#ED8B7A',
            dangerLight:     '#321F1C',
            dangerDark:      '#F5B0A2',
            dangerText:      '#ED8B7A',
            warning:         '#ECD175',
            warningLight:    '#2F2A1C',
            warningDark:     '#F5E5A5',
            warningText:     '#ECD175',
            textPrimary:     '#EDF3EB',
            textSecondary:   '#90A086',
            textMuted:       '#8E9789',
            border:          '#333C2E',
            borderSubtle:    '#242A20',
            borderLight:     '#242A20',
            shadow:          '#000000',
            overlay:         'rgba(0, 0, 0, 0.75)',
            subjectPalette: [
                '#7FBD86', '#94AF9F', '#ED8B7A', '#ECD175', '#8A9DB4',
                '#C4A07A', '#A4B89A', '#9AA4B8', '#B89AA4', '#9AB8A4',
            ],
        },
    },

    catppuccin: {
        id: 'catppuccin',
        name: 'Catppuccin Latte',
        description: 'Warm soothing pastel macchiato',
        swatches: ['#EFF1F5', '#7287FD', '#E64553'],
        light: {
            background:      '#EFF1F5',
            cardBackground:  '#FFFFFF',
            inputBackground: '#E6E9EF',
            bgSkip:          '#FBE6EA',
            bgAttend:        '#EBF5E9',
            primary:         '#7287FD',
            primaryLight:    '#E8EBFC',
            primaryDark:     '#5468D4',
            textOnPrimary:   '#1E1E2E',
            success:         '#40A02B',
            successLight:    '#EBF5E9',
            successDark:     '#2D7A1E',
            successText:     '#28641B',
            danger:          '#D20F39',
            dangerLight:     '#FBE6EA',
            dangerDark:      '#A60C2D',
            dangerText:      '#B00D30',
            warning:         '#DF8E1D',
            warningLight:    '#FDF3E5',
            warningDark:     '#B07016',
            warningText:     '#7B4E10',
            textPrimary:     '#4C4F69',
            textSecondary:   '#494C5B',
            textMuted:       '#656772',
            border:          '#BCC0CC',
            borderSubtle:    '#E6E9EF',
            borderLight:     '#E6E9EF',
            shadow:          '#4C4F69',
            overlay:         'rgba(76, 79, 105, 0.5)',
            subjectPalette: [
                '#40A02B', '#1E66F5', '#EA76CB', '#DF8E1D', '#7287FD',
                '#E64553', '#179299', '#8839EF', '#FE640B', '#DD7878',
            ],
        },
        dark: {
            background:      '#1E1E2E',
            cardBackground:  '#252538',
            inputBackground: '#313244',
            bgSkip:          '#3D2230',
            bgAttend:        '#20352A',
            primary:         '#CBA6F7',
            primaryLight:    '#362D4A',
            primaryDark:     '#DFC3F9',
            textOnPrimary:   '#1E1E2E',
            success:         '#A6E3A1',
            successLight:    '#20352A',
            successDark:     '#C6F0C3',
            successText:     '#A6E3A1',
            danger:          '#F38BA8',
            dangerLight:     '#3D2230',
            dangerDark:      '#F7B3C5',
            dangerText:      '#F38BA8',
            warning:         '#F9E2AF',
            warningLight:    '#3E3B33',
            warningDark:     '#FBF0D3',
            warningText:     '#F9E2AF',
            textPrimary:     '#CDD6F4',
            textSecondary:   '#A6ADC8',
            textMuted:       '#999CAB',
            border:          '#3E4057',
            borderSubtle:    '#2A2B3C',
            borderLight:     '#2A2B3C',
            shadow:          '#000000',
            overlay:         'rgba(0, 0, 0, 0.75)',
            subjectPalette: [
                '#A6E3A1', '#89B4FA', '#F5C2E7', '#F9E2AF', '#CBA6F7',
                '#F38BA8', '#94E2D5', '#B4BEFE', '#FAB387', '#EBA0AC',
            ],
        },
    },

    // The app's DEFAULT. From docs/design_system.md — "Warm Paper & Editorial
    // Pastel". Coral is the primary accent there, not an alarm colour, so danger
    // takes the deeper coral (#c45b3c) the doc reserves for coral TEXT and the
    // two never collide.
    editorial: {
        id: 'editorial',
        name: 'Linen',
        description: 'Unbleached paper, coral and sage',
        swatches: ['#f8f6f2', '#e27d60', '#6b8e7f'],
        light: {
            background:      '#f8f6f2',
            cardBackground:  '#ffffff',
            inputBackground: '#f1ede6',
            bgSkip:          '#fdf3f0',
            bgAttend:        '#f0f5f2',
            primary:         '#e27d60',
            primaryLight:    '#fdf3f0',
            primaryDark:     '#c45b3c',
            textOnPrimary:   '#ffffff',
            success:         '#6b8e7f',
            successLight:    '#f0f5f2',
            successDark:     '#4c6b5d',
            successText:     '#4c6b5d',
            danger:          '#c45b3c',
            dangerLight:     '#fdf3f0',
            dangerDark:      '#a3452a',
            dangerText:      '#a3452a',
            warning:         '#c99355',
            warningLight:    '#fcf7f0',
            warningDark:     '#9c6c32',
            warningText:     '#9c6c32',
            textPrimary:     '#23201d',
            textSecondary:   '#5c5852',
            textMuted:       '#888279',
            border:          '#e7e2d9',
            borderSubtle:    'rgba(35, 32, 29, 0.08)',
            borderLight:     '#f1ede6',
            shadow:          '#23201d',
            overlay:         'rgba(35, 32, 29, 0.45)',
            // The doc's four accents first — they are the ones the charts and
            // badges are tuned for — then four muted extensions of the same set.
            subjectPalette: [
                '#7b8fb5', '#6b8e7f', '#7f7aa8', '#c99355',
                '#a8817a', '#5f8f8b', '#9c7fa8', '#8a9169',
            ],
        },
        // The same relationships after dark: unbleached paper becomes warm coal,
        // and the four pastels lift instead of tint.
        dark: {
            background:      '#1a1816',
            cardBackground:  '#232120',
            inputBackground: '#2c2926',
            bgSkip:          '#332622',
            bgAttend:        '#202925',
            primary:         '#e8927a',
            primaryLight:    '#332622',
            primaryDark:     '#f2b5a3',
            textOnPrimary:   '#1a1816',
            success:         '#8fb09f',
            successLight:    '#202925',
            successDark:     '#b3ccbe',
            successText:     '#8fb09f',
            danger:          '#e08163',
            dangerLight:     '#332622',
            dangerDark:      '#efa78e',
            dangerText:      '#e08163',
            warning:         '#d9a970',
            warningLight:    '#302921',
            warningDark:     '#ecc79a',
            warningText:     '#d9a970',
            textPrimary:     '#ece7e0',
            textSecondary:   '#b0a99f',
            textMuted:       '#8d867d',
            border:          '#37332f',
            borderSubtle:    'rgba(236, 231, 224, 0.10)',
            borderLight:     '#2c2926',
            shadow:          '#000000',
            overlay:         'rgba(0, 0, 0, 0.7)',
            subjectPalette: [
                '#96a8cc', '#8fb09f', '#9a95c2', '#d9a970',
                '#c29b93', '#7aabA6', '#b79ac2', '#a3ab80',
            ],
        },
    },
};

// Backwards-compatible exports for existing code
export const LIGHT_COLORS = PALETTES.nordic.light;
export const DARK_COLORS = PALETTES.nordic.dark;

// COLORS is the live token map. Always read from this — never from
// palette definitions directly in components.
// Call applyTheme() once on app boot (and on theme toggle) to populate it.
export const COLORS = { ...PALETTES.vellum.light };

export const applyTheme = (themeStr, paletteId) => {
    const resolvedId = paletteId && PALETTES[paletteId] ? paletteId : 'vellum';
    const palette = PALETTES[resolvedId];
    const mode = palette.oledOnly ? 'dark' : themeStr;
    const source = mode === 'dark' ? palette.dark : palette.light;
    Object.assign(COLORS, source);

    const isDark = mode === 'dark';

    // Exact Honey Vellum tokens for vellum & paper palettes; derived everywhere else.
    const nextPaper = (resolvedId === 'vellum' || resolvedId === 'paper')
        ? (isDark ? VELLUM_PAPER_DARK : VELLUM_PAPER_LIGHT)
        : derivePaper(source, isDark);
    Object.assign(PAPER, nextPaper);
    SUBJECT_TINTS.length = 0;
    SUBJECT_TINTS.push(...buildSubjectTints(source, isDark));

    if (Platform.OS === 'web') {
        SHADOWS.small.boxShadow  = isDark ? 'none' : '0px 2px 0px rgba(48,34,20,0.035), 0px 6px 18px rgba(48,34,20,0.045)';
        SHADOWS.medium.boxShadow = isDark ? '0px 4px 12px rgba(0,0,0,0.4)'  : '0px 4px 14px rgba(48,34,20,0.08)';
        SHADOWS.large.boxShadow  = isDark ? '0px 8px 24px rgba(0,0,0,0.5)'  : '0px 10px 26px rgba(48,34,20,0.14)';
    } else {
        const eShadow = isDark
            ? { elevation: 0, shadowOpacity: 0 }
            : null;

        SHADOWS.small  = { ...SHADOWS.small,  ...(eShadow ?? { elevation: 1, shadowOpacity: 0.05 }) };
        SHADOWS.medium = { ...SHADOWS.medium, ...(eShadow ?? { elevation: 3, shadowOpacity: 0.12 }) };
        SHADOWS.large  = { ...SHADOWS.large,  ...(eShadow ?? { elevation: 4, shadowOpacity: 0.15 }) };
    }
};

// ─────────────────────────────────────────────────────────────
// 1b. PAPER — the surface tokens Today and every paper header read
// ─────────────────────────────────────────────────────────────
// PAPER_LOCKED holds the exact tokens from ui-lab/today-replica.html, the
// signed-off design. They stay byte-for-byte what was approved.
//
// But PAPER used to be a frozen constant, which meant a student on a dark
// palette got a bright cream header stapled to a dark app — the "paper theme
// didn't arrive everywhere" bug. So PAPER is now a LIVE object like COLORS:
// `applyTheme` fills it with the locked values on light Paper, and derives an
// equivalent set from the active palette everywhere else. Components keep
// importing `PAPER` and never notice.

// Exact Honey Vellum Light & Dark PAPER token maps (Refined R2 · WCAG AA verified).
const VELLUM_PAPER_LIGHT = {
    isDark:        false,
    canvas:        '#efe6d5',
    background:    '#efe6d5',
    surface:       '#fffdf8',
    surfaceWarm:   '#f7f0e3',
    inset:         '#e5dac6',
    pressed:       '#eee5d4',
    ink:           '#1e1610',
    secondary:     '#5a4c3e',
    muted:         '#5a4c3e',
    line:          'rgba(45, 31, 18, 0.10)',
    sep:           'rgba(45, 31, 18, 0.10)',
    sepStrong:     'rgba(45, 31, 18, 0.25)',
    cardBorder:    'rgba(48, 34, 20, 0.10)',

    anchor:        '#211711',
    anchorInk:     '#fdf8ee',
    anchorMuted:   '#d8c7b0',
    anchorGold:    '#ecc97f',
    anchorRing:    'rgba(255, 255, 255, 0.08)',

    safe:          '#156047',
    safeBg:        '#dceee6',
    safeGhost:     '#a8cdc0',
    skip:          '#1e4f78',
    skipInk:       '#ffffff',
    skipBg:        '#dfe9f2',
    limit:         '#875100',
    limitBg:       '#f6e7c9',
    limitGhost:    '#e4c992',
    risk:          '#a6311a',
    riskBg:        '#f6dfd9',
    riskGhost:     '#e2afa2',
    bestBg:        '#f4e6c2',
    bestInk:       '#6f4800',

    primary:       '#1e4f78',
    primarySoft:   '#dfe9f2',

    warning:       '#875100',
    warningSoft:   '#f6e7c9',
    warningLine:   '#e4c992',
    warningInk:    '#875100',
    warningInkSoft:'#875100',
    warningInkDeep:'#6f4800',

    successSoft:   '#dceee6',
    successLine:   '#a8cdc0',

    sage:          '#dceee6',
    sageInk:       '#156047',
    apricot:       '#f6dfd9',
    apricotInk:    '#a6311a',
    lavender:      '#dfe9f2',
    lavenderInk:   '#1e4f78',
    stone:         '#e5dac6',
    stoneInk:      '#5a4c3e',

    paperBase:        '#efe6d5',
    paperTopLeft:     '#f7f0e3',
    paperBottomRight: '#e5dac6',
    paperInk:         '#1e1610',
    paperSubInk:      '#5a4c3e',
    washHi:           '#fffdf8', washHiOp: 0.92,
    washA:            '#dceee6', washAOp:  0.52,
    washB:            '#f4e6c2', washBOp:  0.48,
    washRing:         'rgba(255,253,248,0.42)',

    nowCardBg:     '#fffdf8',
    nowCardBorder: '#211711',
    trackBg:       '#e5dac6',
    blockBg:       '#e5dac6',
    nextBlockBg:   '#f6e7c9',
    nextBlockLine: '#e4c992',
    lastBlockBg:   '#dfe9f2',
    lastBlockLine: '#a8c2d8',
    countBorder:   'rgba(45, 31, 18, 0.14)',
    riskInk:       '#875100',
    pctRiskInk:    '#a6311a',
};

const VELLUM_PAPER_DARK = {
    isDark:        true,
    canvas:        '#14100d',
    background:    '#14100d',
    surface:       '#1f1a15',
    surfaceWarm:   '#272019',
    inset:         '#2c241c',
    pressed:       '#342b22',
    ink:           '#f6efe4',
    secondary:     '#bcac97',
    muted:         '#bcac97',
    line:          'rgba(246, 239, 228, 0.09)',
    sep:           'rgba(246, 239, 228, 0.09)',
    sepStrong:     'rgba(246, 239, 228, 0.24)',
    cardBorder:    'rgba(246, 239, 228, 0.08)',

    anchor:        '#2d2118',
    anchorInk:     '#fdf7ec',
    anchorMuted:   '#dfd0ba',
    anchorGold:    '#f1cf87',
    anchorRing:    'rgba(241, 207, 135, 0.28)',

    safe:          '#64d1a8',
    safeBg:        '#152d24',
    safeGhost:     '#2c5b49',
    skip:          '#8fc0ea',
    skipInk:       '#0b1b29',
    skipBg:        '#172736',
    limit:         '#f2c46d',
    limitBg:       '#2f2512',
    limitGhost:    '#6d5528',
    risk:          '#f28e73',
    riskBg:        '#361d17',
    riskGhost:     '#6f392c',
    bestBg:        '#332712',
    bestInk:       '#f1cf87',

    primary:       '#8fc0ea',
    primarySoft:   '#172736',

    warning:       '#f2c46d',
    warningSoft:   '#2f2512',
    warningLine:   '#6d5528',
    warningInk:    '#f2c46d',
    warningInkSoft:'#f2c46d',
    warningInkDeep:'#f6d89c',

    successSoft:   '#152d24',
    successLine:   '#2c5b49',

    sage:          '#152d24',
    sageInk:       '#64d1a8',
    apricot:       '#361d17',
    apricotInk:    '#f28e73',
    lavender:      '#172736',
    lavenderInk:   '#8fc0ea',
    stone:         '#2c241c',
    stoneInk:      '#bcac97',

    paperBase:        '#14100d',
    paperTopLeft:     '#1f1a15',
    paperBottomRight: '#14100d',
    paperInk:         '#f6efe4',
    paperSubInk:      '#bcac97',
    washHi:           '#272019', washHiOp: 0.9,
    washA:            '#152d24', washAOp:  0.75,
    washB:            '#332712', washBOp:  0.7,
    washRing:         'rgba(246,239,228,0.05)',

    nowCardBg:     '#272019',
    nowCardBorder: '#f1cf87',
    trackBg:       '#2c241c',
    blockBg:       '#2c241c',
    nextBlockBg:   '#2f2512',
    nextBlockLine: '#6d5528',
    lastBlockBg:   '#172736',
    lastBlockLine: '#385874',
    countBorder:   'rgba(246, 239, 228, 0.14)',
    riskInk:       '#f2c46d',
    pctRiskInk:    '#f28e73',
};

const PAPER_LOCKED = VELLUM_PAPER_LIGHT;

// ── Colour maths ─────────────────────────────────────────────────────
// Just enough to build a tint from an accent and a surface. Hand-authoring
// every tint for 6 palettes × 2 modes would be ~400 values nobody maintains.

const hexToRgb = (hex) => {
    const h = String(hex || '').replace('#', '');
    const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
    const n = parseInt(full, 16);
    return Number.isFinite(n) && full.length === 6
        ? { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 }
        : { r: 128, g: 128, b: 128 };
};

const toHex = ({ r, g, b }) =>
    '#' + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');

/** `t` of `b` over `a`. mix(white, coral, 0.12) is a 12% coral tint. */
export const mix = (a, b, t) => {
    const A = hexToRgb(a), B = hexToRgb(b);
    return toHex({ r: A.r + (B.r - A.r) * t, g: A.g + (B.g - A.g) * t, b: A.b + (B.b - A.b) * t });
};

/** Relative luminance, 0–1. Used to keep ink readable on its own tint. */
const luminance = (hex) => {
    const { r, g, b } = hexToRgb(hex);
    return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
};

/**
 * A tint/ink pair for `accent` that sits on `surface`.
 * Light modes get a pale wash with a darkened accent for the ink; dark modes
 * get the accent lifted just off the surface with the accent itself as ink.
 */
export const tintPair = (accent, surface, isDark) => isDark
    ? { bg: mix(surface, accent, 0.18), ink: mix(accent, '#ffffff', 0.32) }
    : {
        bg: mix(surface, accent, 0.16),
        // A pale accent (sand, yellow) needs more darkening than a deep one.
        ink: mix(accent, '#000000', luminance(accent) > 0.55 ? 0.42 : 0.24),
    };

/** Every PAPER token, built from one palette's COLORS. */
function derivePaper(c, isDark) {
    const surface = c.cardBackground;
    const sage = tintPair(c.success, surface, isDark);
    const apricot = tintPair(c.danger, surface, isDark);
    const lavender = tintPair(c.primary, surface, isDark);
    const sand = tintPair(c.warning, surface, isDark);

    return {
        isDark,
        canvas: c.background,
        ink: c.textPrimary,
        secondary: c.textSecondary,
        muted: c.textMuted,
        line: c.border,
        sep: isDark ? 'rgba(246, 239, 228, 0.09)' : 'rgba(45, 31, 18, 0.10)',
        sepStrong: isDark ? 'rgba(246, 239, 228, 0.24)' : 'rgba(45, 31, 18, 0.25)',
        cardBorder: isDark ? 'rgba(246, 239, 228, 0.08)' : 'rgba(48, 34, 20, 0.10)',
        surface,
        surfaceWarm: isDark ? mix(surface, '#ffffff', 0.04) : mix(surface, c.background, 0.55),
        inset: c.inputBackground,
        pressed: isDark ? mix(surface, '#ffffff', 0.08) : mix(c.background, c.inputBackground, 0.45),
        background: c.background,

        anchor: isDark ? mix(surface, '#ffffff', 0.08) : '#211711',
        anchorInk: '#fdf8ee',
        anchorMuted: isDark ? '#dfd0ba' : '#d8c7b0',
        anchorGold: isDark ? '#f1cf87' : '#ecc97f',
        anchorRing: isDark ? 'rgba(241, 207, 135, 0.28)' : 'rgba(255, 255, 255, 0.08)',

        safe: isDark ? c.success : c.successText,
        safeBg: c.successLight,
        safeGhost: mix(c.inputBackground, c.success, isDark ? 0.34 : 0.42),
        skip: isDark ? '#8fc0ea' : '#1e4f78',
        skipInk: isDark ? '#0b1b29' : '#ffffff',
        skipBg: isDark ? '#172736' : '#dfe9f2',
        limit: isDark ? c.warning : c.warningText,
        limitBg: c.warningLight,
        limitGhost: mix(c.inputBackground, c.warning, isDark ? 0.34 : 0.42),
        risk: isDark ? c.danger : c.dangerText,
        riskBg: c.dangerLight,
        riskGhost: mix(c.inputBackground, c.danger, isDark ? 0.34 : 0.42),
        bestBg: isDark ? '#332712' : '#f4e6c2',
        bestInk: isDark ? '#f1cf87' : '#6f4800',

        primary: c.primary,
        primarySoft: c.primaryLight,

        warning: c.warning,
        warningSoft: c.warningLight,
        warningLine: mix(c.warningLight, c.warning, 0.45),
        warningInk: c.warningText,
        warningInkSoft: c.warningText,
        warningInkDeep: c.warningDark,

        successSoft: c.successLight,
        successLine: mix(c.successLight, c.success, 0.55),

        sage: sage.bg, sageInk: sage.ink,
        apricot: apricot.bg, apricotInk: apricot.ink,
        lavender: lavender.bg, lavenderInk: lavender.ink,
        stone: isDark ? mix(surface, c.textMuted, 0.14) : mix(surface, c.textMuted, 0.12),
        stoneInk: isDark ? c.textSecondary : mix(c.textMuted, '#000000', 0.25),

        // The wash. In dark modes the sheet is a lift off the background, not a
        // bright rectangle — same drawing, inverted relationship.
        paperBase: isDark ? mix(c.background, '#ffffff', 0.05) : mix(c.background, c.warning, 0.05),
        paperTopLeft: isDark ? mix(c.background, '#ffffff', 0.09) : mix(c.cardBackground, c.warning, 0.02),
        paperBottomRight: isDark ? c.background : mix(c.background, c.textMuted, 0.06),
        paperInk: c.textPrimary,
        paperSubInk: c.textSecondary,
        washHi:   isDark ? mix(c.background, '#ffffff', 0.10) : mix(c.cardBackground, '#ffffff', 1),
        washHiOp: isDark ? 0.9 : 0.98,
        washA:    isDark ? mix(c.background, c.success, 0.16) : mix('#ffffff', c.success, 0.18),
        washAOp:  isDark ? 0.8 : 0.56,
        washB:    isDark ? mix(c.background, c.primary, 0.18) : mix('#ffffff', c.primary, 0.16),
        washBOp:  isDark ? 0.8 : 0.5,
        washRing: isDark ? 'rgba(255,255,255,0.05)' : 'rgba(255,255,255,0.36)',

        nowCardBg: isDark ? mix(surface, c.primary, 0.07) : mix(surface, c.primary, 0.03),
        nowCardBorder: mix(surface, c.primary, isDark ? 0.3 : 0.2),
        trackBg: c.inputBackground,
        blockBg: c.inputBackground,
        nextBlockBg: sand.bg,
        nextBlockLine: mix(sand.bg, c.warning, 0.5),
        lastBlockBg: lavender.bg,
        lastBlockLine: mix(lavender.bg, c.primary, 0.4),
        countBorder: c.border,
        riskInk: c.warningText,
        pctRiskInk: c.warningText,
    };
}

// Live token map, same contract as COLORS. Populated by applyTheme(); seeded
// from the DEFAULT palette so the frame before that call is not a different
// theme.
export const PAPER = { ...VELLUM_PAPER_LIGHT };

// ─────────────────────────────────────────────────────────────
// 1c. SUBJECT IDENTITY
// ─────────────────────────────────────────────────────────────
// A subject's colour is its identity: the same hue carries it across the Today
// bento, the schedule bar, the subject list and the insights charts, so a
// student learns "the lavender one is DBMS" instead of re-reading five labels.
//
// The accents come from the active palette's own subjectPalette, so the identity
// re-tints with the theme but the ORDER never changes — a subject keeps its slot.
// Seeded from the default palette for the same reason PAPER is: subjectTint()
// is called on the first render, before applyTheme() has run.
export const SUBJECT_TINTS = buildSubjectTints(PALETTES.vellum.light, false);

function buildSubjectTints(c, isDark) {
    const accents = c.subjectPalette || [c.primary];
    return accents.map((accent) => ({ accent, ...tintPair(accent, c.cardBackground, isDark) }));
}

/**
 * The tint for one subject. Keyed on the subject's position in the roster, so
 * it is stable for the life of the term and identical on every screen.
 * Falls back to a hash of the id when the roster is not to hand.
 */
export const subjectTint = (subjectId, subjects) => {
    if (!SUBJECT_TINTS.length) return { accent: COLORS.primary, bg: COLORS.primaryLight, ink: COLORS.primary };
    let i = Array.isArray(subjects) ? subjects.findIndex((s) => s && s.id === subjectId) : -1;
    if (i < 0) {
        const key = String(subjectId || '');
        i = 0;
        for (let n = 0; n < key.length; n++) i = (i * 31 + key.charCodeAt(n)) >>> 0;
    }
    return SUBJECT_TINTS[i % SUBJECT_TINTS.length];
};

// ─────────────────────────────────────────────────────────────
// 2. SPACING
// ─────────────────────────────────────────────────────────────

export const SPACING = {
    xs:            4,
    sm:            8,
    md:            16,
    lg:            24,
    xl:            32,
    xxl:           48,
    screenPadding: 20,
    cardPadding:   20,
    cardGap:       16,
};

// ─────────────────────────────────────────────────────────────
// 3. TYPOGRAPHY
// Single source of truth — use TYPOGRAPHY everywhere.
// ─────────────────────────────────────────────────────────────

// One family: Times New Roman. Chosen by the user over the Tinos/Inter pair —
// real Times, not a metric clone, and no sans for the mechanics.
//
// Sizes are the larger redesign scale (they stay); weights live on the tokens
// again because Times has a real bold and the browser/OS picks it from the
// weight, not from a separate family name.
//
// ponytail: `android: 'serif'` resolves to Noto Serif, not Times — Android
// won't be pixel-identical to iOS/web. Bundle Tinos as an Android-only face if
// that ever matters.
// Exported: every serif in the app must come from here. Hardcoding
// 'Times New Roman' silently falls back to Roboto on Android — which is how
// the whole Today screen ended up sans-serif in the APK.
export const SERIF_FONT = Platform.select({
    ios: 'Newsreader_600SemiBold',
    android: 'Newsreader_600SemiBold',
    default: '"Newsreader_600SemiBold", "Newsreader", Georgia, serif',
});

export const UI_FONT = Platform.select({
    ios: 'SchibstedGrotesk_400Regular',
    android: 'SchibstedGrotesk_400Regular',
    default: '"SchibstedGrotesk_400Regular", "Schibsted Grotesk", -apple-system, BlinkMacSystemFont, system-ui, sans-serif',
});

// Refined R2 typography helpers (Newsreader display + Schibsted Grotesk UI).
// Static TTF faces encode weight/italic directly so Android never synthesizes faux-bold.
const webFont = (face, fallback) => Platform.OS === 'web' ? `"${face}", ${fallback}` : face;
const SERIF_FB = '"Newsreader", Georgia, serif';
const UI_FB = '"Schibsted Grotesk", -apple-system, BlinkMacSystemFont, system-ui, sans-serif';
const NO_ANDROID_PAD = Platform.OS === 'android' ? { includeFontPadding: false } : {};

export const DISPLAY_FONT = {
    medium:         { fontFamily: webFont('Newsreader_500Medium', SERIF_FB), ...NO_ANDROID_PAD },
    semibold:       { fontFamily: webFont('Newsreader_600SemiBold', SERIF_FB), ...NO_ANDROID_PAD },
    bold:           { fontFamily: webFont('Newsreader_700Bold', SERIF_FB), ...NO_ANDROID_PAD },
    italic:         { fontFamily: webFont('Newsreader_500Medium_Italic', SERIF_FB), ...NO_ANDROID_PAD },
    semiboldItalic: { fontFamily: webFont('Newsreader_600SemiBold_Italic', SERIF_FB), ...NO_ANDROID_PAD },
};

export const GROTESK_FONT = {
    regular:  { fontFamily: webFont('SchibstedGrotesk_400Regular', UI_FB), ...NO_ANDROID_PAD },
    medium:   { fontFamily: webFont('SchibstedGrotesk_500Medium', UI_FB), ...NO_ANDROID_PAD },
    semibold: { fontFamily: webFont('SchibstedGrotesk_600SemiBold', UI_FB), ...NO_ANDROID_PAD },
    bold:     { fontFamily: webFont('SchibstedGrotesk_700Bold', UI_FB), ...NO_ANDROID_PAD },
};

export const TYPOGRAPHY = {
    // Hero numbers and greetings
    displayLarge:  { fontFamily: SERIF_FONT, fontWeight: '700', fontSize: 30, lineHeight: 35, letterSpacing: -0.2 },
    displayMedium: { fontFamily: SERIF_FONT, fontWeight: '700', fontSize: 25, lineHeight: 30, letterSpacing: -0.2 },
    displaySmall:  { fontFamily: SERIF_FONT, fontWeight: '700', fontSize: 20, lineHeight: 25, letterSpacing: 0 },

    // Screen titles and empty-state headlines
    headingLarge:  { fontFamily: SERIF_FONT, fontWeight: '700', fontSize: 22, lineHeight: 28, letterSpacing: 0 },

    // Card titles and row headings
    headingMedium: { fontFamily: UI_FONT, fontWeight: '700', fontSize: 16, lineHeight: 22, letterSpacing: -0.2 },
    headingSmall:  { fontFamily: UI_FONT, fontWeight: '600', fontSize: 14, lineHeight: 19, letterSpacing: -0.1 },

    // Body copy
    bodyLarge:     { fontFamily: UI_FONT, fontWeight: '400', fontSize: 16, lineHeight: 24 },
    bodyMedium:    { fontFamily: UI_FONT, fontWeight: '400', fontSize: 14, lineHeight: 21 },
    bodySmall:     { fontFamily: UI_FONT, fontWeight: '400', fontSize: 12, lineHeight: 18 },

    // Labels, buttons, chips
    labelLarge:    { fontFamily: UI_FONT, fontWeight: '600', fontSize: 14, lineHeight: 18, letterSpacing: 0 },
    labelMedium:   { fontFamily: UI_FONT, fontWeight: '600', fontSize: 12, lineHeight: 16, letterSpacing: 0 },
    labelSmall:    { fontFamily: UI_FONT, fontWeight: '600', fontSize: 11, lineHeight: 14, letterSpacing: 0.1 },

    // Captions, hints
    captionLarge:  { fontFamily: UI_FONT, fontWeight: '400', fontSize: 12, lineHeight: 16 },
    captionMedium: { fontFamily: UI_FONT, fontWeight: '500', fontSize: 11, lineHeight: 14, letterSpacing: 0.1 },
    captionSmall:  { fontFamily: UI_FONT, fontWeight: '500', fontSize: 10, lineHeight: 13, letterSpacing: 0.2 },

    // Micro badges (SAFE / EDGE / LOW), uppercase
    micro:         { fontFamily: UI_FONT, fontWeight: '700', fontSize: 9, lineHeight: 12, letterSpacing: 0.5, textTransform: 'uppercase' },
};

// Numerals that don't jitter. The attendance percentage is the hero number and
// it re-renders every time a class is marked; proportional figures make it
// shuffle sideways on each change. Spread onto any Text that shows a number.
export const TABULAR = Platform.OS === 'web'
    ? { fontVariantNumeric: 'tabular-nums' }
    : { fontVariant: ['tabular-nums'] };

// Convenience scale — matches the named steps above.
// Use FONT_SIZES.md, FONT_SIZES.lg etc. in StyleSheet definitions.
export const FONT_SIZES = {
    xs:   10,
    sm:   12,
    md:   14,
    lg:   16,
    xl:   20,
    xxl:  24,
    xxxl: 32,
};

// ─────────────────────────────────────────────────────────────
// 4. BORDER RADIUS
// ─────────────────────────────────────────────────────────────

export const RADIUS = {
    sm:     8,    // Chips, small badges
    md:     12,   // Inputs, inner cards
    lg:     16,   // Standard card corner
    xl:     20,   // Section cards, larger surfaces
    xxl:    24,   // Bottom sheets, modals
    full:   9999, // Pills, avatar circles
};

// Alias — many components import BORDER_RADIUS; keep both names in sync.
export const BORDER_RADIUS = RADIUS;

// ─────────────────────────────────────────────────────────────
// 5. SHADOWS
// ─────────────────────────────────────────────────────────────

export const SHADOWS = {
    small: Platform.OS === 'web'
        ? { boxShadow: '0px 1px 2px rgba(15,23,42,0.05)' }
        : { shadowColor: '#0F172A', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 2, elevation: 1 },

    medium: Platform.OS === 'web'
        ? { boxShadow: '0px 4px 12px rgba(15,23,42,0.1)' }
        : { shadowColor: '#0F172A', shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.12, shadowRadius: 8, elevation: 3 },

    large: Platform.OS === 'web'
        ? { boxShadow: '0px 8px 24px rgba(15,23,42,0.12)' }
        : { shadowColor: '#0F172A', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.15, shadowRadius: 12, elevation: 4 },
};

// ─────────────────────────────────────────────────────────────
// 6. GLASS (frosted surfaces — web only, use sparingly)
// backdrop-filter has no effect on Android/iOS without Expo blur.
// Only use GLASS on cards that sit over a gradient or image bg.
// ─────────────────────────────────────────────────────────────

export const GLASS = {
    light: {
        backgroundColor: 'rgba(255,255,255,0.72)',
        borderColor:     'rgba(255,255,255,0.9)',
        borderWidth: 1,
        ...(Platform.OS === 'web' ? { backdropFilter: 'blur(16px)', WebkitBackdropFilter: 'blur(16px)' } : {}),
    },
    dark: {
        backgroundColor: 'rgba(20,29,46,0.72)',
        borderColor:     'rgba(91,155,242,0.15)',
        borderWidth: 1,
        ...(Platform.OS === 'web' ? { backdropFilter: 'blur(16px)', WebkitBackdropFilter: 'blur(16px)' } : {}),
    },
    tinted: {
        backgroundColor: 'rgba(91,155,242,0.1)',
        borderColor:     'rgba(91,155,242,0.22)',
        borderWidth: 1,
    },
};

// ─────────────────────────────────────────────────────────────
// 7. MOTION
// ─────────────────────────────────────────────────────────────

export const MOTION = {
    pressOpacity: 0.92,
    spring:       { tension: 120, friction: 8 },
    duration:     { fast: 150, normal: 250, slow: 400 },
    easing: {
        enter:  Easing.out(Easing.cubic),
        exit:   Easing.in(Easing.quad),
        press:  Easing.out(Easing.quad),
        snappy: Easing.bezier(0.16, 1, 0.3, 1),
    },
};
