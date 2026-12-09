# Cookie-Banner Lie Detector

An end-to-end web privacy auditing and machine learning system that evaluates whether websites continue observable third-party tracking after a user clicks **"Reject All"** on a cookie consent banner.

---

## Why This Exists
Many websites present symmetric or asymmetric consent banners promising users control over tracking, yet continue firing third-party ad/analytics requests and setting persistent cookies even after explicit rejection. Instead of relying on static domain blocklists alone, **Cookie-Banner Lie Detector** measures live behavioral differences across isolated browser states to separate observed post-rejection compliance from asymmetric consent flows and persistent third-party tracking.

---

## Key Empirical Findings (40-Website Audit Corpus)
*Corpus scraped from a non-EU vantage point (India) in December 2026 across 40 news, tech, SaaS, and e-commerce domains (`ml-pipeline/raw_audits.json`).*

* **Upfront Consent Asymmetry:** Out of 40 major websites audited, only **4** exposed a matched upfront *Reject* button compared to **8** with an upfront *Accept* button (reflecting both asymmetric consent UIs and geo-dependent banner visibility).
* **Observed Post-Reject Tracking:** Three sites (`bbc.com`, `mashable.com`, `goal.com`) accepted a programmatic *Reject* click yet continued firing **11–28 known ad/analytics tracker domains** (`doubleclick.net`, `amazon-adsystem.com`, `scorecardresearch.com`, `adnxs.com`) and setting **15–42 third-party cookies**.
* **Observed Post-Reject Compliance:** Sites such as `ikea.com` dropped to **0** observed third-party trackers and **0** third-party cookies immediately after *Reject All* was clicked.
* **Bot-Block Isolation (`INCONCLUSIVE` Gate):** 7 WAF/bot-protected sites (`dailymail.co.uk`, `telegraph.co.uk`, `espncricinfo.com`, `ign.com`, `hm.com`, `zara.com`, `asos.com`) returned zero third-party network activity across all modes and were isolated as `INCONCLUSIVE` rather than misclassified as compliant.

---

## How It Works (3-Layer Architecture)

```text
┌─────────────────────────────────────────────────────────────────────────┐
│ 1. Multi-Context Browser Telemetry (Node.js + Playwright)               │
│    Spawns 3 isolated headless Chromium contexts per URL:                │
│    • Pre-Consent Baseline  • Reject Mode  • Accept Mode                 │
│    Captures cookies (1P/3P, >30d, >365d), localStorage & tracker hosts  │
└───────────────────────────────────┬─────────────────────────────────────┘
                                    │
                                    ▼
┌─────────────────────────────────────────────────────────────────────────┐
│ 2. ML & Ablation Pipeline (Python, Pandas, Scikit-learn)                │
│    • Isolates bot-blocked shells into an INCONCLUSIVE quality gate      │
│    • Engineers 16 cross-state delta & ratio features                    │
│    • 5-Fold Stratified CV across 4 classifiers + Isolation Forest       │
│    • Repeated 5-Fold Label Circularity & Ablation Audit                 │
└───────────────────────────────────┬─────────────────────────────────────┘
                                    │
                                    ▼
┌─────────────────────────────────────────────────────────────────────────┐
│ 3. SSRF-Guarded API & Evidence Dashboard (Express + React + Tailwind)   │
│    • Validates public DNS/IPs before navigation (blocks local/private)  │
│    • Pipes live scrape JSON to predict.py via child_process             │
│    • Displays observed evidence separately from ML risk scores          │
└─────────────────────────────────────────────────────────────────────────┘
```

### Live Audit Verdict Tiers
* **Low / Compliant Post-Reject Tracking (`Score < 40`):** Minimal or zero third-party tracker domains and cookies observed after the Reject phase.
* **Moderate Third-Party Tracking (`Score 40–64`):** Some third-party tracking activity observed without an explicit upfront Reject interaction.
* **Potential Consent Violation (`Reject Clicked` + `>=2` Trackers/3P Cookies, or `Score >= 65`):** Significant third-party ad/analytics requests or persistent cookies observed after rejection.
* **Inconclusive (`0` 3P Requests Across All Modes):** Headless browser blocked by WAF/bot protection; excluded from violation scoring.

*(An unsupervised **Isolation Forest** with `contamination=0.25` runs in parallel to flag statistical high-traffic outliers independently of compliance labels.)*

---

## Model Evaluation & Label Circularity Audit

### 1. 5-Fold Stratified Cross-Validation (33 Active Websites)
| Model | CV Accuracy | CV F1 Score | CV ROC-AUC |
| :--- | :---: | :---: | :---: |
| **Random Forest** *(Selected)* | **0.905** | **0.921** | **0.950** |
| Gradient Boosting | 0.871 | 0.905 | 0.950 |
| Logistic Regression | 0.871 | 0.893 | 0.917 |
| SVM (RBF Kernel) | 0.814 | 0.836 | 0.867 |

