// ===== forecast.js =====
// Date functions, forecast formula, employee lifecycle (active, notice, resigned, left),
// staff counts, notice cleanup, trial and leave.
// This file needs storage.js to be loaded first (it uses getSettings and getData).

// ----- Date helper functions -----

function parseDate(text) {
  const parts = String(text).split("-");
  return new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
}

function formatDate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return y + "-" + m + "-" + d;
}

function formatDisplay(date) {
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun",
                  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return date.getDate() + " " + months[date.getMonth()] + " " + date.getFullYear();
}

function today() {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

// Add months to a date (use a negative number to subtract)
function addMonths(date, months) {
  const year = date.getFullYear();
  const month = date.getMonth() + months;
  const day = date.getDate();
  const lastDay = new Date(year, month + 1, 0).getDate();
  return new Date(year, month, Math.min(day, lastDay));
}

// Add days to a date (use a negative number to subtract)
function addDays(date, days) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

// Number of days from date1 to date2 (negative if date2 is before date1)
function daysBetween(date1, date2) {
  const oneDay = 24 * 60 * 60 * 1000;
  return Math.round((date2 - date1) / oneDay);
}

// ----- Old forecast functions (still used by some pages) -----

function getTrainingStartDate(contractEnd, trainingMonths, gapMonths) {
  const end = (contractEnd instanceof Date) ? contractEnd : parseDate(contractEnd);
  return addMonths(end, -(trainingMonths + gapMonths));
}

function getAlertLevel(daysLeft, trainingPlanned) {
  const settings = getSettings();

  if (trainingPlanned) {
    return { color: "green", label: "Training planned" };
  }
  if (daysLeft < settings.redDays) {
    return { color: "red", label: daysLeft < 0 ? "Start date passed" : "Start now" };
  }
  if (daysLeft <= settings.yellowDays) {
    return { color: "yellow", label: "Start soon" };
  }
  return { color: "green", label: "On track" };
}

function getForecast(employee, trainingPlanned) {
  const settings = getSettings();
  const contractEnd = parseDate(employee.contractEnd);
  const trainingStart = getTrainingStartDate(
    contractEnd,
    settings.trainingMonths,
    settings.safetyGapMonths
  );

  const daysToTrainingStart = daysBetween(today(), trainingStart);
  const daysToContractEnd = daysBetween(today(), contractEnd);
  const alert = getAlertLevel(daysToTrainingStart, trainingPlanned);

  return {
    contractEnd: contractEnd,
    trainingStart: trainingStart,
    daysToTrainingStart: daysToTrainingStart,
    daysToContractEnd: daysToContractEnd,
    alertColor: alert.color,
    alertLabel: alert.label
  };
}

// ===== Employee lifecycle =====

// Rules that can be saved in Settings (defaults are used until then)
function getNoticeDays() {
  const s = getSettings();
  return Number.isInteger(s.noticeDays) ? s.noticeDays : 30;
}

function getAlertMonths() {
  const s = getSettings();
  return Number.isInteger(s.alertMonths) ? s.alertMonths : 3;
}

// "Active", "Resigned", "Left Suddenly" or "Trial Rejected" (old records without a status are Active)
function getEmploymentStatus(employee) {
  return employee.employmentStatus || "Active";
}

// The last day the employee works
function getLastWorkingDay(employee) {
  if (employee.employmentStatus === "Trial Rejected" && employee.exitDate) return parseDate(employee.exitDate);
  const status = getEmploymentStatus(employee);
  if (status === "Resigned" && employee.exitDate) {
    const lastDay = addDays(parseDate(employee.exitDate), getNoticeDays());
    const end = parseDate(employee.contractEnd);
    return lastDay > end ? end : lastDay;   // never later than the contract end
  }
  if (status === "Left Suddenly" && employee.exitDate) {
    return parseDate(employee.exitDate);
  }
  return parseDate(employee.contractEnd);
}

// The training that replaces this employee (cancelled ones do not count)
function findActiveTraining(employeeId, trainingList) {
  const list = (trainingList || []).filter(function (t) {
    return t.replacingEmployeeId === employeeId && t.status !== "Cancelled";
  });
  return list.length ? list[0] : null;
}

// Everything the pages need to know about one employee
function getLifecycle(employee, trainingList) {
  const settings = getSettings();
  const status = getEmploymentStatus(employee);
  const contractEnd = parseDate(employee.contractEnd);
  const lastWorkingDay = getLastWorkingDay(employee);
  const daysLeft = daysBetween(today(), lastWorkingDay);
  const alertMonths = getAlertMonths();
  const alertStart = addMonths(contractEnd, -alertMonths);
  const noticeDays = getNoticeDays();

  // 1. Where is the employee in the lifecycle?
  let color, label, isFormer = false;

  if (status === "Trial Rejected") {
    color = "grey"; label = "Trial rejected"; isFormer = true;
  } else if (status === "Left Suddenly") {
    color = "red"; label = "Left suddenly"; isFormer = true;
  } else if (status === "Resigned") {
    if (daysLeft < 0) {
      color = "grey"; label = "Resigned (left)"; isFormer = true;
    } else {
      color = "orange"; label = "Resigned, serving notice";
    }
  } else if (daysLeft < 0) {
    color = "red"; label = "Contract completed"; isFormer = true;
  } else if (daysLeft <= noticeDays) {
    color = "orange"; label = "Notice period";
  } else if (today() >= alertStart) {
    color = "yellow"; label = "Under " + alertMonths + " months";
  } else {
    color = "green"; label = "Active";
  }

  // 2. Replacement status
  const training = findActiveTraining(employee.id, trainingList);
  const trainingStart = getTrainingStartDate(lastWorkingDay, settings.trainingMonths, settings.safetyGapMonths);
  const daysToTrainingStart = daysBetween(today(), trainingStart);

  let repLabel, repColor;
  if (!training) {
    if (isFormer) {
      repLabel = "No replacement"; repColor = "red";
    } else if (daysToTrainingStart <= 0) {
      repLabel = "Overdue: hire now"; repColor = "red";
    } else {
      repLabel = "Not due yet"; repColor = "grey";
    }
  } else if (training.status === "Completed") {
    repLabel = isFormer ? "Replaced" : "Replacement ready"; repColor = "green";
  } else if (training.status === "In Progress") {
    repLabel = "Training in progress"; repColor = "yellow";
  } else {
    repLabel = "Training not started"; repColor = "yellow";
  }

  return {
    status: status,
    isFormer: isFormer,
    stage: label,
    color: color,
    label: label,
    contractEnd: contractEnd,
    lastWorkingDay: lastWorkingDay,
    daysLeft: daysLeft,
    alertStart: alertStart,
    trainingStart: trainingStart,
    daysToTrainingStart: daysToTrainingStart,
    training: training,
    replacementLabel: repLabel,
    replacementColor: repColor
  };
}

// ===== Staff counts and notice cleanup =====

// Number of current (not former) employees in a department
function countCurrentStaff(department) {
  const employees = getData(KEYS.employees);
  if (!Array.isArray(employees)) return 0;
  return employees.filter(function (e) {
    return e.department === department && !getLifecycle(e, []).isFormer;
  }).length;
}

// Requirement records, with "current" counted from the Employees page
function getRequirements() {
  const list = getData(KEYS.requirements);
  if (!Array.isArray(list)) return [];
  return list.map(function (r) {
    return Object.assign({}, r, { current: countCurrentStaff(r.department) });
  });
}

// Is an automatic notice finished? Returns "" if it is still open, or the reason if it is resolved.
function getNoticeResolution(notice, employees, trainingList) {
  if (!notice.autoKey) return "";
  const m = /^(left-suddenly|resigned|completed|contract-ending|start-training)-(\d+)-(.*)$/.exec(notice.autoKey);
  if (!m) return "";

  const kind = m[1];
  const empId = m[2];
  const tail = m[3];
  const emp = (employees || []).find(function (e) { return e.id === empId; });
  if (!emp) return "Employee record was removed";
  const lc = getLifecycle(emp, trainingList);

  if (kind === "start-training") {
    if (lc.isFormer) return "Employee has left";
    if (lc.training) return "Replacement training is planned";
    if (lc.replacementLabel !== "Overdue: hire now") return "No longer overdue";
    return "";
  }
  if (kind === "contract-ending") {
    if (lc.isFormer) return "Employee has left";
    if (emp.contractEnd !== tail) return "Contract was renewed";
    if (lc.status !== "Active") return "Status changed (see the newer notice)";
    return "";
  }
  if (kind === "completed") {
    if (emp.contractEnd !== tail) return "Contract was renewed";
    if (lc.training) return "Replacement training is planned";
    return "";
  }
  if (kind === "resigned") {
    if (lc.status !== "Resigned") return "Resignation was cancelled";
    if (lc.isFormer) return "Employee has left";
    return "";
  }
  if (kind === "left-suddenly") {
    if (lc.status !== "Left Suddenly") return "Employee was reinstated";
    if (lc.training) return "Replacement training is planned";
    return "";
  }
  return "";
}

// Notices that are still open (manual notices are always open)
function getOpenNotices() {
  const notices = getData(KEYS.notices);
  const employees = getData(KEYS.employees);
  const trainingList = getData(KEYS.training);
  if (!Array.isArray(notices)) return [];
  return notices.filter(function (n) {
    return getNoticeResolution(n, employees, trainingList) === "";
  });
}

// ===== Trial and leave =====

// Length of the trial in days (can be saved in Settings later)
function getTrialDays() {
  const s = getSettings();
  return Number.isInteger(s.trialDays) ? s.trialDays : 7;
}

// Trial information (returns null if the employee has no trial)
function getTrialInfo(employee) {
  if (!employee.trialStart) return null;
  const start = parseDate(employee.trialStart);
  const end = employee.trialEnd ? parseDate(employee.trialEnd) : addDays(start, getTrialDays() - 1);
  const state = employee.trialStatus || "Pending";
  const daysLeft = daysBetween(today(), end);

  let label, color, needsApproval = false;
  if (state === "Approved") {
    label = "Trial approved"; color = "green";
  } else if (state === "Rejected") {
    label = "Trial rejected"; color = "grey";
  } else if (daysLeft >= 0) {
    label = "On trial (" + (daysLeft === 0 ? "last day" : daysLeft + " days left") + ")"; color = "yellow";
  } else {
    label = "Trial ended: approval needed"; color = "red"; needsApproval = true;
  }
  return { state: state, start: start, end: end, daysLeft: daysLeft,
           label: label, color: color, needsApproval: needsApproval };
}

// Leave helpers
function getLeaves(employee) {
  return Array.isArray(employee.leaves) ? employee.leaves : [];
}

function leaveDays(leave) {
  return daysBetween(parseDate(leave.from), parseDate(leave.to)) + 1;
}

// The leave the employee is on today (or on the given date), or null
function getCurrentLeave(employee, onDate) {
  const d = onDate || today();
  const found = getLeaves(employee).filter(function (l) {
    return parseDate(l.from) <= d && parseDate(l.to) >= d;
  });
  return found.length ? found[0] : null;
}

// ===== Step 29: notices about trials (this version replaces the earlier getNoticeResolution) =====

// Is an automatic notice finished? Returns "" if it is still open, or the reason if it is resolved.
function getNoticeResolution(notice, employees, trainingList) {
  if (!notice.autoKey) return "";
  const m = /^(left-suddenly|resigned|completed|contract-ending|start-training|trial)-(\d+)-(.*)$/.exec(notice.autoKey);
  if (!m) return "";

  const kind = m[1];
  const empId = m[2];
  const tail = m[3];
  const emp = (employees || []).find(function (e) { return e.id === empId; });
  if (!emp) return "Employee record was removed";
  const lc = getLifecycle(emp, trainingList);

  if (kind === "start-training") {
    if (lc.isFormer) return "Employee has left";
    if (lc.training) return "Replacement training is planned";
    if (lc.replacementLabel !== "Overdue: hire now") return "No longer overdue";
    return "";
  }
  if (kind === "contract-ending") {
    if (lc.isFormer) return "Employee has left";
    if (emp.contractEnd !== tail) return "Contract was renewed";
    if (lc.status !== "Active") return "Status changed (see the newer notice)";
    return "";
  }
  if (kind === "completed") {
    if (emp.contractEnd !== tail) return "Contract was renewed";
    if (lc.training) return "Replacement training is planned";
    return "";
  }
  if (kind === "resigned") {
    if (lc.status !== "Resigned") return "Resignation was cancelled";
    if (lc.isFormer) return "Employee has left";
    return "";
  }
  if (kind === "left-suddenly") {
    if (lc.status !== "Left Suddenly") return "Employee was reinstated";
    if (lc.training) return "Replacement training is planned";
    return "";
  }
  if (kind === "trial") {
    if (tail.endsWith("-rejected")) {
      if (lc.status !== "Trial Rejected") return "Employee was reinstated";
      if (lc.training) return "Replacement training is planned";
      return "";
    }
    const isEnded = tail.endsWith("-ended");
    const trialEnd = tail.replace(/-(ended|soon)$/, "");
    const t = getTrialInfo(emp);
    if (!t) return "Trial was removed";
    if (formatDate(t.end) !== trialEnd) return "Trial dates changed";
    if (lc.isFormer) return "Employee has left";
    if (t.state === "Approved") return "Trial approved";
    if (t.state === "Rejected") return "Trial rejected";
    if (!isEnded && t.needsApproval) return "Trial has ended (see the newer notice)";
    return "";
  }
  return "";
}