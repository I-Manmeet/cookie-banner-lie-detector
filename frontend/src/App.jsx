import { useState, useEffect, useMemo } from 'react';
import axios from 'axios';
import { Search, CheckCircle2, AlertCircle, HelpCircle, ArrowUpRight, Shield, Loader2, Info } from 'lucide-react';

const API_BASE = 'http://localhost:5001/api';

const SAMPLE_SITES = [
  { label: 'bbc.com', url: 'https://www.bbc.com' },
  { label: 'ikea.com', url: 'https://www.ikea.com' },
  { label: 'theguardian.com', url: 'https://www.theguardian.com' },
  { label: 'washingtonpost.com', url: 'https://www.washingtonpost.com' }
];

export default function App() {
  const [urlInput, setUrlInput] = useState('https://www.bbc.com');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [liveResult, setLiveResult] = useState(null);
  const [dashboardData, setDashboardData] = useState(null);
  const [filterTab, setFilterTab] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    axios.get(`${API_BASE}/dashboard`)
      .then(res => setDashboardData(res.data))
      .catch(() => console.error('Could not load dashboard data'));
  }, []);

  const runAuditForUrl = async (target) => {
    const cleanUrl = target.trim();
    if (!cleanUrl) return;
    setUrlInput(cleanUrl);
    setLoading(true);
    setError('');
    setLiveResult(null);

    try {
      const res = await axios.post(`${API_BASE}/audit`, { url: cleanUrl });
      setLiveResult(res.data);
    } catch (err) {
      setError(err.response?.data?.error || 'Could not complete audit. Check backend terminal.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    runAuditForUrl(urlInput);
  };

  const filteredSites = useMemo(() => {
    if (!dashboardData?.auditedDataset) return [];
    return dashboardData.auditedDataset.filter((site) => {
      const matchesSearch = site.url.toLowerCase().includes(searchQuery.toLowerCase());
      if (!matchesSearch) return false;
      if (filterTab === 'DECEPTIVE') return site.is_deceptive === 1;
      if (filterTab === 'REJECT_LIARS') return site.reject_clicked === 1 && site.is_deceptive === 1;
      if (filterTab === 'COMPLIANT') return site.is_deceptive === 0 && site.is_blocked === 0;
      if (filterTab === 'BLOCKED') return site.is_blocked === 1;
      return true;
    });
  }, [dashboardData, filterTab, searchQuery]);

  const maxTrackers = useMemo(() => {
    if (!liveResult) return 1;
    return Math.max(
      1,
      liveResult.telemetry.preConsent.knownTrackerDomainsCount,
      liveResult.telemetry.rejectRun.knownTrackerDomainsCount,
      liveResult.telemetry.acceptRun.knownTrackerDomainsCount
    );
  }, [liveResult]);

  return (
    <div style={{ fontFamily: "'Inter', sans-serif" }} className="min-h-screen bg-[#F7F6F2] text-stone-800">
      <header className="max-w-5xl mx-auto px-6 pt-8 pb-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-emerald-800 text-white flex items-center justify-center">
            <Shield className="w-4 h-4" />
          </div>
          <div>
            <span className="font-semibold text-base tracking-tight text-stone-900">
              Cookie-Banner Lie Detector
            </span>
            <span className="ml-2 text-xs text-stone-400">v1.1 · Evidence-First Telemetry</span>
          </div>
        </div>

        {dashboardData && (
          <div className="text-xs text-stone-500 bg-white/80 px-3.5 py-1.5 rounded-full border border-stone-200/80">
            Classifier: <span className="font-medium text-stone-800">{dashboardData.modelName}</span> · 0.921 F1
          </div>
        )}
      </header>

      <main className="max-w-5xl mx-auto px-6 py-6 space-y-10">
        {/* Search Card */}
        <section className="bg-white rounded-3xl p-8 border border-stone-200/70 shadow-sm space-y-6">
          <div className="max-w-2xl space-y-2">
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-stone-900">
              Audit post-rejection tracker &amp; cookie behavior
            </h1>
            <p className="text-sm text-stone-500 leading-relaxed">
              Spawns three isolated Chromium contexts (Pre-Consent, Reject, Accept) to compare observed third-party trackers and cookies against stated banner choices.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-stone-400 absolute left-4 top-3.5" />
              <input
                type="text"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="https://www.bbc.com"
                className="w-full pl-11 pr-4 py-3 bg-[#F7F6F2] rounded-2xl border border-stone-200 text-sm text-stone-900 focus:outline-none focus:bg-white focus:border-emerald-700 transition"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="px-6 py-3 bg-stone-900 hover:bg-stone-800 disabled:bg-stone-400 text-white font-medium text-sm rounded-2xl flex items-center justify-center gap-2 transition cursor-pointer shrink-0"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              {loading ? 'Running 3 contexts...' : 'Audit website'}
            </button>
          </form>

          <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-stone-500">
            <div className="flex flex-wrap items-center gap-2">
              <span>Examples:</span>
              {SAMPLE_SITES.map((site) => (
                <button
                  key={site.label}
                  type="button"
                  disabled={loading}
                  onClick={() => runAuditForUrl(site.url)}
                  className="px-3 py-1.5 rounded-full bg-[#F7F6F2] hover:bg-stone-200/70 text-stone-700 transition cursor-pointer"
                >
                  {site.label}
                </button>
              ))}
            </div>
            <span className="text-[11px] text-stone-400 flex items-center gap-1">
              <Info className="w-3.5 h-3.5" /> Banner visibility depends on client IP region
            </span>
          </div>

          {error && (
            <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-sm">
              {error}
            </div>
          )}
        </section>

        {/* Live Audit Dossier */}
        {liveResult && (
          <section className="bg-white rounded-3xl p-8 border border-stone-200/70 shadow-sm space-y-8">
            <div className="flex flex-wrap items-start justify-between gap-4 pb-6 border-b border-stone-100">
              <div className="flex items-start gap-3.5 max-w-2xl">
                {liveResult.prediction.status === 'INCONCLUSIVE' ? (
                  <div className="p-2.5 rounded-2xl bg-stone-100 text-stone-600 mt-0.5">
                    <HelpCircle className="w-6 h-6" />
                  </div>
                ) : liveResult.prediction.riskScore >= 50 ? (
                  <div className="p-2.5 rounded-2xl bg-rose-50 text-rose-700 mt-0.5">
                    <AlertCircle className="w-6 h-6" />
                  </div>
                ) : (
                  <div className="p-2.5 rounded-2xl bg-emerald-50 text-emerald-700 mt-0.5">
                    <CheckCircle2 className="w-6 h-6" />
                  </div>
                )}
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-stone-400 mb-1">
                    <span>{liveResult.telemetry.url}</span>
                    <span>•</span>
                    <span>Vantage: {liveResult.auditMetadata?.vantagePoint}</span>
                  </div>
                  <h2 className="text-xl font-semibold text-stone-900">
                    {liveResult.prediction.verdict}
                  </h2>
                  <p className="text-sm text-stone-600 mt-1.5 leading-relaxed">
                    <span className="font-medium text-stone-800">Observed Evidence: </span>
                    {liveResult.prediction.evidenceSummary}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3">
                {liveResult.prediction.anomalyFlag && (
                  <span className="px-3 py-1.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200/80 text-xs font-medium">
                    High-traffic outlier
                  </span>
                )}
                <div className="px-4 py-2.5 rounded-2xl bg-[#F7F6F2] text-right">
                  <div className="text-[11px] text-stone-500">ML Violation Risk Score</div>
                  <div className="text-xl font-semibold text-stone-900">
                    {liveResult.prediction.status === 'INCONCLUSIVE' ? 'N/A' : `${liveResult.prediction.riskScore} / 100`}
                  </div>
                </div>
              </div>
            </div>

            {/* 3-State Browser Telemetry */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {[
                {
                  title: '1. Pre-Consent Load',
                  subtitle: 'Initial baseline (no banner click)',
                  data: liveResult.telemetry.preConsent
                },
                {
                  title: '2. Reject Phase',
                  subtitle: liveResult.telemetry.rejectRun.bannerFoundAndClicked
                    ? `Matched selector: ${liveResult.telemetry.rejectRun.matchedPattern}`
                    : 'No upfront Reject button matched',
                  data: liveResult.telemetry.rejectRun,
                  highlight: true
                },
                {
                  title: '3. Accept Phase',
                  subtitle: liveResult.telemetry.acceptRun.bannerFoundAndClicked
                    ? `Matched selector: ${liveResult.telemetry.acceptRun.matchedPattern}`
                    : 'No upfront Accept button matched',
                  data: liveResult.telemetry.acceptRun
                }
              ].map((col) => {
                const widthPct = Math.round((col.data.knownTrackerDomainsCount / maxTrackers) * 100);
                return (
                  <div
                    key={col.title}
                    className={`rounded-2xl p-5 space-y-4 border ${
                      col.highlight ? 'bg-[#F7F6F2]/90 border-stone-300/80' : 'bg-[#F7F6F2]/50 border-stone-200/60'
                    }`}
                  >
                    <div>
                      <h3 className="font-medium text-sm text-stone-900">{col.title}</h3>
                      <p className="text-xs text-stone-400 mt-0.5 truncate" title={col.subtitle}>
                        {col.subtitle}
                      </p>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex justify-between text-xs">
                        <span className="text-stone-500">Observed tracker domains</span>
                        <span className="font-semibold text-stone-900">{col.data.knownTrackerDomainsCount}</span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-stone-200/80 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${
                            col.highlight && col.data.knownTrackerDomainsCount > 0 ? 'bg-rose-600' : 'bg-emerald-700'
                          }`}
                          style={{ width: `${widthPct}%` }}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2 pt-1">
                      <div className="bg-white rounded-xl p-2.5 border border-stone-200/50">
                        <div className="text-[11px] text-stone-400">3P cookies</div>
                        <div className="text-sm font-semibold text-stone-800 mt-0.5">{col.data.thirdPartyCookieCount}</div>
                      </div>
                      <div className="bg-white rounded-xl p-2.5 border border-stone-200/50">
                        <div className="text-[11px] text-stone-400">All cookies</div>
                        <div className="text-sm font-semibold text-stone-800 mt-0.5">{col.data.totalCookies}</div>
                      </div>
                      <div className="bg-white rounded-xl p-2.5 border border-stone-200/50">
                        <div className="text-[11px] text-stone-400">3P requests</div>
                        <div className="text-sm font-semibold text-stone-800 mt-0.5">{col.data.totalThirdPartyRequests}</div>
                      </div>
                    </div>

                    {col.data.knownTrackerDomains?.length > 0 ? (
                      <div className="pt-1">
                        <div className="text-[11px] text-stone-400 mb-1.5">Intercepted tracker hosts</div>
                        <div className="flex flex-wrap gap-1.5">
                          {col.data.knownTrackerDomains.slice(0, 5).map((dom) => (
                            <span
                              key={dom}
                              className="text-[11px] px-2.5 py-0.5 rounded-full bg-white border border-stone-200 text-stone-600"
                            >
                              {dom}
                            </span>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <p className="text-xs text-stone-400 pt-1">No known trackers intercepted</p>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Research Benchmarks & Corpus */}
        {dashboardData && (
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-5 space-y-6">
              <div className="bg-white rounded-3xl p-6 border border-stone-200/70 shadow-sm space-y-4">
                <div>
                  <h2 className="font-semibold text-base text-stone-900">5-Fold CV Model Benchmark</h2>
                  <p className="text-xs text-stone-500 mt-0.5">
                    33 active sites (7 bot-blocked sites isolated)
                  </p>
                </div>

                <div className="space-y-2">
                  {dashboardData.benchmarkTable.map((row, idx) => (
                    <div
                      key={row.Model}
                      className={`p-3 rounded-2xl border ${
                        idx === 0 ? 'bg-emerald-50/60 border-emerald-200/80' : 'bg-[#F7F6F2]/70 border-stone-200/50'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="font-medium text-sm text-stone-900">{row.Model}</span>
                        {idx === 0 && (
                          <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-emerald-800 text-white">
                            Selected
                          </span>
                        )}
                      </div>
                      <div className="flex justify-between text-xs text-stone-500">
                        <span>Acc: <strong className="text-stone-700">{row['CV Accuracy']}</strong></span>
                        <span>F1: <strong className="text-stone-700">{row['CV F1 Score']}</strong></span>
                        <span>AUC: <strong className="text-stone-700">{row['CV ROC-AUC']}</strong></span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {dashboardData.ablationTable?.length > 0 && (
                <div className="bg-white rounded-3xl p-6 border border-stone-200/70 shadow-sm space-y-3">
                  <div>
                    <h2 className="font-semibold text-sm text-stone-900">Label Circularity &amp; Ablation Audit</h2>
                    <p className="text-xs text-stone-500 mt-0.5">
                      Repeated 5-fold CV testing baseline vs. feature-ablated RF
                    </p>
                  </div>
                  <div className="space-y-2">
                    {dashboardData.ablationTable.map((item) => (
                      <div key={item.Experiment} className="p-3 rounded-2xl bg-[#F7F6F2]/80 border border-stone-200/50 text-xs">
                        <div className="font-medium text-stone-800">{item.Experiment}</div>
                        <div className="text-stone-500 mt-1 flex justify-between">
                          <span>F1: <strong className="text-stone-700">{item['Mean F1']}</strong> ({item['95% CI']})</span>
                          <span>AUC: <strong className="text-stone-700">{item['Mean ROC-AUC']}</strong></span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="lg:col-span-7 bg-white rounded-3xl p-6 border border-stone-200/70 shadow-sm space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-semibold text-base text-stone-900">Audited Website Corpus (40 Sites)</h2>
                  <p className="text-xs text-stone-500 mt-0.5">Click any row to run a fresh live audit</p>
                </div>

                <div className="flex flex-wrap gap-1.5 text-xs">
                  {[
                    { id: 'ALL', label: 'All (40)' },
                    { id: 'DECEPTIVE', label: 'Flagged (20)' },
                    { id: 'REJECT_LIARS', label: 'Ignored Reject (3)' },
                    { id: 'COMPLIANT', label: 'Compliant (13)' },
                    { id: 'BLOCKED', label: 'Blocked (7)' }
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      onClick={() => setFilterTab(tab.id)}
                      className={`px-3 py-1.5 rounded-full transition cursor-pointer ${
                        filterTab === tab.id
                          ? 'bg-stone-900 text-white font-medium'
                          : 'bg-[#F7F6F2] text-stone-600 hover:bg-stone-200/70'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search domains..."
                className="w-full px-4 py-2.5 text-xs bg-[#F7F6F2] rounded-xl border border-stone-200 text-stone-800 placeholder:text-stone-400 focus:outline-none focus:bg-white focus:border-stone-400"
              />

              <div className="max-h-[420px] overflow-y-auto rounded-2xl border border-stone-100">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 bg-[#F7F6F2] text-stone-500 font-medium">
                    <tr>
                      <th className="py-3 px-4">Website</th>
                      <th className="py-3 px-2.5">Reject btn</th>
                      <th className="py-3 px-2.5">Trackers</th>
                      <th className="py-3 px-2.5">3P cookies</th>
                      <th className="py-3 px-3">Assessment</th>
                      <th className="py-3 px-2.5"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {filteredSites.map((site) => (
                      <tr
                        key={site.url}
                        onClick={() => runAuditForUrl(site.url)}
                        className="hover:bg-[#F7F6F2]/80 cursor-pointer transition-colors group"
                      >
                        <td className="py-3 px-4 font-medium text-stone-800">
                          {site.url.replace('https://www.', '').replace('https://', '')}
                        </td>
                        <td className="py-3 px-2.5 text-stone-600">
                          {site.reject_clicked ? 'Matched' : 'None'}
                        </td>
                        <td className="py-3 px-2.5 text-stone-700 font-medium">
                          {site.rej_trackers}
                        </td>
                        <td className="py-3 px-2.5 text-stone-600">
                          {site.rej_3p_cookies}
                        </td>
                        <td className="py-3 px-3">
                          {site.is_blocked ? (
                            <span className="px-2.5 py-1 rounded-full text-[11px] bg-stone-100 text-stone-500">
                              Inconclusive
                            </span>
                          ) : site.is_deceptive ? (
                            <span className="px-2.5 py-1 rounded-full text-[11px] bg-rose-50 text-rose-700 font-medium">
                              High Risk
                            </span>
                          ) : (
                            <span className="px-2.5 py-1 rounded-full text-[11px] bg-emerald-50 text-emerald-700 font-medium">
                              Compliant
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-2.5 text-right">
                          <ArrowUpRight className="w-3.5 h-3.5 text-stone-300 group-hover:text-stone-700 inline transition" />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