### 2. Label Circularity & Ablation Audit (`10 × 5` Repeated Stratified CV)
Because heuristic training labels are derived from post-reject tracker and third-party cookie thresholds, `train_detector.ipynb` includes a Repeated 5-Fold CV (`10 × 5` folds) ablation experiment comparing a deterministic 1-rule baseline, the full 16-feature Random Forest, and an ablated Random Forest trained **without** label-defining features (`reject_clicked`, `rej_trackers`, `rej_3p_cookies`):

| Experiment | Features Used | Mean F1 | Mean ROC-AUC |
| :--- | :--- | :---: | :---: |
| 1-Rule Baseline (`rej_trackers >= 5`) | Deterministic threshold | 0.921 | N/A |
| Random Forest (Full Model) | All 16 telemetry features | 0.921 | 0.950 |
| Ablated Random Forest | 13 indirect delta/storage features | 0.889 | 0.935 |

*Transparency Note:* The full Random Forest closely approximates the deterministic labeling boundary, while the ablated model demonstrates how much independent behavioral signal remains in cross-state deltas, cookie lifetimes, and `localStorage` counts alone.

---

## Sample Live Audit API Output

```bash
curl -X POST http://localhost:5001/api/audit \
  -H "Content-Type: application/json" \
  -d '{"url": "[https://www.bbc.com](https://www.bbc.com)"}'
```

```json
{
  "prediction": {
    "status": "VIOLATION",
    "verdict": "Potential Consent Violation (Trackers Active Post-Reject)",
    "riskScore": 100.0,
    "anomalyFlag": true,
    "modelName": "Random Forest",
    "evidenceSummary": "Observed 11 known ad/analytics tracker domain(s) and 19 third-party cookie(s) after the Reject phase (Reject button matched: /reject/i)."
  },
  "auditMetadata": {
    "vantagePoint": "Non-EU / Local Client IP",
    "observationWindowMs": 3500,
    "engine": "Playwright Chromium Dual-Context"
  }
}
```

---

## Project Structure

```text
cookie-banner-lie-detector/
├── backend/
│   ├── auditor.js            # 3-context Playwright scraper & cookie/tracker collector
│   ├── scrapeDataset.js      # Batch crawler for the 40-site corpus
│   ├── server.js             # Express API with DNS/IP SSRF guard & Python bridge
│   └── package.json
├── ml-pipeline/
│   ├── raw_audits.json       # Scraped telemetry across 40 websites
│   ├── train_detector.ipynb  # EDA, feature engineering, CV benchmark & ablation audit
│   ├── predict.py            # Inference CLI returning verdict, risk score & evidence
│   └── model_bundle.joblib   # Serialized Random Forest, Isolation Forest & benchmarks
└── frontend/
    ├── index.html
    ├── vite.config.js
    └── src/
        └── App.jsx           # Evidence-first React + Tailwind CSS dashboard
```

---

## Running Locally
*Tested on Node.js v20+ and Python 3.11+.*

### 1. Set Up the Python ML Environment
```bash
cd ml-pipeline
python3 -m venv venv
source venv/bin/activate
pip install pandas numpy scikit-learn matplotlib seaborn joblib jupyter
```
*(Optional: To re-scrape the 40-site corpus and retrain `model_bundle.joblib`, run `node backend/scrapeDataset.js` and execute all cells in `ml-pipeline/train_detector.ipynb`.)*

### 2. Start the Backend Server (`http://localhost:5001`)
```bash
cd backend
npm install
npx playwright install chromium
node server.js
```

### 3. Start the Frontend Dashboard (`http://localhost:5173`)
```bash
cd frontend
npm install
npm run dev
```

---

## Limitations & Future Work
* **Sample Size & Heuristic Labels:** Trained on 33 active domains using rule-derived compliance labels; v2 will incorporate TCF v2.2 (`__tcfapi`) consent-string verification, Google Consent Mode (`gcs=`) inspection, and human-annotated request logs.
* **Geographic Vantage Point:** Audited from a single non-EU IP vantage point; future iterations will run multi-region EU/UK/US audits with matched locales.
* **Consent Interaction Depth & Observation Window:** Uses regex-based banner matching and a 3.5-second post-click window; upgrading to DuckDuckGo `autoconsent`, multi-step preference modals, post-reject page reloads, and 10–15s observation windows will capture delayed ad auctions.
* **Tracker Detection & SSRF Hardening:** Uses a curated list of major ad/analytics domains (missing CNAME-cloaked trackers) and pre-navigation DNS/IP validation (which does not intercept mid-session HTTP redirects to internal IPs).

---

## Ethics & Legal Disclaimer
This tool audits publicly accessible web pages solely to measure client-side network requests and browser storage. Automated telemetry observations reflect technical behavior under specific browser and geographic conditions and do not constitute formal legal determinations under GDPR, CCPA, or ePrivacy regulations.

---

## Collaborators
* **[Manmeet Kaur](https://github.com/I-Manmeet)**
* **[Jaismeen Kaur](https://github.com/jaismeen-sidhubrar)**
