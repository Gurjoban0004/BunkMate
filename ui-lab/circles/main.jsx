import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import CirclePreview from '../../src/components/circles/CirclePreview';
import { Button, Note, Panel, Title } from '../../src/components/circles/CircleViews';
import TabScrollView from '../../src/components/common/TabScrollView';
import PaperScreenHeader from '../../src/components/common/PaperScreenHeader';
import PresenceTabBar from '../../src/components/ios/PresenceTabBar.web';
import { webTabs } from '../../src/navigation/webTabRouting';
import { applyTheme, PAPER } from '../../src/theme/theme';
import useWebViewport from '../../src/hooks/useWebViewport.web';
import { WEB_SHELL_STYLES } from '../../src/hooks/webShellStyles';

const notes = {
    Today: ['Thursday, 24 December', 'ADI at 09:00 · CN at 11:00'],
    Subjects: ['Your attendance', 'ADI · 82.4%    /    CN · 85%'],
    Insights: ['If you miss ADI', '28 of 36 periods attended · 77.8%'],
    Admin: ['Preview settings', 'Try the five-tab layout in light or dark mode. All data in this file is fictional.'],
};
function Preview() {
    useWebViewport();
    const [active, select] = useState('Circles');
    const [dark, setDark] = useState(false);
    applyTheme(dark ? 'dark' : 'light', 'editorial');
    return <main style={{ '--presence-background': PAPER.background, backgroundColor: PAPER.background, color: PAPER.ink }}>
        <SafeAreaProvider>
            {active === 'Circles' ? <CirclePreview /> : <TabScrollView style={{ flex: 1 }}>
                <PaperScreenHeader title={active} subtitle="Navigation preview · Sample only" />
                <div style={{ padding: 20 }}>
                    <Panel>
                        <Title>{notes[active][0]}</Title>
                        <Note>{notes[active][1]}</Note>
                        {active === 'Admin' && <Button onPress={() => setDark(!dark)}>Use {dark ? 'light' : 'dark'} mode</Button>}
                        <Button active onPress={() => select('Circles')}>Open Circles</Button>
                    </Panel>
                </div>
            </TabScrollView>}
            <PresenceTabBar tabs={webTabs(true)} activeTab={active} onSelect={select} />
        </SafeAreaProvider>
    </main>;
}
const style = document.createElement('style');
style.textContent = WEB_SHELL_STYLES;
document.head.appendChild(style);
createRoot(document.getElementById('root')).render(<Preview />);
