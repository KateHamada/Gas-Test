(function () {
  const CSV_PATH = './gas_bill_summary_view.csv';
  const FY_MONTHS = ['Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun'];
  const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  let uniqueInvoices = [];

  const fySelect = document.getElementById('fy-select');
  const metricSelect = document.getElementById('metric-select');
  const statusEl = document.getElementById('status-indicator');

  /**
   * Parse YYYY-M-D strings safely without timezone shift issues
   */
  function parseLocalDate(dateStr) {
    if (!dateStr) return null;
    const parts = dateStr.trim().split('-').map(Number);
    if (parts.length !== 3 || parts.some(isNaN)) return null;
    return new Date(parts[0], parts[1] - 1, parts[2]);
  }

  /**
   * Determine the service month using the midpoint between last_bill_date and current_bill_date.
   * This prevents billing dates on the 1st/2nd of a month from shifting usage into the wrong month.
   */
  function getServiceMonthName(row) {
    const start = parseLocalDate(row.last_bill_date);
    const end = parseLocalDate(row.current_bill_date);

    if (start && end) {
      const midTime = new Date((start.getTime() + end.getTime()) / 2);
      return MONTH_NAMES[midTime.getMonth()];
    }
    if (end) {
      return MONTH_NAMES[end.getMonth()];
    }
    return null;
  }

  /**
   * Deduplicate the database view by invoice_number and normalize fields
   */
  function cleanAndDeduplicate(rawRows) {
    const seenInvoices = new Set();
    const cleaned = [];

    for (const row of rawRows) {
      const inv = (row.invoice_number || '').toString().trim();
      if (!inv || seenInvoices.has(inv)) continue;
      seenInvoices.add(inv);

      const account = (row.account || '').toString().trim();
      const note = (row.note || 'Unknown Account').toString().trim();
      const fy = (row.fiscal_year || '').toString().trim().toUpperCase();
      const serviceMonth = getServiceMonthName(row);

      if (!fy || !serviceMonth) continue;

      cleaned.push({
        invoice_number: inv,
        account: account,
        label: `${note} (${account})`,
        fiscal_year: fy,
        month: serviceMonth,
        total_therms: parseFloat(row.total_therms) || 0,
        current_charges: parseFloat(row.current_charges) || 0,
        meter_count: parseInt(row.meter_count, 10) || 1
      });
    }

    return cleaned;
  }

  /**
   * Populate the Fiscal Year dropdown dynamically from the CSV
   */
  function populateFiscalYears(data) {
    const fys = Array.from(new Set(data.map(d => d.fiscal_year))).sort();
    fys.forEach(fy => {
      const opt = document.createElement('option');
      opt.value = fy;
      opt.textContent = fy;
      fySelect.appendChild(opt);
    });

    // Default to FY24 or FY25 if available (most complete years)
    if (fys.includes('FY25')) {
      fySelect.value = 'FY25';
    } else if (fys.includes('FY24')) {
      fySelect.value = 'FY24';
    }
  }

  /**
   * Aggregate data into a matrix [Accounts x FY_MONTHS] and render Plotly Heatmap + HTML Table
   */
  function renderDashboard() {
    const selectedFY = fySelect.value;
    const metric = metricSelect.value;
    const isCurrency = metric === 'current_charges';

    const filtered = selectedFY === 'all'
      ? uniqueInvoices
      : uniqueInvoices.filter(d => d.fiscal_year === selectedFY);

    // Sort account labels so largest consumers appear at the top
    const accountTotals = {};
    filtered.forEach(d => {
      accountTotals[d.label] = (accountTotals[d.label] || 0) + d[metric];
    });

    // Ensure all 4 accounts appear even if 0 for a given FY
    const allLabels = Array.from(new Set(uniqueInvoices.map(d => d.label)))
      .sort((a, b) => (accountTotals[a] || 0) - (accountTotals[b] || 0));

    // Build Z-matrix (rows = accounts, cols = Jul..Jun) and hover text
    const zMatrix = [];
    const textMatrix = [];
    const hoverMatrix = [];

    allLabels.forEach(label => {
      const zRow = [];
      const textRow = [];
      const hoverRow = [];

      FY_MONTHS.forEach(month => {
        const matches = filtered.filter(d => d.label === label && d.month === month);
        if (matches.length === 0) {
          zRow.push(null);
          textRow.push('—');
          hoverRow.push(`<b>${label}</b><br>Month: ${month} (${selectedFY})<br>No billing data`);
        } else {
          const sumVal = matches.reduce((acc, item) => acc + item[metric], 0);
          const sumTherms = matches.reduce((acc, item) => acc + item.total_therms, 0);
          const sumCost = matches.reduce((acc, item) => acc + item.current_charges, 0);

          zRow.push(sumVal);
          textRow.push(
            isCurrency
              ? `$${sumVal.toLocaleString(undefined, { maximumFractionDigits: 0 })}`
              : sumVal >= 1000
                ? `${(sumVal / 1000).toFixed(1)}k`
                : sumVal.toFixed(1)
          );
          hoverRow.push(
            `<b>${label}</b><br>` +
            `Period: ${month} (${selectedFY})<br>` +
            `Consumption: ${sumTherms.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} therms<br>` +
            `Charges: $${sumCost.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
          );
        }
      });

      zMatrix.push(zRow);
      textMatrix.push(textRow);
      hoverMatrix.push(hoverRow);
    });

    const trace = {
      x: FY_MONTHS,
      y: allLabels,
      z: zMatrix,
      text: textMatrix,
      texttemplate: '%{text}',
      textfont: { size: 11 },
      hovertext: hoverMatrix,
      hoverinfo: 'text',
      type: 'heatmap',
      colorscale: 'YlOrRd',
      xgap: 2,
      ygap: 2,
      colorbar: {
        title: isCurrency ? 'Charges ($)' : 'Therms',
        thickness: 15
      }
    };

    const layout = {
        title: {
            text: `Seasonal Gas ${isCurrency ? 'Charges ($)' : 'Consumption (Therms)'} — ${selectedFY === 'all' ? 'All Fiscal Years' : selectedFY}`,
            font: { size: 16 }
        },
        xaxis: {
            title: {
                text: 'Fiscal Year Month (Jul – Jun)',
                standoff: 15 // Adds space between axis title and month labels
            },
            side: 'top',
            type: 'category'
        },
        yaxis: {
            automargin: true,
            type: 'category'
        },
        margin: { t: 130, b: 30, l: 250, r: 40 }, // Increased top and left margins
        plot_bgcolor: '#f6f8fa'
    };
    Plotly.newPlot('heatmap-chart', [trace], layout, { responsive: true });
    renderSummaryTable(allLabels, zMatrix, isCurrency);
  }

  /**
   * Render an accessible HTML breakdown table beneath the heatmap
   */
  function renderSummaryTable(labels, zMatrix, isCurrency) {
    const container = document.getElementById('summary-table-container');
    // Reverse order so highest consumers appear at top of table
    const reversedLabels = [...labels].reverse();
    const reversedMatrix = [...zMatrix].reverse();

    let html = `
      <table style="width: 100%; border-collapse: collapse; font-size: 13px;">
        <thead>
          <tr style="background: #f6f8fa; border-bottom: 2px solid #d0d7de;">
            <th style="text-align: left; padding: 8px;">Account / Group</th>
            ${FY_MONTHS.map(m => `<th style="text-align: right; padding: 8px;">${m}</th>`).join('')}
            <th style="text-align: right; padding: 8px; font-weight: 700;">Total</th>
          </tr>
        </thead>
        <tbody>
    `;

    reversedLabels.forEach((label, rIdx) => {
      const rowVals = reversedMatrix[rIdx];
      const rowTotal = rowVals.reduce((acc, v) => acc + (v || 0), 0);

      html += `<tr style="border-bottom: 1px solid #d0d7de;">`;
      html += `<td style="padding: 8px; font-weight: 600; white-space: nowrap;">${label}</td>`;

      rowVals.forEach(val => {
        const formatted = val === null
          ? '—'
          : isCurrency
            ? `$${val.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
            : val.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
        html += `<td style="text-align: right; padding: 8px;">${formatted}</td>`;
      });

      const formattedTotal = isCurrency
        ? `$${rowTotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
        : rowTotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

      html += `<td style="text-align: right; padding: 8px; font-weight: 700;">${formattedTotal}</td>`;
      html += `</tr>`;
    });

    html += `</tbody></table>`;
    container.innerHTML = html;
  }

  // Initialize CSV load
  Papa.parse(CSV_PATH, {
    download: true,
    header: true,
    skipEmptyLines: true,
    complete: function (results) {
      uniqueInvoices = cleanAndDeduplicate(results.data);
      statusEl.textContent = `Loaded ${uniqueInvoices.length} unique invoices from ${results.data.length.toLocaleString()} view rows.`;
      populateFiscalYears(uniqueInvoices);
      renderDashboard();
    },
    error: function (err) {
      statusEl.textContent = `Error loading CSV: ${err.message}`;
      statusEl.style.color = '#cf222e';
    }
  });

  fySelect.addEventListener('change', renderDashboard);
  metricSelect.addEventListener('change', renderDashboard);
})();