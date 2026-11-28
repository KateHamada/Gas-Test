---
layout: default
title: Campus Gas Seasonal Load & Consumption Heatmap
---

# Campus Gas Seasonal Load & Consumption Heatmap

Interactive seasonal load analysis parsed dynamically from `gas_bill_summary_view.csv` across fiscal years (**FY24 – FY27**).

<div id="gas-dashboard-controls" style="margin: 20px 0; padding: 15px; background: #f6f8fa; border: 1px solid #d0d7de; border-radius: 6px; display: flex; gap: 20px; flex-wrap: wrap; align-items: center;">
  <div>
    <label for="fy-select" style="font-weight: 600; margin-right: 8px;">Fiscal Year:</label>
    <select id="fy-select" style="padding: 6px 10px; border-radius: 4px; border: 1px solid #d0d7de; font-size: 14px;">
      <option value="all">All Fiscal Years (Combined)</option>
    </select>
  </div>

  <div>
    <label for="metric-select" style="font-weight: 600; margin-right: 8px;">Metric:</label>
    <select id="metric-select" style="padding: 6px 10px; border-radius: 4px; border: 1px solid #d0d7de; font-size: 14px;">
      <option value="total_therms">Gas Consumption (Therms)</option>
      <option value="current_charges">Current Charges ($ USD)</option>
    </select>
  </div>

  <div id="status-indicator" style="font-size: 13px; color: #57606a; margin-left: auto;">
    Loading CSV data...
  </div>
</div>

<!-- Chart Container -->
<div id="heatmap-chart" style="width: 100%; min-height: 420px; border: 1px solid #d0d7de; border-radius: 6px; padding: 10px; background: #ffffff;"></div>

<!-- Summary Table Container -->
<div id="summary-table-container" style="margin-top: 24px; overflow-x: auto;"></div>

<!-- Dependencies: PapaParse (CSV parsing) & Plotly.js (Interactive Heatmap) -->
<script src="https://cdn.jsdelivr.net/npm/papaparse@5.4.1/papaparse.min.js"></script>
<script src="https://cdn.plot.ly/plotly-2.35.2.min.js"></script>
<script src="./Graphs/heatmap.js"></script>