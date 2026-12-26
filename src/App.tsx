import { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { runAnalysisEngine } from './analysis/engine';
import { SAMPLE_DATASETS } from './data/sampleDatasets';
import { useDatasetAutoReanalysis } from './hooks/useDatasetAutoReanalysis';
import { DashboardEditor } from './pages/DashboardEditor';
import { DashboardGallery } from './pages/DashboardGallery';
import { DatasetGallery } from './pages/DatasetGallery';
import { FinancialIntelligence } from './pages/FinancialIntelligence';
import { LandingPage } from './pages/LandingPage';
import { TemplateGallery } from './pages/TemplateGallery';
import { UploadPage } from './pages/UploadPage';
import { bootstrapDemoWorkspace } from './store/store';
import { AppThemeProvider } from './components/theme/AppThemeContext';

export default function App() {
  useDatasetAutoReanalysis();

  useEffect(() => {
    void bootstrapDemoWorkspace(SAMPLE_DATASETS[0].build, runAnalysisEngine);
  }, []);

  return (
    <AppThemeProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/upload" element={<UploadPage />} />
          <Route path="/dashboard" element={<DashboardEditor />} />
          <Route path="/dashboard/:id" element={<DashboardEditor />} />
          <Route path="/financial-intelligence" element={<FinancialIntelligence />} />
          <Route path="/dashboards" element={<DashboardGallery />} />
          <Route path="/datasets" element={<DatasetGallery />} />
          <Route path="/templates" element={<TemplateGallery />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AppThemeProvider>
  );
}
