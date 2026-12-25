# Dyzora — Browser-Based Dashboard Studio

Dyzora is a web application that turns raw data files into polished, interactive analytics dashboards in seconds. Upload a **CSV, Excel, or JSON** file and the built-in analysis engine profiles every column, computes statistics, detects data quality issues, and automatically generates KPI cards, charts, and written insights — all presented in a dark-blue themed workspace that you can edit, filter, rearrange, and export.

Files are parsed and analyzed in your browser, and no Dyzora backend or account is required. The optional Financial Intelligence feature can send aggregate-only metrics directly to Sarvam AI after you provide a key and explicitly consent.

---

## What the Website Can Do

### 1. Upload Data (Upload Page)
- Drag-and-drop or browse to upload **CSV**, **Excel (.xlsx / .xls)**, or **JSON** files
- **Streaming CSV parsing** — large files are read in chunks (~50K rows per chunk) with a live progress indicator, so the page never freezes
- **Multi-file upload with merge** — select several files and combine them into a single dataset
- Instant schema preview: column names, row count, and detected column types
- Keeps a smart sample of up to **5,000 rows** for analysis (full row count is still reported) and a 50-row preview table

### 2. Automatic Analysis (The Analysis Engine)
When a dataset is uploaded, a multi-stage analysis pipeline runs on it:

| Stage | What it does |
|---|---|
| Profile | Examines every column — type detection (numeric, categorical, date, boolean, ID, year, geographic), uniqueness, missing values |
| Classify | Groups columns into *measures*, *dimensions*, *date columns*, and more |
| Data Quality | Flags missing values, duplicates, and suspicious columns |
| Statistics | Mean, median, standard deviation, min/max, quartiles for every numeric measure |
| Correlations | Pearson correlation matrix between measures |
| Distributions | Frequency breakdowns for categories, geography, and booleans |
| Time Series | Auto-granularity (day/month/year) trend aggregation when dates exist |
| Segments | Top-category aggregations (e.g., sales by region) |

For very large datasets, analysis runs on a uniform sample of up to **3,000 rows** to stay fast.

### 3. Auto-Generated Dashboards
From the analysis, the app instantly builds a complete dashboard:
- **KPI cards** — headline numbers like totals, averages, and record counts
- **Bar charts** — category vs. numeric comparisons
- **Line & area charts** — trends over time
- **Pie / donut charts** — share distribution
- **Stacked bar charts** — two metrics broken down by category
- **Scatter plots** — correlation between two numeric columns
- **Data table** — a preview of the actual rows

The chart selector rotates through different column combinations so charts don't repeat the same story, and each chart gets its own color from a curated palette.

### 4. Written Insights & Recommendations
Alongside the charts, the engine generates:
- **Insights** — plain-language observations (strong correlations, outliers, dominant categories, geographic concentration, quality warnings)
- **Recommendations** — suggested next steps based on the findings
- **Analytical questions** — follow-up questions worth exploring with the data

### 5. Dashboard Editor
Open any dashboard to customize it:
- **Inline title editing** — click the title to rename
- **Edit any chart** — change its type, X/Y axes, metrics, and color theme
- **Add / remove charts** — build the layout you want
- **Drag-and-drop grid** — rearrange and resize widgets freely
- **Filter panel (slicers)** — checkbox dropdowns for categorical columns plus a date-range picker; every chart recomputes live against the filtered data
- **Fullscreen mode** — present the dashboard without distractions

### 6. Export
- **PNG** — a screenshot of the full dashboard
- **PDF report** — a multi-page, dataset-specific report generated from the same analysis result: summary, data quality, statistics, correlations, all charts, insights, and recommendations. Sections that don't apply to your data are skipped automatically.

### 7. Libraries for Your Work
- **Dashboard Gallery** — all saved dashboards as cards, with chart counts and creation dates
- **Dataset Gallery** — every uploaded dataset, ready to re-analyze
- **Template Gallery** — save any dashboard as a reusable template, apply it to new datasets, and track usage counts
- **Sidebar** — recent dashboards with inline rename and delete

### 8. Design
- Unified **dark blue palette** — no light sections anywhere
- Glassmorphism cards with backdrop blur and animated gradient background orbs
- Inter font with JetBrains Mono for numbers
- Smooth fade/slide transitions, hover states, and 8px spacing system
- Fully responsive from mobile to desktop

### 9. Financial Intelligence (Optional)
- Map date, expense/income, and category columns to calculate spending, cash flow, monthly totals, and unusual aggregate patterns locally
- View financial KPI cards and monthly/category charts before requesting any AI analysis
- Configure the shared Sarvam API key with `VITE_SARVAM_API_KEY`; users must explicitly consent before anonymized category totals, monthly aggregates, and aggregate counts are sent to Sarvam 105B
- AI-generated spending insights, cautious unusual-pattern explanations, savings recommendations, and monthly summaries
- The Vite key is included in the public browser bundle and can be extracted by anyone with access to the deployed app
- Browser-origin/CORS restrictions may prevent direct API calls. This frontend-only integration does not use a proxy and cannot bypass a CORS restriction

---

## How It Works (End-to-End Flow)

