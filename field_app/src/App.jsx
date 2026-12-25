import React from 'react';
import { AppProvider, useApp } from './context/AppContext';
import Layout from './components/Layout';
import NewFarmModal from './components/NewFarmModal';
import DigitalIdModal from './components/DigitalIdModal';
import SettingsModal from './components/SettingsModal';
import HomeScreen from './screens/HomeScreen';
import ScanScreen from './screens/ScanScreen';
import EnrollScreen from './screens/EnrollScreen';
import HerdScreen from './screens/HerdScreen';

function ScreenRouter() {
  const { activeTab } = useApp();

  const renderScreen = () => {
    switch (activeTab) {
      case 'scan':
        return <ScanScreen />;
      case 'enroll':
        return <EnrollScreen />;
      case 'herd':
        return <HerdScreen />;
      case 'home':
      default:
        return <HomeScreen />;
    }
  };

  return (
    <div key={activeTab} className="animate-view-enter">
      {renderScreen()}
    </div>
  );
}

function AppSettings() {
  const { showSettingsModal } = useApp();
  return showSettingsModal ? <SettingsModal /> : null;
}

export default function App() {
  return (
    <AppProvider>
      <Layout>
        <ScreenRouter />
      </Layout>
      <NewFarmModal />
      <DigitalIdModal />
      <AppSettings />
    </AppProvider>
  );
}
