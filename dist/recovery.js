/**
 * First year-end cost recovery from the existing, unrounded cash-flow ledger.
 * An identified first crossing remains recovered when later rows become null.
 */
const balanceKeys = ["cumulativePresentValue", "cumulativeCashFlow"];

function validateResult(result) {
  if (!result || typeof result !== "object" || !result.input
    || typeof result.input.investment !== "number"
    || !Number.isFinite(result.input.investment) || result.input.investment < 0
    || !Array.isArray(result.cashFlows) || result.cashFlows.length < 2
    || result.cashFlows.some((row, year) => !row || row.year !== year
      || balanceKeys.some((key) => row[key] !== null && !Number.isFinite(row[key])))) {
    throw new TypeError("Pass the result of calculateBusiness to investmentRecovery.");
  }
}

function firstRecovery(result, key) {
  const rows = result.cashFlows;
  const summary = {
    status: "not_recovered",
    year: null,
    previousYear: null,
    previousBalance: null,
    balance: null,
    finalBalance: rows.at(-1)[key],
  };
  if (result.input.investment === 0) {
    summary.status = "no_upfront_cost";
    return summary;
  }
  for (const [index, row] of rows.entries()) {
    if (row[key] === null) {
      summary.status = "not_defined";
      return summary;
    }
    if (row.year >= 1 && row[key] >= 0) {
      // A later undefined balance cannot erase an already identified crossing.
      return {
        ...summary,
        status: "recovered",
        year: row.year,
        previousYear: rows[index - 1].year,
        previousBalance: rows[index - 1][key],
        balance: row[key],
      };
    }
  }
  return summary;
}

/**
 * Internal trusted-result consumer, like investmentMarkup. Callers accepting
 * external data must recompute it with calculateBusiness before calling this.
 * These whole-year ledger observations do not interpolate a payback time.
 */
export function investmentRecovery(result) {
  validateResult(result);
  return {
    discounted: firstRecovery(result, "cumulativePresentValue"),
    undiscounted: firstRecovery(result, "cumulativeCashFlow"),
  };
}
