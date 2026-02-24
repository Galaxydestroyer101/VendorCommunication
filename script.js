const STORAGE_KEY = "vendorCommunicationAssistant.log.v1";

function formatDate(date) {
  return date.toLocaleDateString(undefined, {
    weekday: "short",
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function addBusinessDays(startDate, businessDays) {
  const result = new Date(startDate);
  let remaining = Number.isFinite(businessDays) ? businessDays : 0;

  while (remaining > 0) {
    result.setDate(result.getDate() + 1);
    const day = result.getDay();
    const isWeekend = day === 0 || day === 6;
    if (!isWeekend) remaining -= 1;
  }

  return result;
}

function loadLog() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveLog(entries) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
}

function downloadJson(filename, data) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function renderLog() {
  const logEl = document.getElementById("log");
  const entries = loadLog();

  if (entries.length === 0) {
    logEl.innerHTML = "<div class='muted'>No saved messages yet.</div>";
    return;
  }

  logEl.innerHTML = `
    <div class="muted">${entries.length} saved message${entries.length === 1 ? "" : "s"}</div>
    <ul class="logList">
      ${entries
        .slice()
        .reverse()
        .map((e) => {
          const program = e.programName ? ` — ${e.programName}` : "";
          return `
            <li class="logItem" data-id="${e.id}">
              <div class="logMeta">
                <strong>${e.issueLabel}</strong> (${e.severityLabel})${program}
                <span class="muted">• ${new Date(e.createdAt).toLocaleString()}</span>
              </div>
              <div class="logActions">
                <button type="button" data-action="copy">Copy</button>
                <button type="button" data-action="delete" class="danger">Delete</button>
              </div>
            </li>
          `;
        })
        .join("")}
    </ul>
  `;
}

async function copyText(text) {
  if (!text) return;
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }

  const temp = document.createElement("textarea");
  temp.value = text;
  temp.setAttribute("readonly", "");
  temp.style.position = "fixed";
  temp.style.left = "-9999px";
  document.body.appendChild(temp);
  temp.select();
  document.execCommand("copy");
  temp.remove();
}

function getIssueCopy(issue) {
  if (issue === "fit") return { label: "Fit", verb: "review", noun: "fit issue" };
  if (issue === "construction")
    return { label: "Construction", verb: "correct", noun: "construction issue" };
  if (issue === "color") return { label: "Color", verb: "address", noun: "color issue" };
  return { label: "Packaging", verb: "revise", noun: "packaging issue" };
}

function getSeverityLabel(severity) {
  if (severity === "minor") return "Minor";
  if (severity === "major") return "Major";
  return "Critical";
}

function buildMessage({
  programName,
  issue,
  severity,
  dueDays,
  details,
  createdAt,
}) {
  const issueCopy = getIssueCopy(issue);
  const severityLabel = getSeverityLabel(severity);
  const lines = [];

  lines.push(`Please ${issueCopy.verb} the following ${issueCopy.noun}.`);
  lines.push("");
  lines.push(`Program / Season: ${programName || "(not provided)"}`);
  lines.push(`Issue Type: ${issueCopy.label}`);
  lines.push(`Severity: ${severityLabel}`);
  const dueNumber = Number(dueDays);
  if (Number.isFinite(dueNumber) && dueNumber > 0) {
    const dueDate = addBusinessDays(createdAt, dueNumber);
    lines.push(`Due: ${dueNumber} business day${dueNumber === 1 ? "" : "s"}`);
    lines.push(`Due Date: ${formatDate(dueDate)}`);
  } else {
    lines.push("Due: (not provided)");
    lines.push("Due Date: (not provided)");
  }
  lines.push("");
  lines.push("Details:");
  lines.push(details || "(no details provided)");
  lines.push("");
  if (Number.isFinite(dueNumber) && dueNumber > 0) {
    const dueDate = addBusinessDays(createdAt, dueNumber);
    lines.push(
      `Please resubmit within ${dueNumber} business day${dueNumber === 1 ? "" : "s"} (by ${formatDate(dueDate)}).`,
    );
    lines.push("");
  }

  lines.push("Please confirm once updated. Thank you.");

  return lines.join("\n");
}

let lastGeneratedMessage = "";

document.getElementById("generateBtn").addEventListener("click", function () {
  const programName = document.getElementById("programName").value.trim();
  const issue = document.getElementById("issueType").value;
  const severity = document.getElementById("severity").value;
  const dueDays = document.getElementById("dueDays").value;
  const details = document.getElementById("details").value.trim();
  const createdAt = new Date();

  const message = buildMessage({
    programName,
    issue,
    severity,
    dueDays,
    details,
    createdAt,
  });

  lastGeneratedMessage = message;
  document.getElementById("output").textContent = message;
  document.getElementById("copyBtn").disabled = false;

  const issueCopy = getIssueCopy(issue);
  const entry = {
    id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
    createdAt: createdAt.toISOString(),
    programName,
    issue,
    issueLabel: issueCopy.label,
    severity,
    severityLabel: getSeverityLabel(severity),
    dueDays: Number(dueDays) || 0,
    details,
    message,
  };

  const entries = loadLog();
  entries.push(entry);
  saveLog(entries);
  renderLog();
});

document.getElementById("copyBtn").addEventListener("click", async function () {
  await copyText(lastGeneratedMessage);
});

document.getElementById("exportLogBtn").addEventListener("click", function () {
  const entries = loadLog();
  downloadJson("vendor-message-log.json", entries);
});

document.getElementById("clearLogBtn").addEventListener("click", function () {
  saveLog([]);
  renderLog();
});

document.getElementById("log").addEventListener("click", async function (e) {
  const btn = e.target.closest("button[data-action]");
  if (!btn) return;

  const item = e.target.closest(".logItem");
  if (!item) return;

  const id = item.getAttribute("data-id");
  const action = btn.getAttribute("data-action");

  const entries = loadLog();
  const index = entries.findIndex((entry) => entry.id === id);
  if (index === -1) return;

  if (action === "copy") {
    await copyText(entries[index].message);
    return;
  }

  if (action === "delete") {
    entries.splice(index, 1);
    saveLog(entries);
    renderLog();
  }
});

renderLog();
