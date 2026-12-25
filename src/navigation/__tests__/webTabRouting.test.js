import { allowedWebTab, initialWebTab } from '../webTabRouting';

test('admin dashboard links resolve only for authenticated admin capabilities', () => {
    expect(initialWebTab('?tab=Admin', true)).toBe('Admin');
    expect(initialWebTab('?tab=Admin', false)).toBe('Today');
    expect(allowedWebTab('Admin', false)).toBe('Today');
});
test('normal tab links resolve and unknown destinations fall back safely', () => {
    expect(initialWebTab('?tab=Insights', false)).toBe('Insights');
    expect(initialWebTab('?tab=Subjects&debug=viewport', false)).toBe('Subjects');
    expect(initialWebTab('?tab=unknown', true)).toBe('Today');
    expect(initialWebTab('', true)).toBe('Today');
});

test.each(['false', 'true'])('admin has exactly one Circles tab with rollout %s', flag => {
    const previous = process.env.EXPO_PUBLIC_CIRCLES_ENABLED;
    try {
        process.env.EXPO_PUBLIC_CIRCLES_ENABLED = flag;
        jest.isolateModules(() => {
            const routing = require('../webTabRouting');
            expect(routing.webTabs(true)).toEqual(['Today', 'Subjects', 'Circles', 'Insights', 'Admin']);
            expect(routing.initialWebTab('?tab=Circles', true)).toBe('Circles');
            expect(routing.initialWebTab('?tab=Circles', false)).toBe(flag === 'true' ? 'Circles' : 'Today');
        });
    } finally {
        if (previous === undefined) delete process.env.EXPO_PUBLIC_CIRCLES_ENABLED;
        else process.env.EXPO_PUBLIC_CIRCLES_ENABLED = previous;
    }
});
