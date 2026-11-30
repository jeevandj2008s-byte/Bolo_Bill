import { useEffect } from 'react';
import { ConfirmationSheet } from './components/ConfirmationSheet';
import { HomeView } from './components/HomeView';
import { LedgerView } from './components/LedgerView';
import { MicDock } from './components/MicDock';
import { TestPanelView } from './components/TestPanelView';
import { TopBar } from './components/TopBar';
import { useVoiceRecorder } from './hooks/useVoiceRecorder';
import { useBoloStore } from './store/useBoloStore';

export default function App() {
  const activeTab = useBoloStore((s) => s.activeTab);
  const setTab = useBoloStore((s) => s.setTab);
  const setOnline = useBoloStore((s) => s.setOnline);
  const fetchInitialData = useBoloStore((s) => s.fetchInitialData);
  const { startListening } = useVoiceRecorder();

  useEffect(() => {
    fetchInitialData();

    const handleOnline = () => setOnline(true);
    const handleOffline = () => setOnline(false);
    const handlePopState = () => {
      setTab(window.location.pathname === '/test' ? 'test' : 'home');
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('popstate', handlePopState);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('popstate', handlePopState);
    };
  }, [fetchInitialData, setOnline, setTab]);

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-slate-900 flex flex-col">
      <TopBar onQuickMic={startListening} />

      <main className="flex-1">
        {activeTab === 'home' && <HomeView />}
        {activeTab === 'ledger' && <LedgerView onVoiceSearchTap={startListening} />}
        {activeTab === 'test' && <TestPanelView />}
      </main>

      <ConfirmationSheet />
      <MicDock onMicTap={startListening} />
    </div>
  );
}