1. **Upload** — Drop a file on the upload page. It's parsed in the browser (streamed if CSV), column types are detected, and a schema preview is shown.
2. **Analyze** — The analysis engine profiles the data and computes statistics, correlations, distributions, and time series.
3. **Generate** — KPI cards and charts are selected automatically from the analysis, plus written insights, recommendations, and suggested questions. The optional Financial Intelligence page calculates finance metrics locally and only calls Sarvam after explicit consent.
4. **Edit & Filter** — Rearrange the grid, edit charts, add new ones, and slice the data with filters — everything recomputes instantly.
5. **Export & Save** — Download a PNG or a multi-page PDF report. Dashboards, datasets, and templates are all saved automatically in your browser.

---

## Tech Stack

| Category | Technology |
|---|---|
| Framework | React 19 with Vite 8 |
| Routing | React Router 7 |
| State Management | Zustand 5, persisted to IndexedDB via idb-keyval |
| Charts | Recharts 3 |
| Dashboard Grid | react-grid-layout 2 |
| File Parsing | PapaParse (streaming CSV), xlsx (Excel) |
| File Upload | react-dropzone 15 |
| Export | html2canvas (PNG), jsPDF (PDF) |
| Animations | Framer Motion |
| Icons | lucide-react |
| Dates | date-fns |

---

## Project Structure

```
src/
├── App.jsx                        # Routes: /, /upload, /dashboard, /dashboards, /templates, /datasets
├── main.jsx                       # Entry point
├── index.css                      # Design tokens, global styles, animations
├── pages/
│   ├── LandingPage.jsx            # Welcome / home screen
│   ├── UploadPage.jsx             # File upload + schema preview
│   ├── DashboardEditor.jsx        # Main editing canvas
│   ├── FinancialIntelligence.tsx  # Local finance metrics + opt-in Sarvam insights
│   ├── DashboardGallery.jsx       # All saved dashboards
│   ├── DatasetGallery.jsx         # All uploaded datasets
│   └── TemplateGallery.jsx        # Saved templates
├── analysis/                      # The analysis engine (single source of truth)
│   ├── engine.js                  # Full pipeline: data → profile → stats → KPIs → charts → insights
│   ├── profiler.js                # Column profiling & role classification
│   ├── dataQuality.js             # Quality checks (missing values, duplicates)
│   ├── statistics.js              # Stats, correlations, aggregations, time series
│   ├── kpiGenerator.js            # KPI card generation
│   ├── chartSelector.js           # Picks the best charts for the data
│   ├── insightGenerator.js        # Written insights
│   └── recommendationGenerator.js # Recommendations + analytical questions
├── components/
│   ├── layout/
│   │   ├── AppShell.jsx           # Sidebar + header + content wrapper
│   │   ├── Sidebar.jsx            # Navigation + dashboard list
│   │   └── Header.jsx             # Page title, search, actions
│   ├── charts/
│   │   └── ChartWidget.jsx        # Renders every chart type and KPI card
│   └── dashboard/
│       ├── DashboardGrid.jsx      # Drag-and-drop grid
│       ├── SlicerPanel.jsx        # Filters + date range
│       └── ChartEditorModal.jsx   # Chart configuration panel
├── data/
│   └── dataParser.js              # Streaming CSV / Excel / JSON parsing + merging
├── report/
│   └── reportGenerator.js         # Multi-page PDF report from the analysis result
├── store/
│   └── store.js                   # Zustand stores (datasets, dashboards, templates)
├── finance/
│   ├── financialMetrics.ts        # Local financial aggregation and anonymized payload
│   └── sarvamClient.ts            # Direct Sarvam Chat Completions client
└── utils/
    ├── widgetSuggester.ts         # Chart suggestion helpers
    ├── chartDataProcessor.js      # Live filtering & recomputation of chart data
    ├── dataParser.js              # Column type detection helpers
    └── reportGenerator.js         # Earlier report generator
```

---

## Getting Started

```bash
# Install dependencies
npm install

# Start the dev server
npm run dev

# Build for production
npm run build

# Preview the production build
npm run preview
```

The core app does not require environment variables or a backend. To enable Sarvam Financial Intelligence without an `.env` file, provide `VITE_SARVAM_API_KEY` in the environment used to start Vite or in your frontend deployment's build environment. The app calls Sarvam directly from the browser; it does not use a backend, serverless function, or proxy.

**Security warning:** Vite embeds every `VITE_` variable in the public browser bundle. Anyone who can access a deployed application can extract and use this shared Sarvam key. This frontend-only configuration does not protect the key. Deploy it only if you accept that exposure, and use provider-side usage restrictions and monitoring. Never put a real key in source code or commit it to the repository.

---

## Data Storage & Privacy

All data lives in **your browser's IndexedDB** via Zustand's persist middleware, across three stores:

| Store | Contents |
|---|---|
| `dyzora-datasets` | Uploaded datasets (schema, sample of up to 5,000 rows, 50-row preview, analysis results) |
| `dyzora-dashboards` | Saved dashboards (charts, layout, filters, analysis snapshot) |
| `dyzora-templates` | Reusable dashboard templates |

Uploaded files, transaction rows, and financial calculations remain in your browser. Financial Intelligence sends only aggregate numeric metrics (overall totals, up to six recent monthly totals, counts, anonymized category IDs, and aggregate spending spikes) directly to Sarvam after a per-report consent checkbox is selected. It does not send transaction rows, file contents, dataset/column names, or category labels. Review Sarvam's terms and privacy practices before opting in.

The Sarvam key is configured with `VITE_SARVAM_API_KEY`, not entered by each user or persisted by Dyzora. It is exposed in the deployed browser bundle as described above. Direct browser calls may also be blocked by CORS; Dyzora reports that restriction rather than routing requests through a proxy.
