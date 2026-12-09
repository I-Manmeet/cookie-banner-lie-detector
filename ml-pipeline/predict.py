import sys
import json
import os
import joblib
import pandas as pd

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
BUNDLE_PATH = os.path.join(BASE_DIR, "model_bundle.joblib")
bundle = joblib.load(BUNDLE_PATH)

def get_dashboard_data():
    return {
        "modelName": bundle["model_name"],
        "benchmarkTable": bundle["benchmark_table"],
        "ablationTable": bundle.get("ablation_table", []),
        "auditedDataset": bundle["audited_dataset"]
    }

def predict_single(audit_json):
    pre = audit_json["preConsent"]
    rej = audit_json["rejectRun"]
    acc = audit_json["acceptRun"]

    rej_trackers = rej["knownTrackerDomainsCount"]
    acc_trackers = acc["knownTrackerDomainsCount"]
    pre_trackers = pre["knownTrackerDomainsCount"]

    is_blocked = int(rej["totalThirdPartyRequests"] == 0 and acc["totalThirdPartyRequests"] == 0)

    if is_blocked:
        return {
            "status": "INCONCLUSIVE",
            "verdict": "Inconclusive (Bot-Blocked / No 3P Telemetry)",
            "riskScore": 0.0,
            "anomalyFlag": False,
            "modelName": bundle["model_name"],
            "evidenceSummary": "Headless browser received zero third-party network responses across runs; excluded from violation scoring."
        }

    row = {
        "reject_clicked": int(rej["bannerFoundAndClicked"]),
        "accept_clicked": int(acc["bannerFoundAndClicked"]),
        "pre_trackers": pre_trackers,
        "rej_trackers": rej_trackers,
        "acc_trackers": acc_trackers,
        "tracker_reduction_ratio": (acc_trackers - rej_trackers) / (acc_trackers + 1),
        "pre_to_rej_tracker_delta": rej_trackers - pre_trackers,
        "rej_total_cookies": rej["totalCookies"],
        "acc_total_cookies": acc["totalCookies"],
        "rej_3p_cookies": rej["thirdPartyCookieCount"],
        "acc_3p_cookies": acc["thirdPartyCookieCount"],
        "rej_persist_cookies": rej["persistentCookieCount"],
        "rej_long_cookies": rej["longLivedCookieCount"],
        "rej_local_storage": rej["localStorageCount"],
        "rej_3p_requests": rej["totalThirdPartyRequests"],
        "acc_3p_requests": acc["totalThirdPartyRequests"]
    }

    X_live = pd.DataFrame([row])[bundle["feature_cols"]]
    score = float(bundle["classifier"].predict_proba(X_live)[0][1])
    anomaly = bool(bundle["anomaly_detector"].predict(X_live)[0] == -1)

    if rej["bannerFoundAndClicked"] and (rej_trackers >= 2 or rej["thirdPartyCookieCount"] >= 2):
        verdict = "Potential Consent Violation (Trackers Active Post-Reject)"
        status = "VIOLATION"
    elif score >= 0.65:
        verdict = "High Tracking Without Verified Opt-Out"
        status = "HIGH_RISK"
    elif score >= 0.40:
        verdict = "Moderate Third-Party Tracking"
        status = "MODERATE"
    else:
        verdict = "Low / Compliant Post-Reject Tracking"
        status = "COMPLIANT"

    evidence_summary = (
        f"Observed {rej_trackers} known ad/analytics tracker domain(s) and "
        f"{rej['thirdPartyCookieCount']} third-party cookie(s) after the Reject phase "
        f"({'Reject button matched: ' + str(rej['matchedPattern']) if rej['bannerFoundAndClicked'] else 'no upfront Reject button matched'})."
    )

    return {
        "status": status,
        "verdict": verdict,
        "riskScore": round(score * 100, 1),
        "anomalyFlag": anomaly,
        "modelName": bundle["model_name"],
        "evidenceSummary": evidence_summary
    }

if __name__ == "__main__":
    mode = sys.argv[1]
    if mode == "dashboard":
        print(json.dumps(get_dashboard_data()))
    elif mode == "predict":
        audit_data = json.loads(sys.stdin.read())
        print(json.dumps(predict_single(audit_data)))
